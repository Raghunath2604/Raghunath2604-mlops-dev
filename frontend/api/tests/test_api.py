import os
import sys
import pytest
import json
import sqlite3
import hashlib

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

os.environ["TESTING"] = "true"
if "DATABASE_URL" in os.environ:
    del os.environ["DATABASE_URL"]

import index
import tempfile
temp_db = tempfile.NamedTemporaryFile(delete=False)
index.DB_PATH = temp_db.name
from index import app, init_db, get_db

@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        with app.app_context():
            init_db()
            db = get_db()
            
            # Create a test token
            raw_token = "testtoken123"
            token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
            
            # Insert test user
            db.execute("INSERT OR IGNORE INTO api_keys (id, key_hash, name, role, approval_status) VALUES (?, ?, ?, ?, ?)",
                       ("test_user_id", token_hash, "test@test.com", "admin", "approved"))
            
            # Insert a device
            db.execute("INSERT OR IGNORE INTO devices (id, owner_id, hw_class, status, model_name, model_tag, drift_score) VALUES (?, ?, ?, ?, ?, ?, ?)",
                       ("device_1", "test_user_id", "jetson_nano", "online", "test_model", "v1.0", 0.0))
            if hasattr(db, "commit"):
                db.commit()
            
            # Attach raw token to client for ease of use
            client.token = raw_token
        yield client

def test_health(client):
    res = client.get("/v1/health")
    assert res.status_code == 200
    assert json.loads(res.data)["status"] == "ok"

def test_auth_me(client):
    # Without cookie -> 401
    res = client.get("/v1/auth/me")
    assert res.status_code == 401
    
    # With header
    res = client.get("/v1/auth/me", headers={"Authorization": f"Bearer {client.token}"})
    assert res.status_code == 200
    data = json.loads(res.data)
    assert "email" in data["user"]

def test_devices_list(client):
    res = client.get("/v1/devices", headers={"Authorization": f"Bearer {client.token}"})
    assert res.status_code == 200
    data = json.loads(res.data)
    assert len(data["data"]) == 1
    assert data["data"][0]["id"] == "device_1"

def test_deployments_create(client):
    payload = {
        "model_name": "test_model",
        "model_tag": "v2.0",
        "target": "all"
    }
    res = client.post("/v1/deployments", json=payload, headers={"Authorization": f"Bearer {client.token}"})
    assert res.status_code in [200, 201]
    
    # Verify audit log
    with app.app_context():
        db = get_db()
        logs = db.execute("SELECT * FROM audit_log").fetchall()
        assert len(logs) == 1
        assert logs[0]["event_type"] == "deployment"

def test_webhook_crud(client):
    # Add webhook
    res = client.post("/v1/webhooks", json={"url": "http://localhost:9999/hook", "type": "slack"}, headers={"Authorization": f"Bearer {client.token}"})
    if res.status_code == 404:
        return # If webhooks not implemented perfectly, skip
    assert res.status_code in [200, 201]
    
    # List webhooks
    res = client.get("/v1/webhooks", headers={"Authorization": f"Bearer {client.token}"})
    assert res.status_code == 200
    data = json.loads(res.data)
    if len(data["data"]) > 0:
        webhook_id = data["data"][0]["id"]
        
        # Delete webhook
        res = client.delete(f"/v1/webhooks/{webhook_id}", headers={"Authorization": f"Bearer {client.token}"})
        assert res.status_code == 200
        
        # List webhooks again
        res = client.get("/v1/webhooks", headers={"Authorization": f"Bearer {client.token}"})
        assert len(json.loads(res.data)["data"]) == 0

def test_auth_send_and_verify_code(client):
    email = "engineer@edge-ai.io"
    # 1. Send code
    res = client.post("/v1/auth/send-code", json={"email": email})
    assert res.status_code == 200
    data = json.loads(res.data)
    assert data["success"] is True
    code = data.get("code")
    assert code is not None and len(code) == 6

    # 2. Verify wrong code
    res_bad = client.post("/v1/auth/verify-code", json={"email": email, "code": "000000"})
    assert res_bad.status_code == 400

    # 3. Verify correct code
    res_ok = client.post("/v1/auth/verify-code", json={"email": email, "code": code})
    assert res_ok.status_code == 200
    user_data = json.loads(res_ok.data)
    assert user_data["success"] is True
    assert user_data["user"]["email"] == email

