"""Comprehensive integration tests for Modules 2, 3, 4 & 5:
- Ed25519 artifact signing & verification
- Cross-language BSDIFF40 binary delta generation
- Multi-silicon + GGUF/LoRA compiler endpoints
- Read-only SQL Ops Copilot & automated rollback post-mortem synthesis
- Closed-loop Active Learning hard-example pHash deduplication & export
- RBAC clearance isolation (demo developer vs master admin)
"""

import hashlib
import io
import json
import sys
import uuid
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = REPO_ROOT / "sdk" / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

from ota_crypto import (
    BSDIFF_MAGIC,
    generate_bsdiff4_patch,
    load_or_create_signing_key,
    sign_artifact,
    verify_artifact_signature,
)
from copilot import execute_readonly_sql
import api as server_api


@pytest.fixture
def flask_client(tmp_path):
    import os
    import secrets
    os.environ["TESTING"] = "true"
    os.environ.pop("DATABASE_URL", None)
    server_api.app.config["TESTING"] = True
    server_api.DB_PATH = str(tmp_path / "enterprise_test.db")
    server_api.MODELS_DIR = tmp_path / "models"
    server_api.MODELS_DIR.mkdir(parents=True, exist_ok=True)
    with server_api.app.test_client() as client:
        with server_api.app.app_context():
            server_api.init_db()
            db = server_api.get_db()
            raw_admin_token = "ent_admin_" + secrets.token_hex(12)
            admin_hash = hashlib.sha256(raw_admin_token.encode()).hexdigest()
            db.execute(
                "UPDATE api_keys SET key_hash = ?, role = 'admin', approval_status = 'approved' WHERE id = 'admin'",
                (admin_hash,),
            )
            db.commit()
            client.admin_token = raw_admin_token
        yield client


def test_ed25519_sign_and_tamper_detection():
    payload = b"INT8_TENSORRT_ENGINE_BLOB_V3"
    sha = hashlib.sha256(payload).hexdigest()
    sig_b64, pub_b64 = sign_artifact("defect-detector", "v3.0", "jetson_orin", sha, len(payload))
    assert verify_artifact_signature(pub_b64, "defect-detector", "v3.0", "jetson_orin", sha, len(payload), sig_b64)
    # Tampering tag or sha must invalidate verification
    assert not verify_artifact_signature(pub_b64, "defect-detector", "v3.1", "jetson_orin", sha, len(payload), sig_b64)
    bad_sha = hashlib.sha256(b"tampered").hexdigest()
    assert not verify_artifact_signature(pub_b64, "defect-detector", "v3.0", "jetson_orin", bad_sha, len(payload), sig_b64)


def test_bsdiff4_patch_generation_and_header():
    old_data = b"GGUF_BASE_" + b"\x01\x02\x03\x04" * 200
    new_data = b"GGUF_BASE_" + b"\x01\x02\xaa\x04" * 200 + b"_LORA"
    patch = generate_bsdiff4_patch(old_data, new_data)
    assert patch[:8] == BSDIFF_MAGIC
    assert len(patch) < len(new_data)


def test_signed_model_push_delta_and_download_headers(flask_client):
    headers = {"Authorization": f"Bearer {flask_client.admin_token}"}
    base_bytes = b"ONNX_WEIGHTS_" + b"\x11\x22\x33\x44" * 120
    r1 = flask_client.post(
        "/v1/models",
        headers=headers,
        data={
            "name": "test-delta-vision",
            "tag": "v1.0",
            "format": "onnx",
            "variant": "jetson_orin",
            "model": (io.BytesIO(base_bytes), "vision_v1.onnx"),
        },
        content_type="multipart/form-data",
    )
    assert r1.status_code == 201, r1.get_json()
    m1 = r1.get_json()["data"]
    assert m1["metadata"]["signature_ed25519"]
    assert m1["metadata"]["public_key_ed25519"]

    v2_bytes = b"ONNX_WEIGHTS_" + b"\x11\x22\x55\x44" * 120 + b"_HEAD"
    r2 = flask_client.post(
        "/v1/models",
        headers=headers,
        data={
            "name": "test-delta-vision",
            "tag": "v2.0",
            "format": "onnx",
            "variant": "jetson_orin",
            "model": (io.BytesIO(v2_bytes), "vision_v2.onnx"),
        },
        content_type="multipart/form-data",
    )
    assert r2.status_code == 201, r2.get_json()
    m2 = r2.get_json()["data"]
    assert m2["metadata"].get("patch_from_tag") == "v1.0"

    dl = flask_client.get(
        "/v1/models/test-delta-vision/v2.0/download?variant=jetson_orin&from_tag=v1.0",
        headers=headers,
    )
    assert dl.status_code == 200
    assert dl.headers.get("X-MLOps-Is-Delta") == "true"
    assert dl.headers.get("X-MLOps-Signature-Ed25519") == m2["metadata"]["signature_ed25519"]
    assert dl.data[:8] == BSDIFF_MAGIC

    pub_res = flask_client.get("/v1/keys/public")
    assert pub_res.status_code == 200
    _, expected_pub = load_or_create_signing_key()
    assert pub_res.get_json()["public_key_ed25519"] == expected_pub


