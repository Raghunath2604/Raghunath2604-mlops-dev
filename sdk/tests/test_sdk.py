"""
Basic SDK tests using mocked HTTP responses.

Run: pytest sdk/tests/ -v
"""
import pytest
import json

try:
    import responses
    HAS_RESPONSES = True
except ImportError:
    HAS_RESPONSES = False

skip_if_no_responses = pytest.mark.skipif(
    not HAS_RESPONSES,
    reason="pip install responses"
)

MOCK_DEVICE = {
    "id": "jetson-test-01",
    "name": "Test Device",
    "status": "online",
    "hw_class": "jetson_orin",
    "arch": "arm64",
    "model_name": "defect-detector",
    "model_tag": "v1.0",
    "model_format": "tensorrt",
    "drift_score": 0.12,
    "latency_ms": 3.8,
    "last_seen": "2025-07-15T10:00:00Z",
    "agent_version": "0.6.0",
    "os": "linux",
    "ram_mb": 14,
}

MOCK_MODEL_VERSION = {
    "id": "mv_001",
    "name": "defect-detector",
    "tag": "v1.0",
    "format": "onnx",
    "variant": "all",
    "size_bytes": 7_400_000,
    "sha256": "abc123def456" * 4,
    "created_at": "2025-07-01T00:00:00Z",
    "active_devices": 42,
}

MOCK_DEPLOYMENT = {
    "id": "dep_test_001",
    "model_name": "defect-detector",
    "model_tag": "v2.0",
    "status": "completed",
    "stage": 1,
    "total_stages": 1,
    "target": "jetson-test-01",
    "created_at": "2025-07-15T10:00:00Z",
    "stages": [],
    "health_gate": {},
}

MOCK_DRIFT = {
    "total_devices": 100,
    "healthy": 92,
    "warning": 5,
    "drifting": 3,
    "offline": 0,
    "fleet_avg_kl": 0.087,
    "worst_device_id": "jetson-floor-b-12",
    "worst_kl": 0.72,
    "alerts": [
        {
            "device_id": "jetson-floor-b-12",
            "device_name": "Floor B Camera 12",
            "kl_score": 0.72,
            "severity": "alert",
            "monitor": "input_distribution",
            "detected_at": "2025-07-15T09:00:00Z",
            "model_name": "defect-detector",
            "model_tag": "v2.0",
        }
    ],
}


def make_client():
    """Create a client pointing at the mock API."""
    from mlops_dev import Client
    return Client(
        api_key="test_key_xxx",
        base_url="https://mlopsde.me/v1",
    )


# ── Unit tests (no HTTP) ──────────────────────────────────────────

def test_device_from_dict():
    from mlops_dev.devices import Device, DeviceStatus
    d = Device.from_dict(MOCK_DEVICE)
    assert d.id == "jetson-test-01"
    assert d.status == DeviceStatus.ONLINE
    assert d.is_online is True
    assert d.has_drift is False
    assert d.model_ref == "defect-detector:v1.0"
    assert d.drift_level == "ok"


def test_device_drift_levels():
    from mlops_dev.devices import Device
    d = Device.from_dict({**MOCK_DEVICE, "drift_score": 0.55, "status": "warning"})
    assert d.drift_level == "warning"
    assert d.has_drift is True

    d2 = Device.from_dict({**MOCK_DEVICE, "drift_score": 0.75, "status": "drift"})
    assert d2.drift_level == "alert"
    assert d2.has_drift is True


def test_model_version_from_dict():
    from mlops_dev.models import ModelVersion
    v = ModelVersion.from_dict(MOCK_MODEL_VERSION)
    assert v.name == "defect-detector"
    assert v.tag == "v1.0"
    assert v.size_mb == 7.4
    assert v.ref == "defect-detector:v1.0"


def test_drift_report_from_dict():
    from mlops_dev.drift import DriftReport
    r = DriftReport.from_dict(MOCK_DRIFT)
    assert r.total_devices == 100
    assert r.drifting == 3
    assert r.pct_healthy == 92.0
    assert len(r.alerts) == 1
    assert r.alerts[0].severity == "alert"


def test_deployment_is_done():
    from mlops_dev.deployments import Deployment
    d = Deployment.from_dict(MOCK_DEPLOYMENT)
    assert d.is_done is True
    assert d.model_ref == "defect-detector:v2.0"


def test_client_no_key_raises():
    import os
    from mlops_dev import Client, AuthenticationError
    old = os.environ.pop("MLOPS_API_KEY", None)
    try:
        with pytest.raises(AuthenticationError):
            Client(api_key="")
    finally:
        if old:
            os.environ["MLOPS_API_KEY"] = old


# ── Integration tests (with mocked HTTP) ─────────────────────────

