"""Domain 7 tests: Edge Agent, Compiler Pipeline & OTA Safety (items 73-84)."""

import hashlib
import io
import json
import os
import pickle
import sys
import tempfile
import zipfile
from pathlib import Path

import pytest

SERVER_DIR = Path(__file__).resolve().parents[1] / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

os.environ["TESTING"] = "true"
os.environ.pop("DATABASE_URL", None)
os.environ.pop("REDIS_URL", None)

import api as srv  # noqa: E402
from model_safety import build_compiler_sandbox_spec, evaluate_agent_version_skew, validate_model_artifact  # noqa: E402


class _EvilReduce:
    def __reduce__(self):
        return (os.system, ("echo pwned",))


@pytest.fixture
def d7_env(monkeypatch):
    tmp = tempfile.NamedTemporaryFile(delete=False)
    tmp.close()
    monkeypatch.setattr(srv, "DB_PATH", tmp.name)
    srv.app.config["TESTING"] = True
    srv._draining = False
    with srv.app.app_context():
        srv.init_db()
        db = srv.get_db()
        tok = "d7_owner_secret_tok"
        tok_hash = hashlib.sha256(tok.encode()).hexdigest()
        db.execute(
            "INSERT OR REPLACE INTO api_keys (id, key_hash, name, role, approval_status, device_limit) VALUES (?, ?, ?, ?, ?, ?)",
            ("d7_tenant", tok_hash, "d7@acme.io", "admin", "approved", 200),
        )
        # Seed 20 fleet devices so phased 1% -> 10% -> 50% -> 100% canary rings are clearly distinct
        for i in range(20):
            db.execute(
                "INSERT OR REPLACE INTO devices (id, owner_id, name, hw_class, status, model_name, model_tag, drift_score) "
                "VALUES (?, ?, ?, 'jetson_orin', 'online', 'd7-net', 'v1.0', 0.04)",
                (f"d7-node-{i:02d}", "d7_tenant", f"Node-{i:02d}"),
            )
        db.execute(
            "INSERT OR REPLACE INTO models (id, owner_id, name, tag, format, variant, size_bytes, sha256, metadata) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("m_d7_v2", "d7_tenant", "d7-net", "v2.0", "onnx", "all", 2048, "c" * 64, "{}"),
        )
        if hasattr(db, "commit"):
            db.commit()
    try:
        yield {"hdr": {"Authorization": f"Bearer {tok}"}}
    finally:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass


