"""
mlops — command-line interface for mlopsde.me

Installation:
    pip install mlops-dev
    mlops --help

Authentication:
    export MLOPS_API_KEY=mlops_live_xxxx
    # or: mlops login

Commands:
    mlops status                       Fleet health summary
    mlops devices list                 List all devices
    mlops devices get <id>             Get one device
    mlops devices logs <id>            Stream device event log
    mlops devices config <id> [opts]   Update device agent config
    mlops models list                  List registered models
    mlops models push <file> [opts]    Push a model to the registry
    mlops models delete <name> <tag>   Delete a model version
    mlops deploy <model:tag> [opts]    Deploy model to fleet
    mlops rollback [opts]              Roll back fleet or device
    mlops drift report                 Fleet-wide drift summary
    mlops drift alerts                 Active drift alerts
    mlops drift reset <device_id>      Reset drift baseline
    mlops audit [opts]                 Export audit log
    mlops health                       API health check
"""

import os
import sys
import json
import argparse
from pathlib import Path
from typing import Dict, Optional

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')


def _load_saved_credentials():
    try:
        from pathlib import Path
        cred_path = Path.home() / ".mlops" / "credentials.json"
        if cred_path.exists():
            return json.loads(cred_path.read_text(encoding="utf-8"))
    except Exception:
        pass
    return {}


def get_client(api_key: Optional[str] = None, base_url: Optional[str] = None):
    """Build a Client from CLI args, environment variables, agent.env, or ~/.mlops/credentials.json."""
    from mlops_dev import Client
    from mlops_dev.http import DEFAULT_BASE
    creds = _load_saved_credentials()
    aenv = _load_agent_env()
    resolved_key = api_key or os.environ.get("MLOPS_API_KEY") or aenv.get("MLOPS_API_KEY") or creds.get("api_key", "")
    resolved_url = base_url or os.environ.get("MLOPS_API_URL") or aenv.get("MLOPS_API_URL") or creds.get("api_url") or DEFAULT_BASE
    return Client(api_key=resolved_key, base_url=resolved_url)


def fmt_json(obj) -> str:
    return json.dumps(obj, indent=2, default=str)


def ok(msg: str):
    print(f"\033[32m✓\033[0m  {msg}")


def err(msg: str):
    print(f"\033[31m✗\033[0m  {msg}", file=sys.stderr)


def warn(msg: str):
    print(f"\033[33m!\033[0m  {msg}")


def table(headers, rows, widths=None):
    """Print a simple fixed-width table."""
    if widths is None:
        widths = [max(len(str(r[i])) for r in ([headers] + list(rows)))
                  for i in range(len(headers))]
    fmt = "  ".join(f"{{:<{w}}}" for w in widths)
    sep = "  ".join("─" * w for w in widths)
    print("  " + fmt.format(*headers))
    print("  " + sep)
    for row in rows:
        print("  " + fmt.format(*[str(x) for x in row]))


# ── COMMANDS ──────────────────────────────────────────────────────

def cmd_status(args):
    client = get_client(args.api_key, args.url)
    s = client.status()
    print("\n  mlopsde.me Fleet Status")
    print("  " + "─"*40)
    print(f"  Total devices:       {s.get('total_devices', '—')}")
    print(f"  Online:              {s.get('online', '—')}")
    print(f"  Offline:             {s.get('offline', '—')}")
    print(f"  Drifting:            {s.get('drifting', '—')}")
    print(f"  Active deployments:  {s.get('active_deployments', '—')}")
    print(f"  API version:         {s.get('api_version', '—')}")
    print()


def cmd_devices_list(args):
    client = get_client(args.api_key, args.url)
    devices = client.devices.list(
        status=getattr(args, 'status', None),
        hw_class=getattr(args, 'hw_class', None),
        limit=getattr(args, 'limit', 100),
    )
    if not devices:
        warn("No devices found.")
        return
    rows = []
    for d in devices:
        drift_col = f"{d.drift_score:.3f}"
        if d.drift_score >= 0.7:
            drift_col = f"\033[31m{drift_col}\033[0m"
        elif d.drift_score >= 0.4:
            drift_col = f"\033[33m{drift_col}\033[0m"
        status_col = d.status.value
        if d.status.value == "online":
            status_col = f"\033[32m{status_col}\033[0m"
        elif d.status.value in ("drift", "error"):
            status_col = f"\033[31m{status_col}\033[0m"
        rows.append([d.id, status_col, d.hw_class, d.model_ref, drift_col, f"{d.latency_ms:.1f}ms"])
    print()
    table(
        ["ID", "STATUS", "HW CLASS", "MODEL", "DRIFT", "LATENCY"],
        rows,
        [24, 10, 14, 24, 8, 10],
    )
    print(f"\n  {len(devices)} device(s)\n")