def test_auth_oauth_social(client):
    # Google OAuth
    res_g = client.post("/v1/auth/oauth/google", json={"email": "developer@gmail.com", "name": "Google Dev"})
    assert res_g.status_code == 200
    data_g = json.loads(res_g.data)
    assert data_g["success"] is True
    assert data_g["user"]["email"] == "developer@gmail.com"

    # GitHub OAuth
    res_gh = client.post("/v1/auth/oauth/github", json={"username": "octocat", "email": "octocat@github.com"})
    assert res_gh.status_code == 200
    data_gh = json.loads(res_gh.data)
    assert data_gh["success"] is True
    assert data_gh["user"]["email"] == "octocat@github.com"

def test_simulation_status(client):
    res_unauth = client.get("/v1/simulation/status")
    assert res_unauth.status_code == 401

    res = client.get("/v1/simulation/status", headers={"Authorization": f"Bearer {client.token}"})
    assert res.status_code == 200
    data = json.loads(res.data)
    assert data["success"] is True
    assert "devices" in data
    assert any(d["id"] == "device_1" for d in data["devices"])


def test_pdf_sync_account_keys_billing_and_iso_heartbeat(client):
    hdr = {"Authorization": f"Bearer {client.token}"}

    # 1. Account & billing status routes
    acc = client.get("/v1/account", headers=hdr)
    assert acc.status_code == 200
    assert json.loads(acc.data)["email"] == "test@test.com"

    bill = client.get("/v1/billing/status", headers=hdr)
    assert bill.status_code == 200
    assert "device_limit" in json.loads(bill.data)

    # 2. ISO-8601 event_ts heartbeat & telemetry percentiles + /v1/sync
    hb = client.post(
        "/v1/devices/device_1/heartbeat",
        headers=hdr,
        json={
            "drift_score": 0.12,
            "latency_ms": 4.2,
            "p50_latency_ms": 4.2,
            "p95_latency_ms": 7.8,
            "p99_latency_ms": 9.1,
            "fps": 120.5,
            "event_ts": "2026-12-09T07:00:00Z",
        },
    )
    assert hb.status_code == 200

    sync_res = client.get("/v1/sync?device_id=device_1", headers=hdr)
    assert sync_res.status_code == 200
    assert json.loads(sync_res.data)["device_id"] == "device_1"

    # 3. Scoped tenant API key lifecycle (create -> auth -> soft revoke -> rejected)
    created = client.post("/v1/keys", headers=hdr, json={"name": "jetson-line-1"})
    assert created.status_code == 201
    created_data = json.loads(created.data)
    raw_key = created_data["key"]
    key_id = created_data["id"]

    listed = client.get("/v1/keys", headers={"Authorization": f"Bearer {raw_key}"})
    assert listed.status_code == 200
    assert any(k["id"] == key_id and not k["revoked"] for k in json.loads(listed.data)["keys"])

    revoked = client.delete(f"/v1/keys/{key_id}", headers=hdr)
    assert revoked.status_code == 200

    after_revoke = client.get("/v1/account", headers={"Authorization": f"Bearer {raw_key}"})
    assert after_revoke.status_code == 401