def test_compiler_accepts_gguf_and_vision_targets(flask_client):
    r = flask_client.post(
        "/v1/compiler/compile",
        json={"model_name": "qwen-ops", "precision": "fp16", "filename": "qwen2.5-3b.gguf", "file_size": 1_900_000_000},
    )
    assert r.status_code == 200
    targets = r.get_json()["data"]["targets"]
    names = " ".join(t["target"] + " " + t["silicon"] for t in targets)
    assert "TensorRT" in names
    assert "Hailo" in names
    assert "RKNN" in names
    assert "OpenVINO" in names
    assert "CoreML" in names
    assert "llama.cpp" in names
    assert "MLC" in names
    assert "TensorRT-LLM" in names


def test_copilot_postmortem_active_learning_and_readonly_guard(flask_client):
    headers = {"Authorization": f"Bearer {flask_client.admin_token}"}

    # 1. Queue deduplicated hard example using unique perceptual hash per run
    ph = uuid.uuid4().hex[:16]
    he1 = flask_client.post(
        "/v1/active-learning/samples",
        headers=headers,
        json={
            "device_id": "jetson-line-04",
            "model_name": "pcb-inspect",
            "model_tag": "v2.0",
            "phash": ph,
            "kl_score": 0.81,
            "confidence": 0.29,
            "metadata": {"camera": "line4-top"},
        },
    )
    assert he1.status_code == 201
    he_dup = flask_client.post(
        "/v1/active-learning/samples",
        headers=headers,
        json={"device_id": "jetson-line-04", "phash": ph, "kl_score": 0.81, "confidence": 0.29},
    )
    assert he_dup.status_code == 200 and he_dup.get_json()["deduplicated"] is True

    # 2. Record edge rollback incident -> generates plain-English postmortem
    inc = flask_client.post(
        "/v1/copilot/incidents",
        headers=headers,
        json={
            "device_id": "jetson-line-04",
            "model_name": "pcb-inspect",
            "from_tag": "v2.0",
            "to_tag": "v1.0",
            "trigger_reason": "kl_divergence_breach",
            "rollback_ms": 14.5,
            "kl_score": 0.81,
            "temp_peak_c": 79.0,
            "mem_used_pct": 89.5,
        },
    )
    assert inc.status_code == 201
    pm = inc.get_json()["incident"]["postmortem_md"]
    assert "14.5 ms" in pm and "jetson-line-04" in pm

    # 4. Query Ops Copilot via natural-language RK3588 firmware/drift filter & incident summary
    qres = flask_client.post(
        "/v1/copilot/query",
        headers=headers,
        json={"question": "Summarize recent rollback incidents and hard examples"},
    )
    assert qres.status_code == 200
    body = qres.get_json()
    assert "jetson-line-04" in body["answer"]

    qres2 = flask_client.post(
        "/v1/copilot/query",
        headers=headers,
        json={"question": "Show all RK3588 boards running firmware <2.1 with >5% drift"},
    )
    assert qres2.status_code == 200
    assert "tools_invoked" in qres2.get_json()

    # 5. Export dataset manifest for S3 & Hugging Face
    exp = flask_client.get("/v1/active-learning/export?target=huggingface", headers=headers)
    assert exp.status_code == 200
    exp_json = exp.get_json()
    assert exp_json["total_samples"] >= 1
    assert "huggingface-datasets" in exp_json["compatible_targets"]
    assert exp_json["s3_export_uri"].startswith("s3://")
    assert exp_json["huggingface_repo"]

    # 5. Read-only SQL guard rejects mutations
    with server_api.app.app_context():
        db = server_api.get_db()
        with pytest.raises(ValueError):
            execute_readonly_sql(db, "DELETE FROM devices")


def test_rbac_admin_clearance_isolation(flask_client):
    r_demo = flask_client.post("/auth/login", json={"email": "demo@mlopsde.me", "password": "demo"})
    assert r_demo.status_code == 200
    assert r_demo.get_json()["user"]["role"] == "developer"
    assert r_demo.get_json()["user"]["is_admin"] is False

    r_demo_admin = flask_client.get("/v1/admin/overview", headers={"Authorization": "Bearer demo"})
    assert r_demo_admin.status_code == 403

    r_weak_admin = flask_client.get("/v1/admin/overview", headers={"Authorization": "Bearer admin"})
    assert r_weak_admin.status_code == 401

    r_admin = flask_client.get("/v1/admin/overview", headers={"Authorization": f"Bearer {flask_client.admin_token}"})
    assert r_admin.status_code == 200


def test_public_preview_and_sandbox_copilot(flask_client):
    r_prev = flask_client.get("/v1/public/preview")
    assert r_prev.status_code == 200
    payload = r_prev.get_json()
    assert payload["health"]["status"] == "ok"
    assert payload["signing_key"]["algorithm"] == "Ed25519"
    assert len(payload["devices"]) >= 4
    assert len(payload["incidents"]) >= 2

    r_cop = flask_client.post(
        "/v1/public/copilot",
        json={"question": "Show RK3588 boards running firmware <2.1 with >5% drift"},
    )
    assert r_cop.status_code == 200
    cjson = r_cop.get_json()
    assert cjson["scope"] == "key_demo_readonly_sandbox"
    assert "rk3588-line-04" in cjson["answer"]

    r_wd = flask_client.post(
        "/v1/public/watchdog-step",
        json={"ram_pct": 84.0, "temp_c": 79.5, "kl_score": 0.12},
    )
    assert r_wd.status_code == 200
    wjson = r_wd.get_json()
    assert wjson["zone"] == "degraded_throttle"
    assert wjson["recommended_batch_size"] == 1
    assert wjson["degrade_action"] == "reduce_batch_size"