def cmd_devices_get(args):
    client = get_client(args.api_key, args.url)
    d = client.devices.get(args.device_id)
    print(f"\n  Device: {d.id}")
    print("  " + "─" * 40)
    print(f"  Name:           {d.name}")
    print(f"  Status:         {d.status.value}")
    print(f"  Hardware:       {d.hw_class}  ({d.arch})")
    print(f"  OS:             {d.os}")
    print(f"  RAM:            {d.ram_mb}MB")
    print(f"  CPU:            {d.cpu_pct:.1f}%")
    print(f"  Temp:           {d.temp_c:.1f}°C")
    print(f"  Active model:   {d.model_ref}  ({d.model_format})")
    print(f"  Drift score:    {d.drift_score:.3f}  ({d.drift_level})")
    print(f"  Latency:        {d.latency_ms:.1f}ms")
    print(f"  Agent version:  {d.agent_version}")
    print(f"  Last seen:      {d.last_seen}")
    print(f"  Uptime:         {d.uptime_s}s")
    if d.metadata:
        print(f"  Metadata:")
        for k, v in d.metadata.items():
            print(f"    {k}: {v}")
    print()


def cmd_devices_logs(args):
    client = get_client(args.api_key, args.url)
    logs = client.devices.logs(
        args.device_id,
        limit=getattr(args, 'limit', 50),
        level=getattr(args, 'level', None),
    )
    if not logs:
        warn(f"No logs found for {args.device_id}")
        return
    print(f"\n  Logs for {args.device_id}\n")
    for entry in logs:
        lvl = (entry.get('level') or entry.get('event_type') or 'info').upper()
        ts = entry.get('ts') or entry.get('created_at') or ''
        col = {"INFO": "\033[36m", "WARN": "\033[33m", "ERROR": "\033[31m", "ROLLBACK": "\033[31m", "DRIFT": "\033[33m"}.get(lvl, "")
        reset = "\033[0m" if col else ""
        print(f"  {ts}  {col}[{lvl}]{reset}  {entry.get('msg','')}")
    print()


def cmd_devices_deregister(args):
    client = get_client(args.api_key, args.url)
    client.devices.deregister(args.device_id)
    ok(f"Deregistered device {args.device_id} from fleet")
    print()


def cmd_devices_config(args):
    client = get_client(args.api_key, args.url)
    opts = {}
    if getattr(args, "drift_warn", None) is not None:
        opts["drift_warn"] = args.drift_warn
    if getattr(args, "drift_alert", None) is not None:
        opts["drift_alert"] = args.drift_alert
    if getattr(args, "sync_interval", None) is not None:
        opts["sync_interval"] = args.sync_interval
    if getattr(args, "heartbeat_interval", None) is not None:
        opts["heartbeat_interval"] = args.heartbeat_interval
    if getattr(args, "buffer_mb", None) is not None:
        opts["telemetry_buffer_mb"] = args.buffer_mb
    if not opts:
        err("Specify at least one option (e.g. --drift-warn, --drift-alert, --sync-interval).")
        sys.exit(1)
    res = client.devices.config(args.device_id, **opts)
    ok(f"Updated agent config on {args.device_id}: {fmt_json(res)}")
    print()


def cmd_models_list(args):
    client = get_client(args.api_key, args.url)
    models = client.models.list()
    if not models:
        warn("No models in registry.")
        return
    rows = []
    for m in models:
        for v in m.versions:
            rows.append([m.name, v.tag, v.format, v.variant, f"{v.size_mb}MB", str(v.active_devices)])
    print()
    table(
        ["NAME", "TAG", "FORMAT", "VARIANT", "SIZE", "ACTIVE DEVICES"],
        rows,
        [20, 10, 10, 14, 8, 14],
    )
    print(f"\n  {sum(len(m.versions) for m in models)} version(s) across {len(models)} model(s)\n")