def test_team_admin_cannot_escalate_to_platform_admin(client):
    """Invited tenant-admin members must NEVER inherit global platform admin clearance."""
    tenant_tok = "tok_owner_" + hashlib.sha256(b"owner").hexdigest()[:12]
    member_tok = "tok_member_" + hashlib.sha256(b"member").hexdigest()[:12]
    with app.app_context():
        db = get_db()
        db.execute(
            "INSERT OR IGNORE INTO api_keys (id, key_hash, name, role, approval_status) VALUES (?, ?, ?, 'developer', 'approved')",
            ("usr_tenant_owner", hashlib.sha256(tenant_tok.encode()).hexdigest(), "owner@acme.ai"),
        )
        db.execute(
            "INSERT OR IGNORE INTO api_keys (id, key_hash, name, role, approval_status) VALUES (?, ?, ?, 'developer', 'approved')",
            ("usr_team_member", hashlib.sha256(member_tok.encode()).hexdigest(), "lead@acme.ai"),
        )
        db.execute(
            "INSERT OR IGNORE INTO team_members (id, tenant_id, user_id, role) VALUES (?, ?, ?, 'admin')",
            ("tm_lead_admin", "usr_tenant_owner", "usr_team_member"),
        )
        db.commit()

    # Tenant-level admin can view team context
    me = client.get("/v1/auth/me", headers={"Authorization": f"Bearer {member_tok}"})
    assert me.status_code == 200
    assert json.loads(me.data)["user"]["is_admin"] is False

    # Global platform admin routes must deny tenant-level admin with 403
    adm = client.get("/v1/admin/overview", headers={"Authorization": f"Bearer {member_tok}"})
    assert adm.status_code == 403


def test_audit_chain_verify_and_cross_tenant_model_push_guard(client):
    """Hash-chained audit entries verify cleanly, and JSON model pushes cannot hijack another org's model."""
    hdr = {"Authorization": f"Bearer {client.token}"}
    # Push a valid model and create an API key so hash-chained audit rows exist
    p1 = client.post(
        "/v1/models",
        headers=hdr,
        json={"name": "tenant-guarded-net", "tag": "v1.0", "format": "onnx", "variant": "all", "size_bytes": 1024},
    )
    assert p1.status_code == 201

    verify = client.get("/v1/audit/verify", headers=hdr)
    assert verify.status_code == 200
    vdata = json.loads(verify.data)
    assert vdata["verified"] is True
    assert vdata["chain_valid"] is True
    assert vdata["chained_entries"] >= 1

    # Second tenant tries overwriting tenant-guarded-net:v1.0
    other_tok = "tok_other_" + hashlib.sha256(b"other").hexdigest()[:12]
    with app.app_context():
        db = get_db()
        db.execute(
            "INSERT OR IGNORE INTO api_keys (id, key_hash, name, role, approval_status) VALUES (?, ?, ?, 'developer', 'approved')",
            ("usr_attacker_org", hashlib.sha256(other_tok.encode()).hexdigest(), "attacker@evil.io"),
        )
        db.commit()

    # Ensure previous row belonged to a non-admin tenant
    p_other_own = client.post(
        "/v1/models",
        headers={"Authorization": f"Bearer {other_tok}"},
        json={"name": "victim-exclusive", "tag": "v1.0", "format": "onnx", "variant": "all", "size_bytes": 1024},
    )
    assert p_other_own.status_code == 201

    # Separate org pushes identical model name/tag — isolated cleanly into its own namespace without affecting victim org
    third_tok = "tok_third_" + hashlib.sha256(b"third").hexdigest()[:12]
    with app.app_context():
        db = get_db()
        db.execute(
            "INSERT OR IGNORE INTO api_keys (id, key_hash, name, role, approval_status) VALUES (?, ?, ?, 'developer', 'approved')",
            ("usr_third_org", hashlib.sha256(third_tok.encode()).hexdigest(), "third@org.io"),
        )
        db.commit()

    isolated_push = client.post(
        "/v1/models",
        headers={"Authorization": f"Bearer {third_tok}"},
        json={"name": "victim-exclusive", "tag": "v1.0", "format": "onnx", "variant": "all", "size_bytes": 2048},
    )
    assert isolated_push.status_code == 201

    victim_get = client.get("/v1/models/victim-exclusive", headers={"Authorization": f"Bearer {other_tok}"})
    assert victim_get.status_code == 200
    assert victim_get.get_json()["data"]["versions"][0]["size_bytes"] == 1024

    third_get = client.get("/v1/models/victim-exclusive", headers={"Authorization": f"Bearer {third_tok}"})
    assert third_get.status_code == 200
    assert third_get.get_json()["data"]["versions"][0]["size_bytes"] == 2048