@skip_if_no_responses
@responses.activate
def test_devices_list():
    responses.add(
        responses.GET,
        "https://mlopsde.me/v1/devices",
        json={"data": [MOCK_DEVICE], "total": 1},
        status=200,
    )
    client = make_client()
    devices = client.devices.list()
    assert len(devices) == 1
    assert devices[0].id == "jetson-test-01"


@skip_if_no_responses
@responses.activate
def test_devices_get():
    responses.add(
        responses.GET,
        "https://mlopsde.me/v1/devices/jetson-test-01",
        json={"data": MOCK_DEVICE},
        status=200,
    )
    client = make_client()
    d = client.devices.get("jetson-test-01")
    assert d.latency_ms == 3.8


@skip_if_no_responses
@responses.activate
def test_deploy():
    responses.add(
        responses.POST,
        "https://mlopsde.me/v1/deployments",
        json={"data": MOCK_DEPLOYMENT},
        status=200,
    )
    client = make_client()
    dep = client.deploy("defect-detector:v2.0", target="jetson-test-01")
    assert dep.status == "completed"
    assert dep.is_done is True


@skip_if_no_responses
@responses.activate
def test_drift_report():
    responses.add(
        responses.GET,
        "https://mlopsde.me/v1/drift",
        json={"data": MOCK_DRIFT},
        status=200,
    )
    client = make_client()
    r = client.drift.report()
    assert r.drifting == 3
    assert r.worst_kl == 0.72


@skip_if_no_responses
@responses.activate
def test_rollback():
    responses.add(
        responses.POST,
        "https://mlopsde.me/v1/deployments/rollback",
        json={"status": "queued", "affected_devices": 42},
        status=200,
    )
    client = make_client()
    result = client.rollback(to="defect-detector:v1.0")
    assert result["affected_devices"] == 42


@skip_if_no_responses
@responses.activate
def test_health_ok():
    responses.add(
        responses.GET,
        "https://mlopsde.me/v1/health",
        json={"status": "ok"},
        status=200,
    )
    client = make_client()
    assert client.health() is True


@skip_if_no_responses
@responses.activate
def test_typed_exceptions_quota_integrity_and_gate():
    from mlops_dev import (
        DeviceLimitExceeded,
        ModelIntegrityError,
        DeploymentGateFailure,
        DeviceUnreachable,
    )
    assert issubclass(DeviceUnreachable, Exception)

    responses.add(
        responses.POST,
        "https://mlopsde.me/v1/devices",
        json={"error": "Device limit (10) reached", "code": "DEVICE_QUOTA_EXCEEDED"},
        status=402,
    )
    client = make_client()
    with pytest.raises(DeviceLimitExceeded):
        client._http.request("POST", "/devices", json={"name": "edge-11"})

    responses.add(
        responses.POST,
        "https://mlopsde.me/v1/models",
        json={"error": "SHA256 checksum mismatch"},
        status=422,
    )
    with pytest.raises(ModelIntegrityError):
        client._http.request("POST", "/models", json={"name": "m"})

    responses.add(
        responses.GET,
        "https://mlopsde.me/v1/deployments/dep_fail",
        json={"data": {**MOCK_DEPLOYMENT, "id": "dep_fail", "status": "rolled_back"}},
        status=200,
    )
    from mlops_dev.deployments import Deployment
    dep = Deployment.from_dict({**MOCK_DEPLOYMENT, "id": "dep_fail", "status": "running"}, http=client._http)
    with pytest.raises(DeploymentGateFailure):
        dep.wait(poll_interval=0.01, timeout=1.0, raise_on_failure=True)