def test_malicious_pickle_and_onnx_validation(d7_env):
    # Item 77: block .pkl extension outright
    assert validate_model_artifact("model.pkl")["safe"] is False
    assert validate_model_artifact("model.pickle")["code"] == "UNSAFE_SERIALIZATION_FORMAT"

    # Raw pickle disguised as .onnx rejected
    evil_pkl = pickle.dumps(_EvilReduce(), protocol=4)
    assert validate_model_artifact("fake.onnx", evil_pkl)["safe"] is False

    # PyTorch zip (.pt) containing unsafe os.system pickle GLOBAL rejected via static pickletools scan
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("archive/data.pkl", evil_pkl)
    res_pt = validate_model_artifact("trojan.pt", buf.getvalue())
    assert res_pt["safe"] is False and res_pt["code"] == "MALICIOUS_PICKLE_DETECTED"

    # Malicious ONNX operator and external-data path traversal rejected
    assert validate_model_artifact("bad_op.onnx", b"\x08\x07\x12\x10PythonOp_custom")["code"] == "UNSAFE_ONNX_MODEL"
    assert validate_model_artifact("trav.onnx", b"\x08\x07\x12\x10../../etc/passwd")["code"] == "UNSAFE_ONNX_MODEL"

    # Clean ONNX header passes and API endpoints reject .pkl and return sandbox_spec
    clean_onnx = b"\x08\x07\x12\x0bpytorch2.3\x1a\x04Conv"
    assert validate_model_artifact("clean.onnx", clean_onnx)["safe"] is True

    with srv.app.test_client() as c:
        r_pkl = c.post(
            "/v1/compiler/compile",
            headers=d7_env["hdr"],
            json={"model_name": "evil", "filename": "evil.pkl"},
        )
        assert r_pkl.status_code == 400 and r_pkl.get_json()["code"] == "UNSAFE_SERIALIZATION_FORMAT"

        r_up_pkl = c.post(
            "/v1/models",
            headers=d7_env["hdr"],
            data={"name": "evil-m", "tag": "v1", "model": (io.BytesIO(evil_pkl), "evil.pkl")},
            content_type="multipart/form-data",
        )
        assert r_up_pkl.status_code == 400 and r_up_pkl.get_json()["code"] == "UNSAFE_SERIALIZATION_FORMAT"

        r_up_bad_onnx = c.post(
            "/v1/models",
            headers=d7_env["hdr"],
            data={"name": "bad-onnx", "tag": "v1", "model": (io.BytesIO(b"\x08\x07PythonOp"), "bad.onnx")},
            content_type="multipart/form-data",
        )
        assert r_up_bad_onnx.status_code == 400 and r_up_bad_onnx.get_json()["code"] == "UNSAFE_ONNX_MODEL"

        # Item 76: compiler response includes hardened sandboxed container runner spec
        r_ok = c.post(
            "/v1/compiler/compile",
            headers=d7_env["hdr"],
            json={"model_name": "clean-det", "filename": "clean.onnx", "precision": "int8"},
        )
        assert r_ok.status_code == 200
        spec = r_ok.get_json()["sandbox_spec"]
        assert spec["network"] == "none" and spec["read_only_rootfs"] is True
        assert "ALL" in spec["cap_drop"] and "no-new-privileges:true" in spec["security_opt"]
        assert build_compiler_sandbox_spec("hailo", "m")["pids_limit"] == 128


def test_phased_canary_rings_and_auto_pause_on_rollback_rate(d7_env):
    # Item 80: 1% -> 10% -> 50% -> 100% rings, automatic pause when rollback rate > 2%, pause/resume controls
    with srv.app.test_client() as c:
        r_dep = c.post(
            "/v1/deployments",
            headers=d7_env["hdr"],
            json={"model_name": "d7-net", "model_tag": "v2.0", "target": "all", "strategy": "canary"},
        )
        assert r_dep.status_code == 201
        dep = r_dep.get_json()["data"]
        dep_id = dep["id"]
        assert dep["total_stages"] == 4
        assert [s["pct"] for s in dep["stages"]] == [1, 10, 50, 100]
        assert dep["device_count"] == 1  # ceil(20 * 1%) = 1

        # Advance ring 1 (1%) -> ring 2 (10%, ceil(20*10%)=2 total -> +1 dev)
        r_adv1 = c.post(f"/v1/deployments/{dep_id}/advance", headers=d7_env["hdr"], json={})
        assert r_adv1.status_code == 200
        assert r_adv1.get_json()["stage"] == 2 and r_adv1.get_json()["status"] == "running"

        # Single device reports watchdog quarantine rollback -> 1/20 = 5% > 2% threshold -> AUTO-PAUSE!
        r_hb = c.post(
            "/v1/devices/d7-node-00/heartbeat",
            headers=d7_env["hdr"],
            json={
                "model_name": "d7-net",
                "model_tag": "v1.0",
                "quarantined_model": "d7-net",
                "quarantined_tag": "v2.0",
                "quarantined_deployment_id": dep_id,
                "drift_score": 0.82,
            },
        )
        assert r_hb.status_code == 200 and r_hb.get_json().get("canary_paused") is True

        # Advancing a paused deployment must return 409 until resumed
        r_blocked = c.post(f"/v1/deployments/{dep_id}/advance", headers=d7_env["hdr"], json={})
        assert r_blocked.status_code == 409 and r_blocked.get_json()["code"] == "DEPLOYMENT_PAUSED"

        # Paused deployment must NOT be served to other devices during /v1/sync
        r_sync = c.get("/v1/sync?device_id=d7-node-19&model_name=d7-net&model_tag=v1.0", headers=d7_env["hdr"])
        assert r_sync.status_code == 200 and r_sync.get_json()["deployment"] is None

        # Operator resumes deployment -> advance succeeds cleanly
        r_res = c.post(f"/v1/deployments/{dep_id}/resume", headers=d7_env["hdr"])
        assert r_res.status_code == 200 and r_res.get_json()["status"] == "running"
        r_adv_all = c.post(f"/v1/deployments/{dep_id}/advance", headers=d7_env["hdr"], json={"all": True})
        assert r_adv_all.status_code == 200 and r_adv_all.get_json()["status"] == "completed"