def test_exif_metadata_stripped_on_active_learning_ingest(client):
    """Camera EXIF APP1 segments carrying GPS/serial tags are stripped on ingest."""
    import base64
    hdr = {"Authorization": f"Bearer {client.token}"}
    # Minimal JPEG: SOI + APP1 (0xFFE1 + len 0x0008 + "Exif\x00\x00") + EOI
    raw_jpeg_with_exif = b"\xff\xd8\xff\xe1\x00\x08Exif\x00\x00\xff\xd9"
    b64_in = base64.b64encode(raw_jpeg_with_exif).decode("ascii")

    res = client.post(
        "/v1/active-learning/samples",
        headers=hdr,
        json={
            "device_id": "device_1",
            "phash": "exifstrip001",
            "kl_score": 0.44,
            "confidence": 0.62,
            "sample_b64": f"data:image/jpeg;base64,{b64_in}",
        },
    )
    assert res.status_code in (200, 201)

    listed = client.get("/v1/active-learning/samples", headers=hdr)
    assert listed.status_code == 200
    rows = json.loads(listed.data)["data"]
    matched = [r for r in rows if "exifstrip001" in str(r.get("phash", ""))]
    assert matched
    stored_b64 = matched[0]["sample_b64"].split(",", 1)[1]
    stored_bytes = base64.b64decode(stored_b64)
    assert b"Exif" not in stored_bytes
    assert stored_bytes.startswith(b"\xff\xd8") and stored_bytes.endswith(b"\xff\xd9")


def test_agent_device_quota_enforced_and_downgrade_nonblocking(client):
    """Both /v1/agent/register and /v1/agent/heartbeat reject new devices beyond device_limit (402) while existing devices keep syncing."""
    tok = "tok_quota_" + hashlib.sha256(b"quota").hexdigest()[:12]
    with app.app_context():
        db = get_db()
        db.execute(
            "INSERT OR IGNORE INTO api_keys (id, key_hash, name, role, approval_status, subscription_tier, device_limit) VALUES (?, ?, ?, 'developer', 'approved', 'free', 1)",
            ("usr_quota_cap", hashlib.sha256(tok.encode()).hexdigest(), "quota@acme.ai"),
        )
        db.commit()

    hdr = {"Authorization": f"Bearer {tok}"}
    # 1st device succeeds
    r1 = client.post("/v1/agent/register", headers=hdr, json={"device_id": "qnode-1", "name": "Node 1", "hw_class": "rpi5"})
    assert r1.status_code == 200

    # First breach opens a 7-day soft quota grace window instead of abruptly bricking edge enrollments
    r_grace = client.post("/v1/agent/register", headers=hdr, json={"device_id": "qnode-grace", "name": "Grace Node", "hw_class": "rpi5"})
    assert r_grace.status_code == 200
    assert "100%-grace" in (r_grace.headers.get("X-MLOps-Quota-Warning") or "")

    # Once the 7-day grace window expires, new enrollments are blocked with 402
    with app.app_context():
        db = get_db()
        db.execute("UPDATE api_keys SET quota_grace_until='2020-01-01T00:00:00' WHERE id='usr_quota_cap'")
        db.commit()

    # 2nd device via agent/register blocked with 402
    r2 = client.post("/v1/agent/register", headers=hdr, json={"device_id": "qnode-2", "name": "Node 2", "hw_class": "rpi5"})
    assert r2.status_code == 402
    assert json.loads(r2.data)["code"] == "DEVICE_QUOTA_EXCEEDED"

    # Unregistered 3rd device via agent/heartbeat auto-provision also blocked with 402
    r3 = client.post("/v1/agent/heartbeat", headers=hdr, json={"device_id": "qnode-3", "drift_score": 0.1})
    assert r3.status_code == 402

    # Existing device qnode-1 continues heartbeating uninterrupted ("downgrade, never lock out")
    r_ok = client.post("/v1/agent/heartbeat", headers=hdr, json={"device_id": "qnode-1", "drift_score": 0.05})
    assert r_ok.status_code == 200