def cmd_models_push(args):
    client = get_client(args.api_key, args.url)
    print(f"  Pushing {args.file} → {args.name}:{args.tag} ...")

    meta = {}
    if hasattr(args, 'metadata') and args.metadata:
        for kv in args.metadata:
            if "=" in kv:
                k, v = kv.split("=", 1)
                meta[k.strip()] = v.strip()

    v = client.models.push(
        path=args.file,
        name=args.name,
        tag=args.tag,
        format=getattr(args, 'format', None),
        variant=getattr(args, 'variant', None),
        metadata=meta if meta else None,
    )
    ok(f"Pushed  {v.name}:{v.tag}  {v.format}  {v.size_mb}MB")
    print(f"     SHA-256:  {v.sha256[:16]}...")
    print(f"     ID:       {v.id}")
    print()


def cmd_models_delete(args):
    client = get_client(args.api_key, args.url)
    if not getattr(args, 'yes', False):
        confirm = input(f"  Delete {args.name}:{args.tag}? [y/N] ").strip().lower()
        if confirm != "y":
            print("  Cancelled.")
            return
    client.models.delete(args.name, args.tag)
    ok(f"Deleted {args.name}:{args.tag}")
    print()


def cmd_deploy(args):
    import time
    client = get_client(args.api_key, args.url)

    if getattr(args, 'preflight', False):
        pf = client.preflight(model=args.model, target=args.target)
        if getattr(args, 'json', False):
            print(json.dumps(pf, indent=2))
            if not pf.get("safe_to_deploy", False):
                sys.exit(2)
            return
        print(f"\n  Preflight {pf.get('model')} → {pf.get('target')}  "
              f"({pf.get('compatible_count')}/{pf.get('total_devices')} compatible, "
              f"{pf.get('blocked_count')} ABI-blocked, {pf.get('delta_ready_count')} delta-ready)")
        for d in pf.get("devices", []):
            badge = "PASS   " if d.get("compatible") else "BLOCKED"
            delta = " [delta]" if d.get("delta_available") else ""
            extra = f" — {'; '.join(d.get('reasons', []))}" if d.get("reasons") else ""
            print(f"    [{badge}] {d.get('device_id')} ({d.get('hw_class')}, {d.get('status')}){delta}{extra}")
        if not pf.get("safe_to_deploy", False):
            err("Preflight failed: incompatible or missing target devices. Rollout aborted.")
            sys.exit(2)
        ok("Preflight passed — safe to deploy.")
        return

    stages = None
    if hasattr(args, 'stages') and args.stages:
        stages = []
        for s in args.stages:
            parts = dict(p.split("=") for p in s.split(","))
            if "count" in parts: parts["count"] = int(parts["count"])
            if "pct"   in parts: parts["pct"]   = int(parts["pct"])
            stages.append(parts)

    health_gate = None
    if hasattr(args, 'health_gate') and args.health_gate:
        health_gate = {}
        for hg in args.health_gate:
            k, v = hg.split("=")
            health_gate[k.strip()] = float(v.strip())

    print(f"\n  Deploying {args.model} → {args.target} ...")
    dep = client.deploy(
        model=args.model,
        target=args.target,
        stages=stages,
        health_gate=health_gate,
        stage_interval=getattr(args, 'stage_interval', None),
    )
    print(f"  Deployment {dep.id}  (stage 1/{dep.total_stages})")

    if getattr(args, 'wait', False) or not getattr(args, 'no_wait', False):
        def on_stage(stage, status, d):
            icon = "✓" if status == "passed" else "→" if status == "running" else "✗"
            print(f"  {icon}  Stage {stage}/{d.total_stages}: {status}")

        try:
            dep.wait(
                poll_interval=float(getattr(args, 'poll', 5)),
                timeout=float(getattr(args, 'timeout', 600)),
                on_stage=on_stage,
            )
        except TimeoutError as e:
            err(str(e))
            sys.exit(1)

        if dep.status == "completed":
            ok(f"Deployment completed  ({dep.model_ref}  →  {dep.target})")
        elif dep.status == "failed":
            err(f"Deployment failed at stage {dep.stage}/{dep.total_stages}")
            print("     Run: mlops rollback to revert affected devices")
            sys.exit(1)
        elif dep.status == "rolled_back":
            warn(f"Deployment rolled back automatically (health gate)")
    else:
        print(f"  Running in background. Check: mlops deployments get {dep.id}")
    print()