def test_agent_version_skew_n_minus_2_compatibility(d7_env, monkeypatch):
    # Item 82: N-2 window (0.6.0, 0.7.0, 0.8.0 accepted; 0.5.0 flagged unsupported / 426 when enforced)
    assert evaluate_agent_version_skew("0.8.0", "0.8.0", "0.6.0")["status"] == "supported"
    assert evaluate_agent_version_skew("0.7.2", "0.8.0", "0.6.0")["status"] == "upgrade_recommended"
    assert evaluate_agent_version_skew("0.6.0", "0.8.0", "0.6.0")["status"] == "upgrade_recommended"
    assert evaluate_agent_version_skew("0.5.9", "0.8.0", "0.6.0")["status"] == "unsupported"

    with srv.app.test_client() as c:
        r_n2 = c.post(
            "/v1/agent/register",
            headers=d7_env["hdr"],
            json={"device_id": "d7-old-n2", "hw_class": "rpi5", "agent_version": "0.6.0"},
        )
        assert r_n2.status_code == 200
        assert r_n2.get_json()["version_status"] == "upgrade_recommended"
        assert r_n2.headers.get("X-MLOps-Min-Agent-Version") == "0.6.0"

        monkeypatch.setenv("MLOPS_ENFORCE_MIN_AGENT_VERSION", "true")
        r_too_old = c.post(
            "/v1/agent/register",
            headers=d7_env["hdr"],
            json={"device_id": "d7-too-old", "hw_class": "rpi5", "agent_version": "0.5.0"},
        )
        assert r_too_old.status_code == 426 and r_too_old.get_json()["code"] == "UPGRADE_REQUIRED"


def test_bsdiff40_seek_and_edge_roundtrips():
    """Regression: SequenceMatcher trailing seek (a_idx != old_pos, b_idx == new_pos) must match byte-for-byte."""
    import random
    import ota_crypto

    cases = [
        (b"", b""),
        (b"", b"abc"),
        (b"abc", b""),
        (b"abc", b"abc"),
        (b"0123456789", b"01256789"),
        (b"0123456789", b"012993456789"),
        (b"X" * 64 + b"abcdefg" + b"Y" * 64, b"X" * 64 + b"bcdefgX" + b"Y" * 64),
    ]
    # Exact pattern triggered by fine-tuned float32 weight slice (matching bytes shifted inside 40B diff)
    prefix = bytes(range(256)) * 4
    suffix = bytes(reversed(range(256))) * 4
    old_mid = b"AAAAAA\x01" + b"BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB\x02"
    new_mid = b"x" * 30 + b"\x01" + b"y" * 8 + b"\x02"
    cases.append((prefix + old_mid + suffix, prefix + new_mid + suffix))

    rng = random.Random(2026)
    for _ in range(40):
        base = bytes(rng.getrandbits(8) for _ in range(rng.randint(120, 1200)))
        s = rng.randint(0, len(base) - 20)
        e = rng.randint(s, min(len(base), s + 60))
        rep = bytes(rng.getrandbits(8) for _ in range(rng.randint(0, 60)))
        cases.append((base, base[:s] + rep + base[e:]))

    for idx, (old_b, new_b) in enumerate(cases):
        patch = ota_crypto.generate_bsdiff4_patch(old_b, new_b)
        rebuilt = ota_crypto.apply_bsdiff4_patch(old_b, patch)
        assert rebuilt == new_b, f"BSDIFF40 mismatch on case {idx} (old={len(old_b)}B new={len(new_b)}B)"


