"""Real integration & unit tests for Razorpay/GST red-flag fixes + Tier 1/2 moat features."""

import base64
import hashlib
import io
import json
import os
import struct
import sys
import uuid
import zipfile
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519

ROOT = Path(__file__).resolve().parents[2]
SRV = ROOT / "sdk" / "server"
if str(SRV) not in sys.path:
    sys.path.insert(0, str(SRV))

import api as api_mod  # noqa: E402
import billing as billing_mod  # noqa: E402
import ota_crypto  # noqa: E402


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("MLOPS_DB", str(tmp_path / "t12.db"))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("MLOPS_GST_REGISTERED", raising=False)
    monkeypatch.delenv("SELLER_GSTIN", raising=False)
    api_mod.DB_PATH = str(tmp_path / "t12.db")
    api_mod.init_db()
    api_mod.app.config["TESTING"] = True
    with api_mod.app.test_client() as c:
        yield c


def _reg_and_key(client):
    email = f"t12_{uuid.uuid4().hex[:8]}@example.com"
    r = client.post(
        "/v1/auth/register",
        json={"name": "Owner", "email": email, "password": "StrongPassword123!"},
    )
    assert r.status_code in (200, 201), r.get_data(as_text=True)
    # Use session cookie + CSRF header for mutating tenant routes
    csrf = ""
    ck = client.get_cookie("mlops_csrf")
    if ck is not None:
        csrf = ck.value
    data = r.get_json() or {}
    uid = (data.get("user") or {}).get("id") or data.get("id") or ""
    if not uid:
        row = api_mod.db_query(api_mod.get_db(), "SELECT id FROM api_keys WHERE name = ? OR id LIKE 'user_%' ORDER BY rowid DESC LIMIT 1", (email,), fetchone=True)
        uid = row["id"] if row else ""
    hdrs = {"X-CSRF-Token": csrf} if csrf else {}
    return uid, hdrs