def cmd_rollback(args):
    client = get_client(args.api_key, args.url)
    device_id = getattr(args, 'device', None)
    to_version = getattr(args, 'to', None)

    if device_id:
        print(f"\n  Rolling back {device_id}{' → ' + to_version if to_version else ''} ...")
    else:
        print(f"\n  Rolling back entire fleet{' → ' + to_version if to_version else ''} ...")

    result = client.rollback(device_id=device_id, to=to_version)
    ok(f"Rollback queued — {result.get('affected_devices', '?')} device(s)")
    print()


def cmd_drift_report(args):
    client = get_client(args.api_key, args.url)
    r = client.drift.report()
    print(f"\n  Drift Report")
    print("  " + "─" * 40)
    print(f"  Total devices:  {r.total_devices}")
    print(f"  Healthy:        {r.healthy}  ({r.pct_healthy}%)")
    print(f"  Warning:        {r.warning}")
    print(f"  Drifting:       {r.drifting}")
    print(f"  Offline:        {r.offline}")
    print(f"  Fleet avg KL:   {r.fleet_avg_kl:.3f}")
    print(f"  Worst device:   {r.worst_device_id}  KL={r.worst_kl:.3f}")
    if r.alerts:
        print(f"\n  Active alerts ({len(r.alerts)}):")
        for a in r.alerts:
            sev_col = "\033[31m" if a.severity == "alert" else "\033[33m"
            print(f"    {sev_col}[{a.severity.upper()}]\033[0m  {a.device_id}  "
                  f"KL={a.kl_score:.3f}  {a.monitor}")
    print()


def cmd_drift_alerts(args):
    client = get_client(args.api_key, args.url)
    resolved = getattr(args, 'resolved', False)
    alerts = client.drift.alerts(resolved=resolved)
    if not alerts:
        ok("No active drift alerts." if not resolved else "No resolved alerts.")
        print()
        return
    print(f"\n  {'Resolved' if resolved else 'Active'} Drift Alerts  ({len(alerts)})\n")
    for a in alerts:
        sev_col = "\033[31m" if a.severity == "alert" else "\033[33m"
        print(f"  {sev_col}[{a.severity.upper()}]\033[0m  {a.device_id}")
        print(f"     KL score:  {a.kl_score:.3f}")
        print(f"     Monitor:   {a.monitor}")
        print(f"     Model:     {a.model_ref}")
        print(f"     Since:     {a.detected_at}")
        if a.resolved_at:
            print(f"     Resolved:  {a.resolved_at}")
        print()


def cmd_drift_reset(args):
    client = get_client(args.api_key, args.url)
    if hasattr(args, 'fleet') and args.fleet:
        result = client.drift.reset_baseline_fleet(
            hw_class=getattr(args, 'hw_class', None),
            model=getattr(args, 'model', None),
        )
        ok(f"Baseline reset on {result.get('count','?')} devices")
    else:
        client.drift.reset_baseline(args.device_id)
        ok(f"Baseline reset on {args.device_id}")
        print("     Recalibrating over next 200 inferences")
    print()


def cmd_health(args):
    c = get_client(args.api_key, args.url)
    if c.health():
        ok("API is online and reachable")
    else:
        err("API is offline or unreachable")
        sys.exit(1)
    print()


def cmd_audit(args):
    c = get_client(args.api_key, args.url)
    fmt = getattr(args, "format", "json") or "json"
    try:
        log = c.audit(
            device_id=args.device,
            event_type=args.type,
            since=args.since,
            until=args.until,
            format=fmt,
            limit=args.limit
        )
    except Exception as e:
        err(f"Audit fetch failed: {e}")
        sys.exit(1)

    if fmt == "csv":
        if isinstance(log, str):
            print(log)
        else:
            print(log.get("csv", fmt_json(log)))
        return

    if args.json:
        print(fmt_json(log))
        return
        
    data = log.get("data", [])
    if not data:
        print("No audit events found.")
        return
        
    headers = ["Time", "Device", "Type", "Status", "Message"]
    rows = []
    for d in data:
        rows.append([
            d.get("created_at", "")[:19],
            d.get("device_id", "-"),
            d.get("event_type", ""),
            d.get("status", ""),
            d.get("msg", "")[:50]
        ])
    table(headers, rows)