def test_abi_compatibility_gate_blocks_incompatible_sync_and_preflight(d7_env):
    """Jetson JetPack 6 passes; JetPack 5 and unknown-ABI devices are blocked before download."""
    with srv.app.app_context():
        db = srv.get_db()
        db.execute(
            "INSERT OR REPLACE INTO models (id, owner_id, name, tag, format, variant, size_bytes, sha256, metadata) "
            "VALUES (?, 'd7_tenant', 'trt-jp6', 'v2.0', 'tensorrt', 'all', 4096, ?, ?)",
            ("m_trt_jp6", "d" * 64, json.dumps({"abi_constraints": {"l4t": "R36", "cuda": "12.2"}, "patch_from_tag": "v1.0"})),
        )
        db.execute(
            "INSERT OR REPLACE INTO devices (id, owner_id, name, hw_class, status, model_name, model_tag, metadata) "
            "VALUES ('jp6-ok', 'd7_tenant', 'Orin-JP6', 'jetson_orin', 'online', 'trt-jp6', 'v1.0', ?)",
            (json.dumps({"driver_versions": {"l4t": "# R36 (release), REVISION: 3.0", "cuda": "12.2.140"}}),),
        )
        db.execute(
            "INSERT OR REPLACE INTO devices (id, owner_id, name, hw_class, status, model_name, model_tag, metadata) "
            "VALUES ('jp5-old', 'd7_tenant', 'Orin-JP5', 'jetson_orin', 'online', 'trt-jp6', 'v1.0', ?)",
            (json.dumps({"driver_versions": {"l4t": "# R35 (release), REVISION: 4.1", "cuda": "11.4.315"}}),),
        )
        db.execute(
            "INSERT OR REPLACE INTO devices (id, owner_id, name, hw_class, status, model_name, model_tag, metadata) "
            "VALUES ('jp-unk', 'd7_tenant', 'Orin-Unk', 'jetson_orin', 'online', 'trt-jp6', 'v1.0', '{}')",
        )
        if hasattr(db, "commit"):
            db.commit()

    with srv.app.test_client() as c:
        r_pf = c.post(
            "/v1/deployments/preflight",
            headers=d7_env["hdr"],
            json={"model": "trt-jp6:v2.0", "target": "jetson_orin"},
        )
        assert r_pf.status_code == 200
        pf = r_pf.get_json()
        by_id = {d["device_id"]: d for d in pf["devices"]}
        assert by_id["jp6-ok"]["compatible"] is True and by_id["jp6-ok"]["delta_available"] is True
        assert by_id["jp5-old"]["compatible"] is False and any("cuda" in r for r in by_id["jp5-old"]["reasons"])
        assert by_id["jp-unk"]["compatible"] is False and any("unknown" in r for r in by_id["jp-unk"]["reasons"])
        assert pf["safe_to_deploy"] is False and pf["blocked_count"] >= 2

        # Queue rollout and verify /v1/sync delivers to jp6-ok ONLY, blocking jp5-old & jp-unk
        r_dep = c.post(
            "/v1/deployments",
            headers=d7_env["hdr"],
            json={"model_name": "trt-jp6", "model_tag": "v2.0", "target": "jetson_orin"},
        )
        assert r_dep.status_code in (200, 201)

        s_ok = c.get("/v1/sync?device_id=jp6-ok&model_name=trt-jp6&model_tag=v1.0", headers=d7_env["hdr"]).get_json()
        s_old = c.get("/v1/sync?device_id=jp5-old&model_name=trt-jp6&model_tag=v1.0", headers=d7_env["hdr"]).get_json()
        s_unk = c.get("/v1/sync?device_id=jp-unk&model_name=trt-jp6&model_tag=v1.0", headers=d7_env["hdr"]).get_json()
        assert s_ok["deployment"] is not None and s_ok["deployment"]["model_tag"] == "v2.0"
        assert s_old["deployment"] is None
        assert s_unk["deployment"] is None