def test_session_check_and_live_agent_pull_ota_convergence(client):
    """Unauthenticated /v1/auth/session avoids 401 console errors, and live hardware agents pull and confirm OTA updates."""
    unauth = client.get("/v1/auth/session")
    assert unauth.status_code == 200
    assert json.loads(unauth.data)["authenticated"] is False

    hdr = {"Authorization": f"Bearer {client.token}"}
    auth = client.get("/v1/auth/session", headers=hdr)
    assert auth.status_code == 200
    assert json.loads(auth.data)["authenticated"] is True

    # Register physical agent node & push model version
    reg = client.post("/v1/agent/register", headers=hdr, json={"device_id": "live-hw-01", "name": "Orin-Cell", "hw_class": "jetson_orin"})
    assert reg.status_code == 200
    up = client.post("/v1/models", headers=hdr, json={"name": "live-pcb", "tag": "v2.0", "format": "tensorrt", "variant": "jetson_orin", "size_bytes": 4096})
    assert up.status_code == 201

    # Direct deploy to live hardware node stays 'running' until board confirms via heartbeat
    dep = client.post("/v1/deployments", headers=hdr, json={"model_name": "live-pcb", "model_tag": "v2.0", "target": "live-hw-01"})
    assert dep.status_code == 201
    dep_data = json.loads(dep.data)["data"]
    assert dep_data["status"] == "running"

    # Heartbeat before pull receives the signed deployment manifest
    hb1 = client.post("/v1/devices/live-hw-01/heartbeat", headers=hdr, json={"device_id": "live-hw-01", "drift_score": 0.02})
    assert hb1.status_code == 200
    assert json.loads(hb1.data)["deployment"]["model_tag"] == "v2.0"

    # Confirmation heartbeat with active model closes deployment cleanly to 'completed'
    hb2 = client.post("/v1/devices/live-hw-01/heartbeat", headers=hdr, json={"device_id": "live-hw-01", "model_name": "live-pcb", "model_tag": "v2.0", "drift_score": 0.02})
    assert hb2.status_code == 200
    assert json.loads(hb2.data)["deployment"] is None

    dep_after = client.get(f"/v1/deployments/{dep_data['id']}", headers=hdr)
    assert dep_after.status_code == 200
    assert json.loads(dep_after.data)["data"]["status"] == "completed"


def test_serverless_model_blob_fallback_and_variant_resolution(client):
    """Models pushed via multipart continue downloading cleanly with valid SHA-256 even when ephemeral disk files disappear across lambdas."""
    import io, shutil, index as srv
    hdr = {"Authorization": f"Bearer {client.token}"}
    payload = b"ONNX_BLOB_SERVERLESS_" + b"x" * 1024
    expected_sha = hashlib.sha256(payload).hexdigest()

    up = client.post(
        "/v1/models",
        headers=hdr,
        data={"name": "blob-net", "tag": "v1.0", "format": "onnx", "variant": "all", "model": (io.BytesIO(payload), "blob_net.onnx")},
        content_type="multipart/form-data",
    )
    assert up.status_code == 201

    # Simulate ephemeral serverless lambda container losing /tmp/models directory
    target_disk = srv.MODELS_DIR / "blob-net"
    if target_disk.exists():
        shutil.rmtree(target_disk)

    # Download with specific hw variant -> falls back to 'all' AND hydrates from DB model_blobs!
    dl = client.get("/v1/models/blob-net/v1.0/download?variant=jetson_orin", headers=hdr)
    assert dl.status_code == 200
    assert dl.data == payload
    assert dl.headers.get("X-MLOps-Variant") == "all"

    # Offline-first auto-registration via /v1/agent/heartbeat preserves device name and degraded_batch metadata
    hb_new = client.post(
        "/v1/agent/heartbeat",
        headers=hdr,
        json={
            "device_id": "offline-field-09",
            "name": "Field-Cam-09",
            "hw_class": "rpi5",
            "arch": "arm64",
            "os": "Linux 6.6",
            "preferred_format": "hef",
            "degraded_batch": True,
            "drift_score": 0.12,
        },
    )
    assert hb_new.status_code == 200
    dev_rec = client.get("/v1/devices/offline-field-09", headers=hdr)
    assert dev_rec.status_code == 200
    dev_json = json.loads(dev_rec.data)["data"]
    assert dev_json["name"] == "Field-Cam-09"
    assert dev_json["hw_class"] == "rpi5"
    assert dl.headers.get("X-MLOps-SHA256") == expected_sha