def cmd_generate_cicd(args):
    yaml_content = """name: mlopsde.me Deploy
on:
  push:
    branches:
      - main

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Install mlopsde.me SDK
        run: pip install mlops-dev

      - name: Deploy model to fleet
        env:
          MLOPS_API_KEY: ${{ secrets.MLOPS_API_KEY }}
          MLOPS_API_URL: ${{ secrets.MLOPS_API_URL }}
        run: |
          # Push the model file to the registry
          mlops models push ./model.onnx --name my-model --tag ${{ github.sha }}
          
          # Deploy it to your edge fleet
          mlops deploy my-model:${{ github.sha }} --target all
"""
    os.makedirs(".github/workflows", exist_ok=True)
    with open(".github/workflows/mlops-deploy.yml", "w") as f:
        f.write(yaml_content)
    
    ok("Generated .github/workflows/mlops-deploy.yml")
    print("  Make sure to add MLOPS_API_KEY to your GitHub repository secrets!\n")


def cmd_login(args):
    from pathlib import Path
    from mlops_dev.http import DEFAULT_BASE
    creds = _load_saved_credentials()
    key = (getattr(args, "key", None) or getattr(args, "api_key", None) or "").strip()
    if not key:
        try:
            key = input("Paste your mlopsde.me API key (mlops_live_...): ").strip()
        except EOFError:
            key = ""
    if not key:
        err("API key required. Mint one at https://mlopsde.me/dashboard -> Cluster Settings.")
        sys.exit(1)
    url = (getattr(args, "url", None) or os.environ.get("MLOPS_API_URL") or creds.get("api_url") or DEFAULT_BASE).rstrip("/")
    client = get_client(key, url)
    s = client.status()
    mlops_dir = Path.home() / ".mlops"
    mlops_dir.mkdir(parents=True, exist_ok=True)
    cred_path = mlops_dir / "credentials.json"
    cred_path.write_text(json.dumps({"api_key": key, "api_url": url}, indent=2), encoding="utf-8")
    try:
        os.chmod(cred_path, 0o600)
    except Exception:
        pass
    ok(f"Authenticated against {url} ({s.get('total_devices', 0)} fleet devices visible). Saved to {cred_path}")


def cmd_agent_probe(args):
    from mlops_dev.agent import detect_hardware_profile
    prof = detect_hardware_profile()
    if getattr(args, "json", False):
        print(fmt_json(prof))
        return
    print(f"  Detected Silicon : {prof.get('label', prof['hw_class'])}")
    print(f"  Hardware Class   : {prof['hw_class']}")
    print(f"  Preferred Format : {prof['preferred_format']}")
    print(f"  OS / Arch        : {prof['os']} / {prof['arch']}")
    if prof.get("accelerators"):
        print(f"  Accelerators     : {', '.join(prof['accelerators'])}")
    if prof.get("available_runtimes"):
        print(f"  Runtimes         : {', '.join(prof['available_runtimes'])}")
    if prof.get("peripherals"):
        print(f"  Peripherals      : {', '.join(prof['peripherals'])}")
    if prof.get("hardware_fingerprint"):
        print(f"  Fingerprint      : {prof['hardware_fingerprint']}")


def cmd_doctor(args):
    from mlops_dev.agent import run_hardware_doctor
    from mlops_dev.http import DEFAULT_BASE
    creds = _load_saved_credentials()
    aenv = _load_agent_env()
    url = (getattr(args, "url", None) or os.environ.get("MLOPS_API_URL") or aenv.get("MLOPS_API_URL") or creds.get("api_url") or DEFAULT_BASE).rstrip("/")
    key = (getattr(args, "api_key", None) or os.environ.get("MLOPS_API_KEY") or aenv.get("MLOPS_API_KEY") or creds.get("api_key") or "").strip()
    state_dir = getattr(args, "state_dir", None) or os.environ.get("MLOPS_STATE_DIR") or aenv.get("MLOPS_STATE_DIR")
    report = run_hardware_doctor(api_url=url, api_key=key, state_dir=state_dir)
    if getattr(args, "json", False):
        print(fmt_json(report))
        return
    ok(f"Hardware Silicon: {report['label']} [{report['hw_class']}] ({report['preferred_format']})")
    print(f"  ONNX EPs       : {', '.join(report['onnx_providers'])}")
    print(f"  Free Disk      : {report['free_disk_mb']} MB")
    print(f"  Control Plane  : {'REACHABLE' if report['api_reachable'] else 'OFFLINE'} (skew={report['clock_skew_s']}s)")
    for item in report.get("repaired", []):
        ok(f"Auto-repaired  : {item}")
    for iss in report.get("issues", []):
        warn(iss)