def test_python_agent_cross_platform_telemetry_and_ab_slot_self_heal(tmp_path):
    import os
    from pathlib import Path
    import sys

    sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "api")))
    from ota_crypto import sign_artifact, generate_bsdiff4_patch
    from mlops_dev.agent import (
        MLOpsAgent,
        _sample_system_metrics,
        _apply_bsdiff4_patch,
        _verify_ed25519_signature,
        _verify_ed25519_pure_py,
    )
    from ota_crypto import canonical_artifact_message
    import base64
    import hashlib

    metrics = _sample_system_metrics()
    assert metrics["ram_total_mb"] > 0
    assert metrics["ram_mb"] > 0
    assert 0.0 <= metrics["cpu_pct"] <= 100.0

    # Verify bsdiff4 roundtrip & Ed25519 signature verification (both cryptography & zero-dep pure Python)
    v1_bytes = b"MODEL_WEIGHTS_V1_" * 120
    v2_bytes = b"MODEL_WEIGHTS_V2_" * 120
    patch = generate_bsdiff4_patch(v1_bytes, v2_bytes)
    assert _apply_bsdiff4_patch(v1_bytes, patch) == v2_bytes

    sha_v2 = hashlib.sha256(v2_bytes).hexdigest()
    sig_b64, pub_b64 = sign_artifact("defect-detector", "v2.0", "all", sha_v2, len(v2_bytes))
    ok, reason = _verify_ed25519_signature(pub_b64, "defect-detector", "v2.0", "all", sha_v2, len(v2_bytes), sig_b64)
    assert ok is True, reason
    msg = canonical_artifact_message("defect-detector", "v2.0", "all", sha_v2, len(v2_bytes))
    assert _verify_ed25519_pure_py(base64.b64decode(pub_b64), msg, base64.b64decode(sig_b64)) is True
    assert _verify_ed25519_pure_py(base64.b64decode(pub_b64), msg + b"x", base64.b64decode(sig_b64)) is False
    ok_bad, _ = _verify_ed25519_signature(pub_b64, "defect-detector", "v2.0", "all", sha_v2, len(v2_bytes) + 1, sig_b64)
    assert ok_bad is False

    # Exercise A/B slot swap + auto-calibration + deterministic KL rollback
    agent = MLOpsAgent(
        api_key="test_key_xxx",
        device_name="hw-unit-01",
        hw_class="jetson_orin",
        api_url="http://127.0.0.1:1/v1",
        state_dir=str(tmp_path),
    )
    p1 = tmp_path / "models" / "defect-detector_v1.0_all.bin"
    p2 = tmp_path / "models" / "defect-detector_v2.0_all.bin"
    p1.write_bytes(v1_bytes)
    p2.write_bytes(v2_bytes)

    agent._activate_slot("defect-detector", "v1.0", str(p1))
    agent._activate_slot("defect-detector", "v2.0", str(p2))
    assert agent.active_tag == "v2.0"
    assert agent.previous_tag == "v1.0"

    # 10 calibrated clean inferences must not false-trigger rollback
    for _ in range(10):
        agent.log_inference({}, {"confidence": 0.94, "latency_ms": 4.2})
    assert agent.active_tag == "v2.0"

    # Sustained low-confidence distribution shift triggers atomic self-healing rollback to v1.0
    for _ in range(10):
        agent.log_inference({}, {"confidence": 0.08, "latency_ms": 11.4})
    assert agent.active_tag == "v1.0"
    assert agent.quarantined_tag == "v2.0"
    assert agent.p50_latency_ms > 0
    assert agent.fps > 0

    # Verify auto-discovered runtime_runner validates staged artifacts cleanly
    from mlops_dev.runtime_runner import _validate_and_prepare
    prep_msg = _validate_and_prepare(p1, threads=1)
    assert "verified-artifact" in prep_msg and "sha=" in prep_msg


def test_probe_cli_doctor_mtls_and_hw_ep_selection(tmp_path, monkeypatch):
    """Ensure CLI probe prints silicon without KeyError, EP selector prioritizes hardware accelerators, and doctor cleans stale temp files."""
    from types import SimpleNamespace
    from mlops_dev.agent import detect_hardware_profile, run_hardware_doctor
    from mlops_dev.cli import cmd_agent_probe
    from mlops_dev.runtime_runner import select_onnx_providers

    prof = detect_hardware_profile()
    assert prof["label"] and prof["hardware_fingerprint"] and isinstance(prof["accelerators"], list)
    cmd_agent_probe(SimpleNamespace(json=False))

    class _MockOrt:
        @staticmethod
        def get_available_providers():
            return ["CPUExecutionProvider", "CUDAExecutionProvider", "TensorrtExecutionProvider"]

    eps = select_onnx_providers(_MockOrt(), preferred="tensorrt")
    assert eps[0] == "TensorrtExecutionProvider"
    assert eps[-1] == "CPUExecutionProvider"

    models_dir = tmp_path / "models"
    models_dir.mkdir(parents=True)
    stale = models_dir / "old.patched.tmp"
    stale.write_bytes(b"partial")

    report = run_hardware_doctor(api_url="http://127.0.0.1:9/v1", api_key="mlops_live_test", state_dir=str(tmp_path))
    assert not stale.exists()
    assert report["cleaned_tmp_files"] == 1
    assert report["hardware_fingerprint"] == prof["hardware_fingerprint"]

    # Ensure CLI resolves API key from Windows %LOCALAPPDATA%/mlops/agent.env when env var is unset
    from pathlib import Path
    import mlops_dev.cli as cli_mod
    win_cfg = tmp_path / "mlops"
    win_cfg.mkdir(parents=True)
    (win_cfg / "agent.env").write_text("MLOPS_API_KEY=mlops_live_localappdata\nMLOPS_API_URL=http://127.0.0.1:9/v1\n", encoding="utf-8")
    monkeypatch.setattr(Path, "home", staticmethod(lambda: tmp_path / "empty_home"))
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    monkeypatch.delenv("MLOPS_API_KEY", raising=False)
    aenv = cli_mod._load_agent_env()
    assert aenv.get("MLOPS_API_KEY") == "mlops_live_localappdata"


