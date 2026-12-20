"""Domain 12: DevOps, Automated Testing & Live SRE Operations tests (items 125-136)."""

import json
import os
import sys
import tempfile
import uuid
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = REPO_ROOT / "sdk" / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

os.environ.setdefault("TESTING", "true")
_TMP_DB = Path(tempfile.gettempdir()) / f"mlops_domain12_{uuid.uuid4().hex[:8]}.db"
os.environ["MLOPS_DB"] = str(_TMP_DB)

import api as api_mod  # noqa: E402


@pytest.fixture
def client():
    api_mod.app.config["TESTING"] = True
    with api_mod.app.test_client() as c:
        yield c


def test_pinned_lockfiles_and_ops_artifacts_exist():
    for rel in (
        "edge-agent/go.sum",
        "frontend/package-lock.json",
        "package-lock.json",
        "frontend/requirements.lock",
        "loadtest/mlops-k6.js",
        "ops/prometheus-alerts.yml",
        "ops/uptime-monitors.md",
        "docs/runbooks/README.md",
        "docs/runbooks/postmortem-template.md",
        ".github/workflows/playwright-smoke.yml",
    ):
        p = REPO_ROOT / rel
        assert p.exists() and p.stat().st_size > 100, f"Missing artifact: {rel}"

    alerts = (REPO_ROOT / "ops" / "prometheus-alerts.yml").read_text(encoding="utf-8")
    for name in ("MlopsApiP99LatencyHigh", "MlopsApi5xxErrorRateHigh", "MlopsPgBouncerSaturationHigh", "MlopsCompileQueueBacklog"):
        assert name in alerts

    rb = (REPO_ROOT / "docs" / "runbooks" / "README.md").read_text(encoding="utf-8")
    for heading in ("DB Pool Exhaustion", "Compiler Queue Backlog", "Bad OTA Rollout", "Signing Key Rotation"):
        assert heading in rb


def test_readyz_healthz_and_draining_gate(client, monkeypatch):
    for path in ("/v1/health", "/api/healthz", "/readyz"):
        r = client.get(path)
        assert r.status_code == 200
        body = r.get_json()
        assert body["status"] == "ok" and body["ready"] is True

    # Simulate graceful SIGTERM drain -> /readyz returns 503 so load balancers stop routing
    monkeypatch.setattr(api_mod, "_draining", True)
    r_drain = client.get("/readyz")
    assert r_drain.status_code == 503
    assert r_drain.get_json()["ready"] is False


def test_honest_90_day_uptime_history_and_prometheus_metrics(client):
    with api_mod.app.app_context():
        api_mod._record_uptime_sample("ok", 12.5, source="unit_test", force=True)

    r_hist = client.get("/v1/status/history")
    assert r_hist.status_code == 200
    data = r_hist.get_json()
    assert data["window_days"] == 90
    assert len(data["days"]) == 90
    assert data["recorded_days"] >= 1
    assert any(d["state"] == "no_data" for d in data["days"])
    assert any(d["state"] == "up" for d in data["days"])

    # Authenticate & verify Prometheus exposition includes SLO counters + quantiles
    email = f"sre_{uuid.uuid4().hex[:8]}@acme.io"
    r_reg = client.post("/v1/auth/register", json={"name": "SRE", "email": email, "password": "StrongPassword123!"})
    assert r_reg.status_code == 200
    r_m = client.get("/v1/metrics")
    assert r_m.status_code == 200
    text = r_m.get_data(as_text=True)
    for metric in (
        "mlops_http_requests_total",
        "mlops_http_errors_5xx_total",
        'mlops_http_request_duration_ms{quantile="0.99"}',
        'mlops_job_queue_depth{status="pending"}',
        'mlops_job_queue_depth{status="dead"}',
    ):
        assert metric in text


def test_structured_json_logging_emits_request_id(client, monkeypatch, capsys):
    monkeypatch.setenv("MLOPS_LOG_IN_TESTS", "1")
    r = client.get("/v1/billing/plans", headers={"X-Request-Id": "req_sre_trace_01"})
    assert r.status_code == 200
    out = capsys.readouterr().out
    lines = [ln for ln in out.splitlines() if "req_sre_trace_01" in ln]
    assert lines, f"Expected JSON log with request_id in stdout, got: {out[:400]}"
    parsed = json.loads(lines[-1])
    assert parsed["request_id"] == "req_sre_trace_01"
    assert parsed["path"] == "/v1/billing/plans"
    assert parsed["status"] == 200
    assert isinstance(parsed["latency_ms"], (int, float))