def _load_agent_env() -> dict:
    env_map: Dict[str, str] = {}
    candidates = []
    custom = os.environ.get("MLOPS_AGENT_ENV", "").strip()
    if custom:
        candidates.append(Path(custom))
    candidates.append(Path.home() / ".mlops" / "agent.env")
    local_app = os.environ.get("LOCALAPPDATA", "").strip()
    if local_app:
        candidates.append(Path(local_app) / "mlops" / "agent.env")
    candidates.append(Path("/etc/mlops/agent.env"))
    for p in candidates:
        if p.exists():
            try:
                for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
                    s = line.strip()
                    if s and not s.startswith("#") and "=" in s:
                        k, v = s.split("=", 1)
                        env_map.setdefault(k.strip(), v.strip().strip('"').strip("'"))
            except Exception:
                pass
    return env_map


def _inject_agent_env():
    for k, v in _load_agent_env().items():
        if k and v:
            os.environ.setdefault(k, v)


def cmd_agent_start(args):
    import socket, signal, time
    from mlops_dev.agent import MLOpsAgent, detect_hardware_profile
    from mlops_dev.http import DEFAULT_BASE
    _inject_agent_env()
    creds = _load_saved_credentials()
    aenv = _load_agent_env()
    runner_port = getattr(args, "port", 0) or 0
    if runner_port > 0:
        os.environ["MLOPS_RUNNER_PORT"] = str(runner_port)
    token = (getattr(args, "token", None) or getattr(args, "api_key", None) or os.environ.get("MLOPS_API_KEY") or aenv.get("MLOPS_API_KEY") or creds.get("api_key") or "").strip()
    if not token:
        err("Missing API token. Pass --token KEY, set MLOPS_API_KEY, or run: mlops login")
        sys.exit(1)
    url = (getattr(args, "url", None) or os.environ.get("MLOPS_API_URL") or aenv.get("MLOPS_API_URL") or creds.get("api_url") or DEFAULT_BASE).rstrip("/")
    prof = detect_hardware_profile()
    hw_class = getattr(args, "hw_class", None)
    if not hw_class or hw_class == "auto":
        hw_class = prof["hw_class"]
    name = (getattr(args, "name", None) or os.environ.get("MLOPS_DEVICE_NAME") or aenv.get("MLOPS_DEVICE_NAME") or socket.gethostname()).strip()
    state_dir = getattr(args, "state_dir", None) or os.environ.get("MLOPS_STATE_DIR") or aenv.get("MLOPS_STATE_DIR")
    agent = MLOpsAgent(api_key=token, device_name=name, hw_class=hw_class, api_url=url, state_dir=state_dir)
    running = [True]

    def _stop(*_):
        running[0] = False

    signal.signal(signal.SIGINT, _stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _stop)

    agent.start()
    ok(f"Streaming live hardware telemetry for '{name}' ({hw_class} -> {url}). Press Ctrl+C to stop.")
    try:
        while running[0]:
            time.sleep(1)
    finally:
        agent.stop()
        ok("Agent stopped cleanly.")


# ── MAIN ──────────────────────────────────────────────────────────