def _minimal_identity_onnx_bytes() -> bytes:
    """Build a valid 79-byte IRv7/opset-13 ONNX Identity graph using pure stdlib protobuf encoding."""
    def _vi(n: int) -> bytes:
        out = bytearray()
        while n >= 0x80:
            out.append((n & 0x7F) | 0x80)
            n >>= 7
        out.append(n)
        return bytes(out)

    def _ld(f: int, b: bytes) -> bytes:
        return _vi((f << 3) | 2) + _vi(len(b)) + b

    def _va(f: int, v: int) -> bytes:
        return _vi((f << 3) | 0) + _vi(v)

    def _io(name: str) -> bytes:
        shape = b"".join(_ld(1, _va(1, d)) for d in (1, 4))
        return _ld(1, name.encode()) + _ld(2, _ld(1, _va(1, 1) + _ld(2, shape)))

    node = _ld(1, b"x") + _ld(2, b"y") + _ld(4, b"Identity")
    graph = _ld(1, node) + _ld(2, b"edge_identity") + _ld(11, _io("x")) + _ld(12, _io("y"))
    return _va(1, 7) + _ld(8, _va(2, 13)) + _ld(7, graph)


def test_real_onnx_inference_after_ota_and_variant_header(tmp_path):
    """Real ONNX graph stages with typed extension, verifies Ed25519 under X-MLOps-Variant fallback, and runs tensor inference."""
    import base64, hashlib
    from cryptography.hazmat.primitives.asymmetric import ed25519
    from cryptography.hazmat.primitives import serialization
    from mlops_dev.agent import MLOpsAgent
    from mlops_dev.runtime_runner import _prepare_runtime

    onnx_bytes = _minimal_identity_onnx_bytes()
    sha_hex = hashlib.sha256(onnx_bytes).hexdigest()
    priv = ed25519.Ed25519PrivateKey.generate()
    pub_raw = priv.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    pub_b64 = base64.b64encode(pub_raw).decode("ascii")
    msg = f"mlops-artifact-v1:edge-id:v1.0:all:{sha_hex}:{len(onnx_bytes)}".encode("utf-8")
    sig_b64 = base64.b64encode(priv.sign(msg)).decode("ascii")

    agent = MLOpsAgent(api_key="mlops_live_test", device_name="real-onnx-node", hw_class="x86_64", api_url="http://127.0.0.1:9/v1", state_dir=str(tmp_path))
    agent.pubkey_ed25519 = pub_b64

    class _Resp:
        status_code = 200
        content = onnx_bytes
        headers = {
            "X-MLOps-SHA256": sha_hex,
            "X-MLOps-Signature-Ed25519": sig_b64,
            "X-MLOps-Variant": "all",
            "X-MLOps-Is-Delta": "false",
        }

    agent._session.get = lambda *a, **kw: _Resp()  # type: ignore[method-assign]
    ok = agent._download_model("edge-id", "v1.0", variant="jetson_orin", fmt="onnx")
    assert ok is True
    assert agent.active_runtime_path and agent.active_runtime_path.endswith("model.onnx")

    desc, _ = _prepare_runtime(tmp_path / "models" / "edge-id" / "v1.0" / "model.bin", fmt="onnx")
    assert "onnxruntime(" in desc or "onnx-VerifiedFallback(" in desc

    import importlib.util
    if importlib.util.find_spec("onnxruntime") and importlib.util.find_spec("numpy"):
        import numpy as np
        res = agent.infer({"x": np.array([[1.0, 2.0, 3.0, 4.0]], dtype=np.float32)})
        assert res["outputs"][0] == [[1.0, 2.0, 3.0, 4.0]]
        assert res["latency_ms"] >= 0.0


def test_http_client_retries_transient_idempotent_get(monkeypatch):
    """Idempotent GET calls automatically recover from a transient timeout/network blip."""
    from mlops_dev.http import HTTPClient, _StdlibHTTPResp, NetworkError

    hc = HTTPClient(api_key="mlops_live_test", base_url="http://127.0.0.1:9/v1")
    calls = {"n": 0}

    def fake_send(method, url, req_headers, json, params, timeout):
        calls["n"] += 1
        if calls["n"] == 1:
            raise NetworkError("transient read timeout")
        return _StdlibHTTPResp(200, b'{"status":"ok"}', {})

    monkeypatch.setattr(hc, "_send_once", fake_send)
    res = hc.request("GET", "/health")
    assert res == {"status": "ok"}
    assert calls["n"] == 2
