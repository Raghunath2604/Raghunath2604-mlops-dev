"""End-to-end integration tests for Pillars 1-4 control-plane endpoints (zero mocks)."""

from __future__ import annotations

import base64
import importlib
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = ROOT / "sdk" / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("TESTING", "true")
    monkeypatch.setenv("MLOPS_DB", str(tmp_path / "pillars_test.db"))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)
    import api as api_mod
    importlib.reload(api_mod)
    api_mod.DB_PATH = str(tmp_path / "pillars_test.db")
    api_mod.init_db()
    with api_mod.app.test_client() as tc:
        yield tc


def _register_and_device(client, email: str, device_id: str) -> tuple[str, dict]:
    r = client.post(
        "/v1/auth/register",
        json={"name": email.split("@")[0], "email": email, "password": "TestPassword123!"},
    )
    assert r.status_code in (200, 201), r.get_data(as_text=True)
    body = r.get_json() or {}
    api_key = body.get("api_key") or (body.get("user") or {}).get("api_key") or ""
    headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
    if not headers:
        ck = client.get_cookie("mlops_csrf")
        if ck:
            headers["X-CSRF-Token"] = ck.value
    reg = client.post(
        "/v1/devices/register",
        json={"device_id": device_id, "name": device_id, "hw_class": "jetson_orin", "arch": "arm64"},
        headers=headers,
    )
    assert reg.status_code in (200, 201), reg.get_data(as_text=True)
    rbody = reg.get_json() or {}
    actual_id = (
        rbody.get("device_id")
        or rbody.get("id")
        or (rbody.get("device") or {}).get("id")
        or (rbody.get("data") or {}).get("device_id")
        or (rbody.get("data") or {}).get("id")
        or device_id
    )
    return actual_id, headers


def test_rescue_session_lifecycle_and_rbac(client):
    did, hdr = _register_and_device(client, "ops_rescue@mlopsde.me", "dev-rescue-01")

    # Non-admin cannot request exec mode (readonly only).
    deny = client.post("/v1/rescue/sessions", json={"device_id": did, "argv": ["uname", "-a"], "mode": "exec"}, headers=hdr)
    assert deny.status_code == 403

    # Create valid readonly diagnostic command.
    c = client.post("/v1/rescue/sessions", json={"device_id": did, "argv": ["uptime"], "mode": "readonly", "ttl_s": 300}, headers=hdr)
    assert c.status_code == 201
    cmd_id = c.get_json()["session"]["command_id"]

    # First poll returns command; second poll returns 204 (single-use dispatch).
    p1 = client.get(f"/v1/rescue/poll?device_id={did}", headers=hdr)
    assert p1.status_code == 200
    assert p1.get_json()["command"]["command_id"] == cmd_id
    p2 = client.get(f"/v1/rescue/poll?device_id={did}", headers=hdr)
    assert p2.status_code == 204

    # Device posts bounded output result.
    res = client.post(
        "/v1/rescue/result",
        json={"device_id": did, "command_id": cmd_id, "exit_code": 0, "output": "up 4 days, 2 users"},
        headers=hdr,
    )
    assert res.status_code == 200
    assert res.get_json()["session"]["status"] == "completed"

    listing = client.get(f"/v1/rescue/sessions?device_id={did}", headers=hdr)
    assert listing.status_code == 200
    assert listing.get_json()["total"] == 1


def test_federated_delta_rejects_plaintext_and_accepts_mlopsenc1(client):
    did, hdr = _register_and_device(client, "fed_owner@mlopsde.me", "dev-fed-01")

    # Plaintext payload must be rejected.
    bad = client.post(
        "/v1/federated/deltas",
        json={
            "device_id": did,
            "base_model_name": "yolov8s",
            "adapter_tag": "site-a",
            "cipher_envelope_b64": base64.b64encode(b"RAW_UNENCRYPTED_WEIGHTS").decode(),
        },
        headers=hdr,
    )
    assert bad.status_code == 400

    # Valid MLOPSENC1 envelope accepted.
    fake_env = b"MLOPSENC1" + b"\x01" * 12 + b"\x02" * 32
    ok = client.post(
        "/v1/federated/deltas",
        json={
            "device_id": did,
            "base_model_name": "yolov8s",
            "base_model_tag": "v1.0",
            "adapter_tag": "site-a",
            "cipher_envelope_b64": base64.b64encode(fake_env).decode(),
            "calibration": {"sample_count": 25, "recommended_threshold": 0.62},
        },
        headers=hdr,
    )
    assert ok.status_code == 201
    listed = client.get("/v1/federated/deltas", headers=hdr)
    assert listed.status_code == 200
    assert listed.get_json()["total"] == 1


def test_replays_and_compliance_posture(client):
    did, hdr = _register_and_device(client, "rep_owner@mlopsde.me", "dev-rpl-01")

    r = client.post(
        "/v1/replays",
        json={
            "replay_id": "rpl-dev-rpl-01-1",
            "device_id": did,
            "model_name": "pcb-qa",
            "from_tag": "v2.0",
            "to_tag": "v1.9",
            "trigger_reason": "kl_spike",
            "kl_score": 0.88,
            "hw_class": "jetson_orin",
            "arch": "arm64",
        },
        headers=hdr,
    )
    assert r.status_code == 201
    assert "live.mujoco.org" in r.get_json()["replay"]["mujoco_live_url"]

    replays = client.get("/v1/replays", headers=hdr)
    assert replays.status_code == 200
    assert replays.get_json()["total"] == 1

    posture = client.get("/v1/compliance/posture", headers=hdr)
    assert posture.status_code == 200
    body = posture.get_json()
    assert body["total_devices"] >= 1
    assert body["incident_replays"] == 1
    assert body["audit_chain_algorithm"] == "sha256_hash_chain"