def main():
    _inject_agent_env()
    parent_parser = argparse.ArgumentParser(add_help=False)
    parent_parser.add_argument("--api-key", metavar="KEY", help="API key (or set MLOPS_API_KEY)")
    parent_parser.add_argument("--url", metavar="URL", help="API base URL (or set MLOPS_API_URL)")
    parent_parser.add_argument("--json", action="store_true", help="Output raw JSON")

    parser = argparse.ArgumentParser(
        prog="mlops",
        parents=[parent_parser],
        description="mlopsde.me CLI — deploy and monitor ML models on edge devices",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  mlops status
  mlops devices list --status drift
  mlops models push ./model.onnx --name defect-detector --tag v1.0
  mlops deploy defect-detector:v1.0 --target jetson-prod-01
  mlops deploy defect-detector:v2.0 --target all \\
    --stage hw_class=jetson_orin,count=1 \\
    --stage hw_class=all,pct=100 \\
    --health-gate accuracy_delta=-0.03
  mlops rollback --to defect-detector:v1.0
  mlops drift report
  mlops drift reset jetson-prod-01

Docs:    https://mlopsde.me/docs.html
Discord: https://discord.gg/Tb47N9NaPk
        """,
    )

    sub = parser.add_subparsers(dest="command")

    # status
    sub.add_parser("status", parents=[parent_parser], help="Fleet health summary")

    # health
    sub.add_parser("health", parents=[parent_parser], help="API health check")

    # doctor
    docp = sub.add_parser("doctor", parents=[parent_parser], help="Diagnose local hardware drivers, TLS, disk, and auto-repair temp state")
    docp.add_argument("--state-dir", help="Offline SQLite WAL / model cache directory")

    # audit
    aud = sub.add_parser("audit", parents=[parent_parser], help="Export immutable audit logs")
    aud.add_argument("--device", help="Filter by device ID")
    aud.add_argument("--type", help="Filter by event type (deployment, drift, rollback, auth)")
    aud.add_argument("--since", help="Start date (ISO 8601)")
    aud.add_argument("--until", help="End date (ISO 8601)")
    aud.add_argument("--format", choices=["json", "csv"], default="json", help="Output format")
    aud.add_argument("--limit", type=int, default=100)

    # generate-cicd
    sub.add_parser("generate-cicd", parents=[parent_parser], help="Generate GitHub Actions CI/CD workflow")

    # login
    lg = sub.add_parser("login", parents=[parent_parser], help="Authenticate CLI cleanly with an API key")
    lg.add_argument("--key", "--token", dest="key", help="API key from Dashboard -> Cluster Settings")

    # agent
    ag = sub.add_parser("agent", parents=[parent_parser], help="Run or inspect the edge hardware telemetry agent")
    ag_sub = ag.add_subparsers(dest="subcommand")
    ag_sub.add_parser("probe", parents=[parent_parser], help="Detect local edge GPU/NPU/CPU hardware profile")
    ags = ag_sub.add_parser("start", parents=[parent_parser], help="Start foreground hardware telemetry & OTA sync daemon")
    ags.add_argument("--token", "-t", help="Scoped API key (defaults to MLOPS_API_KEY or saved login)")
    ags.add_argument("--name", "-n", help="Device display name (defaults to hostname)")
    ags.add_argument("--hw-class", default="auto", help="Override detected hardware class")
    ags.add_argument("--state-dir", help="Offline SQLite WAL buffer directory")
    ags.add_argument("--port", type=int, default=0, help="Optional localhost HTTP inference runner port (e.g. 9110)")

    # devices
    dev = sub.add_parser("devices", parents=[parent_parser], help="Manage edge devices")
    dev_sub = dev.add_subparsers(dest="subcommand")

    dl = dev_sub.add_parser("list", parents=[parent_parser], help="List all devices")
    dl.add_argument("--status",   help="Filter: online|offline|drift|warning|error")
    dl.add_argument("--hw-class", dest="hw_class", help="Filter by hardware class")
    dl.add_argument("--limit",    type=int, default=100)

    dg = dev_sub.add_parser("get", parents=[parent_parser], help="Get one device")
    dg.add_argument("device_id")

    dlg = dev_sub.add_parser("logs", parents=[parent_parser], help="Device event log")
    dlg.add_argument("device_id")
    dlg.add_argument("--limit", type=int, default=50)
    dlg.add_argument("--level", help="info|warn|error")

    dd = dev_sub.add_parser("deregister", parents=[parent_parser], help="Remove a device from the fleet")
    dd.add_argument("device_id")

    dc = dev_sub.add_parser("config", parents=[parent_parser], help="Update device agent config")
    dc.add_argument("device_id")
    dc.add_argument("--drift-warn", type=float, dest="drift_warn")
    dc.add_argument("--drift-alert", type=float, dest="drift_alert")
    dc.add_argument("--sync-interval", type=int, dest="sync_interval")
    dc.add_argument("--heartbeat-interval", type=int, dest="heartbeat_interval")
    dc.add_argument("--buffer-mb", type=int, dest="buffer_mb")

    # models
    mod = sub.add_parser("models", parents=[parent_parser], help="Manage model registry")
    mod_sub = mod.add_subparsers(dest="subcommand")

    mod_sub.add_parser("list", parents=[parent_parser], help="List all models")

    mp = mod_sub.add_parser("push", parents=[parent_parser], help="Push a model file")
    mp.add_argument("file")
    mp.add_argument("--name",     required=True, help="Model name")
    mp.add_argument("--tag",      default="latest", help="Version tag")
    mp.add_argument("--format",   help="onnx|tflite|tensorrt")
    mp.add_argument("--variant",  help="jetson_orin|jetson_nano|rpi5|all")
    mp.add_argument("--metadata", nargs="*", metavar="key=value")

    md = mod_sub.add_parser("delete", parents=[parent_parser], help="Delete a model version")
    md.add_argument("name")
    md.add_argument("tag")
    md.add_argument("--yes", "-y", action="store_true")

    # deploy
    dp = sub.add_parser("deploy", parents=[parent_parser], help="Deploy a model to devices")
    dp.add_argument("model", help="name:tag e.g. defect-detector:v1.0")
    dp.add_argument("--target",         required=True, help="Device ID, hw_class, or all")
    dp.add_argument("--stage",          dest="stages", action="append", metavar="hw_class=X,count=N")
    dp.add_argument("--health-gate",    dest="health_gate", action="append", metavar="metric=value")
    dp.add_argument("--stage-interval", dest="stage_interval")
    dp.add_argument("--no-wait",        dest="no_wait", action="store_true")
    dp.add_argument("--preflight",      dest="preflight", action="store_true", help="Run ABI compatibility & delta-readiness check without deploying")
    dp.add_argument("--poll",           type=float, default=5.0)
    dp.add_argument("--timeout",        type=float, default=600.0)

    # rollback
    rb = sub.add_parser("rollback", parents=[parent_parser], help="Roll back fleet or device")
    rb.add_argument("--device",  help="Device ID (omit for fleet-wide)")
    rb.add_argument("--to",      help="Model version e.g. defect-detector:v1.0")

    # drift
    dr = sub.add_parser("drift", parents=[parent_parser], help="Drift monitoring")
    dr_sub = dr.add_subparsers(dest="subcommand")
    dr_sub.add_parser("report", parents=[parent_parser], help="Fleet-wide drift report")
    dra = dr_sub.add_parser("alerts", parents=[parent_parser], help="Active drift alerts")
    dra.add_argument("--resolved", action="store_true")
    drr = dr_sub.add_parser("reset", parents=[parent_parser], help="Reset drift baseline")
    drr.add_argument("device_id", nargs="?")
    drr.add_argument("--fleet",    action="store_true")
    drr.add_argument("--hw-class", dest="hw_class")
    drr.add_argument("--model")

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        return

    try:
        dispatch = {
            "status":   cmd_status,
            "health":   cmd_health,
            "doctor":   cmd_doctor,
            "generate-cicd": cmd_generate_cicd,
            "audit": cmd_audit,
            "login": cmd_login,
        }
        if args.command in dispatch:
            dispatch[args.command](args)
        elif args.command == "agent":
            {"probe": cmd_agent_probe, "start": cmd_agent_start}.get(args.subcommand, lambda a: ag.print_help())(args)
        elif args.command == "devices":
            {"list": cmd_devices_list, "get": cmd_devices_get,
             "logs": cmd_devices_logs, "deregister": cmd_devices_deregister,
             "config": cmd_devices_config}.get(args.subcommand, lambda a: dev.print_help())(args)
        elif args.command == "models":
            {"list": cmd_models_list, "push": cmd_models_push,
             "delete": cmd_models_delete}.get(args.subcommand, lambda a: mod.print_help())(args)
        elif args.command == "deploy":
            cmd_deploy(args)
        elif args.command == "rollback":
            cmd_rollback(args)
        elif args.command == "drift":
            {"report": cmd_drift_report, "alerts": cmd_drift_alerts,
             "reset": cmd_drift_reset}.get(args.subcommand, lambda a: dr.print_help())(args)

    except KeyboardInterrupt:
        print("\n  Cancelled.")
    except Exception as e:
        err(str(e))
        sys.exit(1)


if __name__ == "__main__":
    main()