def _make_safetensors(tensors: dict[str, bytes]) -> bytes:
    hdr = {}
    chunks = []
    off = 0
    for k, v in tensors.items():
        hdr[k] = {"dtype": "F32", "shape": [len(v) // 4], "data_offsets": [off, off + len(v)]}
        chunks.append(v)
        off += len(v)
    hb = json.dumps(hdr, separators=(",", ":")).encode("utf-8")
    return struct.pack("<Q", len(hb)) + hb + b"".join(chunks)


def test_gst_gate_off_by_default_and_on_when_registered(client, monkeypatch):
    # Default: unregistered individual -> 0% GST, Bill of Supply, trial_days accurate
    p = client.get("/v1/billing/plans").get_json()
    assert p["gst_registered"] is False
    assert p["gst_rate_india_pct"] == 0.0
    assert p["trial_days"] == {"stripe": 14, "razorpay": 0}

    tid, _ = _reg_and_key(client)
    st = client.get("/v1/billing/status").get_json()
    assert st["gst_registered"] is False
    with api_mod.app.app_context():
        inv_off = billing_mod._record_invoice(
            api_mod.get_db(), api_mod.db_query, tid, "razorpay", "pay_test_1", "starter_pro", "INR", 399900
        )
    assert inv_off["gst_rate_pct"] == 0.0
    assert inv_off["tax_minor"] == 0
    assert inv_off["subtotal_minor"] == 399900
    html_off = client.get(f"/v1/billing/invoices/{inv_off['invoice_number']}?format=html").get_data(as_text=True)
    assert "Bill of Supply" in html_off
    assert "Configure SELLER_GSTIN" not in html_off

    # Registered: 18% GST applies cleanly
    monkeypatch.setenv("MLOPS_GST_REGISTERED", "true")
    monkeypatch.setenv("SELLER_GSTIN", "29ABCDE1234F1Z5")
    with api_mod.app.app_context():
        inv_on = billing_mod._record_invoice(
            api_mod.get_db(), api_mod.db_query, tid, "razorpay", "pay_test_2", "growth", "INR", 799900
        )
    assert inv_on["gst_rate_pct"] == 18.0
    assert inv_on["tax_minor"] > 0
    html_on = client.get(f"/v1/billing/invoices/{inv_on['invoice_number']}?format=html").get_data(as_text=True)
    assert "Tax Invoice" in html_on
    assert "29ABCDE1234F1Z5" in html_on


def test_tensor_aware_delta_safetensors_and_zip():
    big_unchanged = os.urandom(65536)
    t1_old = os.urandom(1024)
    t1_new = os.urandom(1024)
    old_st = _make_safetensors({"backbone": big_unchanged, "head": t1_old})
    new_st = _make_safetensors({"backbone": big_unchanged, "head": t1_new})
    patch = ota_crypto.generate_tensor_delta(old_st, new_st, "model.safetensors")
    assert patch[:8] == ota_crypto.TENSOR_DELTA_MAGIC
    assert len(patch) < len(new_st) * 0.1  # >90% smaller because 64KB backbone is COPY!
    rebuilt = ota_crypto.apply_tensor_delta(old_st, patch)
    assert rebuilt == new_st
    kind, best = ota_crypto.pick_best_delta(old_st, new_st, "model.safetensors")
    assert kind in ("mloptdl1", "bsdiff40") and len(best) < len(new_st) * 0.1

    # .pt/.zip round-trip (verifies every unpacked tensor payload SHA-256)
    def _mk_zip(head_b: bytes) -> bytes:
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("archive/data/0", big_unchanged)
            zf.writestr("archive/data/1", head_b)
        return buf.getvalue()

    old_z = _mk_zip(t1_old)
    new_z = _mk_zip(t1_new)
    z_patch = ota_crypto.generate_tensor_delta(old_z, new_z, "weights.pt")
    assert len(z_patch) < len(new_z) * 0.1
    rebuilt_z = ota_crypto.apply_tensor_delta(old_z, z_patch)
    with zipfile.ZipFile(io.BytesIO(rebuilt_z), "r") as zf:
        assert zf.read("archive/data/0") == big_unchanged
        assert zf.read("archive/data/1") == t1_new


def test_shadow_eval_hil_report_attestation_policy_active_learning_and_evidence(client):
    tid, hdrs = _reg_and_key(client)

    # 1. Register a device
    dr = client.post(
        "/v1/devices/register",
        headers=hdrs,
        json={"name": "orin-line-1", "hw_class": "jetson_orin", "model_name": "defect-det", "model_tag": "v1"},
    )
    assert dr.status_code in (200, 201), dr.get_data(as_text=True)
    dev_id = dr.get_json().get("device_id") or dr.get_json().get("id")

    # 2. Power/dock/idle rollout policy (Feature #7)
    cr = client.patch(
        f"/v1/devices/{dev_id}/config",
        headers=hdrs,
        json={
            "ota_require_charging": True,
            "ota_require_docked": True,
            "ota_require_idle": True,
            "ota_min_battery_pct": 40,
            "ota_require_unmetered": True,
            "al_trigger_enabled": True,
            "al_min_kl_score": 0.4,
            "al_max_confidence": 0.6,
        },
    )
    assert cr.status_code == 200, cr.get_data(as_text=True)
    hb_low = client.post(
        f"/v1/devices/{dev_id}/heartbeat",
        headers=hdrs,
        json={"battery_pct": 25, "charging": False, "docked": False, "idle": False, "network_metered": True},
    )
    assert hb_low.status_code == 200
    sy = client.get(f"/v1/sync?device_id={dev_id}").get_json()
    assert sy["rollout_policy"]["eligible"] is False
    assert set(sy["rollout_policy"]["defer_reasons"]) == {
        "on_battery", "undocked", "busy_inference", "below_min_battery_40%", "metered_network"
    }

    # 3. Trigger-only active learning (Feature #5)
    sk = client.post(
        "/v1/active-learning/samples",
        headers=hdrs,
        json={"device_id": dev_id, "phash": "abc1", "kl_score": 0.05, "confidence": 0.95, "enforce_trigger": True},
    )
    assert sk.status_code == 200 and sk.get_json()["stored"] is False
    st = client.post(
        "/v1/active-learning/samples",
        headers=hdrs,
        json={"device_id": dev_id, "phash": "abc2", "kl_score": 0.72, "confidence": 0.41, "enforce_trigger": True},
    )
    assert st.status_code == 201 and st.get_json()["stored"] is True

    # 4. Ed25519 / TPM attestation challenge-response (Feature #6)
    ch = client.post(f"/v1/devices/{dev_id}/attest/challenge", headers=hdrs).get_json()
    nonce = ch["nonce"]
    priv = ed25519.Ed25519PrivateKey.generate()
    pub_raw = priv.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    pub_b64 = base64.b64encode(pub_raw).decode("ascii")
    pcr = hashlib.sha256(b"pcr0").hexdigest()
    bad_sig = base64.b64encode(priv.sign(b"wrong")).decode("ascii")
    r_bad = client.post(
        f"/v1/devices/{dev_id}/attest/verify",
        headers=hdrs,
        json={"nonce": nonce, "pubkey_b64": pub_b64, "signature_b64": bad_sig, "provider": "tpm2", "pcr_digest": pcr},
    )
    assert r_bad.status_code == 401
    good_sig = base64.b64encode(priv.sign(f"mlops-attest-v1:{dev_id}:{nonce}:{pcr}".encode("utf-8"))).decode("ascii")
    r_ok = client.post(
        f"/v1/devices/{dev_id}/attest/verify",
        headers=hdrs,
        json={"nonce": nonce, "pubkey_b64": pub_b64, "signature_b64": good_sig, "provider": "tpm2", "pcr_digest": pcr},
    )
    assert r_ok.status_code == 200
    assert r_ok.get_json()["hardware_rooted"] is True
    # Single-use nonce replay rejected
    r_rep = client.post(
        f"/v1/devices/{dev_id}/attest/verify",
        headers=hdrs,
        json={"nonce": nonce, "pubkey_b64": pub_b64, "signature_b64": good_sig, "provider": "tpm2", "pcr_digest": pcr},
    )
    assert r_rep.status_code == 400

    # 5. HIL compiler job report (Feature #1)
    with api_mod.app.app_context():
        api_mod.db_query(
            api_mod.get_db(),
            "INSERT INTO job_queue (id, tenant_id, job_type, payload, status) VALUES (?, ?, 'model_compile', '{}', 'pending')",
            ("job_hil_1", tid),
            commit=True,
        )
    hr = client.post(
        "/v1/compiler/jobs/job_hil_1/report",
        headers=hdrs,
        json={"hil_verified": True, "execution_mode": "onnxruntime_quantize_dynamic_qint8", "target": "onnx", "precision": "int8", "p50_ms": 4.2, "p95_ms": 6.1, "fps": 238.1, "cosine_similarity": 0.998, "output_sha256": "a" * 64},
    )
    assert hr.status_code == 200 and hr.get_json()["hil_report"]["hil_verified"] is True
    hg = client.get("/v1/compiler/jobs/job_hil_1").get_json()
    assert hg["result"]["hil_report"]["fps"] == 238.1

    # 6. Shadow-mode output diff gate (Feature #2)
    with api_mod.app.app_context():
        api_mod.db_query(
            api_mod.get_db(),
            "INSERT INTO deployments (id, owner_id, model_name, model_tag, target, status, strategy) VALUES (?, ?, 'defect-det', 'v2', 'all', 'running', 'shadow')",
            ("dep_sh_1", tid),
            commit=True,
        )
    sh_hold = client.post("/v1/deployments/dep_sh_1/shadow-eval", headers=hdrs, json={"sample_count": 5}).get_json()
    assert sh_hold["verdict"] == "hold"
    sh_pass = client.post(
        "/v1/deployments/dep_sh_1/shadow-eval",
        headers=hdrs,
        json={"sample_count": 40, "slot_a_conf": 0.90, "slot_b_conf": 0.88, "slot_a_p95_ms": 10, "slot_b_p95_ms": 11, "kl_divergence": 0.09, "class_mismatch_rate": 0.03},
    ).get_json()
    assert sh_pass["verdict"] == "pass"
    sh_rb = client.post(
        "/v1/deployments/dep_sh_1/shadow-eval",
        headers=hdrs,
        json={"sample_count": 40, "slot_a_conf": 0.92, "slot_b_conf": 0.65, "slot_a_p95_ms": 10, "slot_b_p95_ms": 18, "kl_divergence": 0.72, "class_mismatch_rate": 0.30},
    ).get_json()
    assert sh_rb["verdict"] == "rollback" and sh_rb["deployment_paused"] is True

    # 7. Compliance & provenance evidence pack (Feature #3)
    ep = client.get("/v1/compliance/evidence-pack?framework=all").get_json()
    assert ep["schema"] == "mlops-evidence-pack-v1"
    assert ep["audit_chain"]["verified"] is True
    assert ep["counts"]["hil_verified_compiles"] == 1
    assert ep["counts"]["hardware_attested_devices"] == 1
    assert ep["controls"]["eu_ai_act"]["art_15_accuracy_robustness"] == "evidenced"
    assert ep["controls"]["iec_62304"]["sec_6_2_hardware_identity"] == "evidenced"
    assert ep["signature_ed25519"] and ep["pack_sha256"]
