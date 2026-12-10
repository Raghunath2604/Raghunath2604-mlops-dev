import json
import math
import os
import sqlite3
import sys
import time
import uuid
import glob
import hashlib
import platform
import threading
import urllib.request
import urllib.error
try:
    import requests
except ImportError:  # Pure-stdlib fallback so edge hosts never require pip packages
    requests = None


class _StdlibResponse:
    def __init__(self, status_code: int, content: bytes, headers):
        self.status_code = status_code
        self.content = content
        self.headers = headers or {}
        self._text = None

    @property
    def text(self) -> str:
        if self._text is None:
            self._text = self.content.decode("utf-8", errors="replace")
        return self._text

    def json(self):
        return json.loads(self.text)

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}: {self.text[:240]}")


class _StdlibSession:
    def __init__(self):
        self.headers = {
            "User-Agent": "mlops-agent-python/0.7.0",
            "Accept": "application/json, application/octet-stream, */*",
        }

    def _send(self, method: str, url: str, body: bytes = None, headers: dict = None, timeout: int = 15):
        merged = dict(self.headers)
        if headers:
            merged.update(headers)
        req = urllib.request.Request(url, data=body, headers=merged, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return _StdlibResponse(resp.status, resp.read(), resp.headers)
        except urllib.error.HTTPError as e:
            return _StdlibResponse(e.code, e.read() if e.fp else b"", e.headers)

    def post(self, url: str, json=None, data=None, headers: dict = None, timeout: int = 15):
        body = None
        if json is not None:
            import json as _json
            body = _json.dumps(json).encode("utf-8")
        elif data is not None:
            body = data.encode("utf-8") if isinstance(data, str) else data
        return self._send("POST", url, body=body, headers=headers, timeout=timeout)

    def get(self, url: str, headers: dict = None, timeout: int = 30):
        return self._send("GET", url, body=None, headers=headers, timeout=timeout)
from pathlib import Path
from typing import Optional, Dict

def detect_hardware_profile() -> Dict[str, str]:
    """Auto-detect physical edge silicon accelerators on host hardware."""
    arch = platform.machine().lower()
    sys_name = platform.system().lower()
    hw_class = "arm64_edge" if ("arm" in arch or "aarch64" in arch) else "x86_64"
    preferred_format = "onnx"
    label = f"{platform.system()} ({platform.machine()})"
    try:
        dt_model = ""
        dt_compat = ""
        for p, tgt in (("/proc/device-tree/model", "m"), ("/proc/device-tree/compatible", "c")):
            if os.path.exists(p):
                raw = Path(p).read_bytes().replace(b"\x00", b" ").decode("utf-8", errors="ignore").strip()
                if tgt == "m":
                    dt_model = raw
                else:
                    dt_compat = raw
        if os.path.exists("/dev/hailo0"):
            hw_class = "hailo8"
            preferred_format = "hef"
            label = f"{dt_model or 'Edge Host'} + Hailo-8 NPU"
        elif os.path.exists("/etc/nv_tegra_release") or "jetson" in dt_model.lower() or "tegra" in dt_compat.lower():
            hw_class = "jetson_orin" if "orin" in dt_model.lower() else "jetson_nano"
            preferred_format = "tensorrt"
            label = dt_model or f"NVIDIA Jetson ({arch})"
        elif "rk3588" in dt_compat.lower() or "rock" in dt_model.lower() or os.path.exists("/dev/rknpu"):
            hw_class = "rk3588"
            preferred_format = "rknn"
            label = dt_model or "Rockchip RK3588 NPU"
        elif os.path.exists("/dev/apex_0"):
            hw_class = "coral"
            preferred_format = "tflite"
            label = "Google Coral Edge TPU"
        elif "raspberry pi" in dt_model.lower():
            hw_class = "rpi5" if "pi 5" in dt_model.lower() else "rpi4"
            preferred_format = "onnx"
            label = dt_model
        elif sys_name == "darwin" and "arm64" in arch:
            hw_class = "apple_silicon"
            preferred_format = "coreml"
            label = "Apple Silicon Neural Engine"
        elif os.path.exists("/dev/dri/renderD128") and "x86" in arch:
            hw_class = "openvino"
            preferred_format = "openvino"
            label = "Intel Arc / OpenVINO iGPU"
    except Exception:
        pass
    return {"hw_class": hw_class, "preferred_format": preferred_format, "arch": arch, "os": sys_name, "label": label}

class MLOpsAgent:
    """
    mlopsde.me Edge Agent.
    Runs on IoT/Edge devices to manage model syncing, heartbeats, and telemetry drift.
    """
    
    def __init__(self, api_key: str, device_name: str, hw_class: str, api_url: str = "https://mlopsde.me/v1", state_dir: Optional[str] = None):
        self.api_key = api_key
        self.device_name = device_name
        self.hw_class = hw_class
        self.api_url = api_url.rstrip("/")
        self._state_dir = Path(state_dir or os.environ.get("MLOPS_STATE_DIR") or (Path.home() / ".mlops"))
        self._state_dir.mkdir(parents=True, exist_ok=True)
        self.device_id = self._load_or_create_device_id(device_name)
        
        self._running = False
        self._registered = False
        self._thread = None
        self._session = requests.Session() if requests is not None else _StdlibSession()
        self._session.headers.update({
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "User-Agent": "mlops-agent-python/0.7.0",
            "Accept": "application/json, application/octet-stream, */*",
        })
        
        self.active_model = None
        self.active_tag = None
        
        # Real-time KL divergence sliding-window telemetry state
        self._telemetry_lock = threading.Lock()
        self._inference_count = 0
        self._drift_score = 0.0
        self._num_buckets = 16
        self._warmup_target = 20
        self._baseline_hist = None
        self._window_buckets = []
        self._confs = []
        self._window_size = 200
        self._db_conn = self._init_local_db()

    def _init_local_db(self):
        try:
            conn = sqlite3.connect(str(self._state_dir / "python_agent.db"), check_same_thread=False)
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("CREATE TABLE IF NOT EXISTS buffered_events (id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL)")
            conn.commit()
            return conn
        except Exception:
            return None

    def _load_or_create_device_id(self, device_name: str) -> str:
        safe = "".join(c if c.isalnum() or c in "-_" else "_" for c in device_name) or "edge"
        id_file = self._state_dir / f"device_{safe}.id"
        if id_file.exists():
            stored = id_file.read_text(encoding="utf-8").strip()
            if stored:
                return stored
        did = f"dev_{uuid.uuid4().hex[:12]}"
        try:
            id_file.write_text(did, encoding="utf-8")
        except Exception:
            pass
        return did

    def start(self):
        """Register the device and start the background heartbeat daemon."""
        print(f"[MLOps] Starting Agent for {self.device_name} ({self.device_id})...")
        self._register()
        
        self._running = True
        self._thread = threading.Thread(target=self._heartbeat_loop, daemon=True)
        self._thread.start()
        print(f"[MLOps] Agent daemon running in background.")
        
    def stop(self):
        """Stop the background daemon."""
        self._running = False
        if self._thread:
            self._thread.join(timeout=2.0)
            
    def _register(self):
        """Register hardware specs with the cloud."""
        payload = {
            "device_id": self.device_id,
            "name": self.device_name,
            "hw_class": self.hw_class,
            "arch": platform.machine(),
            "os": platform.system().lower(),
            "preferred_format": detect_hardware_profile().get("preferred_format", "onnx"),
        }
        try:
            res = self._session.post(f"{self.api_url}/agent/register", json=payload, timeout=12)
            res.raise_for_status()
            self._registered = True
        except Exception as e:
            self._registered = False
            print(f"[MLOps] Failed to register device (will buffer & retry): {e}")

    def _heartbeat_loop(self):
        """Background loop to send heartbeats and sync deployments."""
        while self._running:
            try:
                # Read real host metrics via psutil or Linux /proc + sysfs thermal zones (-1.0 when absent)
                ram_mb = 0.0
                cpu_pct = 0.0
                temp_c = -1.0
                try:
                    import psutil
                    proc = psutil.Process()
                    ram_mb = round(proc.memory_info().rss / (1024 * 1024), 1)
                    cpu_pct = round(psutil.cpu_percent(interval=None), 1)
                except Exception:
                    if os.path.exists("/proc/meminfo"):
                        with open("/proc/meminfo", "r", encoding="utf-8") as mf:
                            total_kb, avail_kb = 0, 0
                            for ln in mf:
                                if ln.startswith("MemTotal:"):
                                    total_kb = int(ln.split()[1])
                                elif ln.startswith("MemAvailable:"):
                                    avail_kb = int(ln.split()[1])
                            if total_kb > 0:
                                ram_mb = round(max(0, total_kb - avail_kb) / 1024.0, 1)
                    if os.path.exists("/proc/loadavg"):
                        with open("/proc/loadavg", "r", encoding="utf-8") as lf:
                            load1 = float(lf.read().split()[0])
                            cores = os.cpu_count() or 1
                            cpu_pct = round(min(100.0, (load1 / cores) * 100.0), 1)

                for tpath in glob.glob("/sys/class/thermal/thermal_zone*/temp"):
                    try:
                        with open(tpath, "r", encoding="utf-8") as tf:
                            raw = float(tf.read().strip())
                            tval = round(raw / 1000.0, 1) if raw > 1000 else round(raw, 1)
                            if tval > temp_c:
                                temp_c = tval
                    except Exception:
                        pass
                
                with self._telemetry_lock:
                    drift = self._drift_score
                    infs = self._inference_count
                    
                payload = {
                    "device_id": self.device_id,
                    "ram_mb": ram_mb,
                    "cpu_pct": cpu_pct,
                    "temp_c": temp_c,
                    "drift_score": drift,
                    "inferences_since_last": infs,
                    "model_name": self.active_model,
                    "model_tag": self.active_tag,
                    "agent_version": "0.7.0",
                    "arch": platform.machine(),
                    "preferred_format": detect_hardware_profile().get("preferred_format", "onnx"),
                }
                
                if not self._registered:
                    self._register()
                res = self._session.post(f"{self.api_url}/devices/{self.device_id}/heartbeat", json=payload, timeout=10)
                if res.status_code == 404:
                    self._registered = False
                    self._register()
                    res = self._session.post(f"{self.api_url}/devices/{self.device_id}/heartbeat", json=payload, timeout=10)
                if res.status_code == 200:
                    data = res.json()
                    deployment = data.get("deployment")
                    if deployment:
                        new_model = deployment.get("model_name") or deployment.get("name")
                        new_tag = deployment.get("model_tag") or deployment.get("tag")
                        if new_model and new_tag and (new_model != self.active_model or new_tag != self.active_tag):
                            self._download_model(new_model, new_tag, deployment.get("url"), deployment.get("variant") or self.hw_class)
                    self._flush_offline_events()
                else:
                    self._buffer_offline_event(payload)

                with self._telemetry_lock:
                    self._inference_count = 0 # reset after sync cycle

            except Exception:
                try:
                    self._buffer_offline_event(payload)
                except Exception:
                    pass

            time.sleep(10)

    def _buffer_offline_event(self, payload: Dict):
        if self._db_conn is None:
            return
        try:
            self._db_conn.execute("INSERT INTO buffered_events (payload) VALUES (?)", (json.dumps(payload),))
            self._db_conn.execute("DELETE FROM buffered_events WHERE id NOT IN (SELECT id FROM buffered_events ORDER BY id DESC LIMIT 1000)")
            self._db_conn.commit()
        except Exception:
            pass

    def _flush_offline_events(self):
        if self._db_conn is None:
            return
        try:
            rows = self._db_conn.execute("SELECT id, payload FROM buffered_events ORDER BY id ASC LIMIT 25").fetchall()
            for row_id, raw_payload in rows:
                r = self._session.post(f"{self.api_url}/devices/{self.device_id}/heartbeat", data=raw_payload, timeout=5)
                if r.status_code < 300:
                    self._db_conn.execute("DELETE FROM buffered_events WHERE id = ?", (row_id,))
            self._db_conn.commit()
        except Exception:
            pass

    def _download_model(self, model_name: str, tag: str, url: Optional[str] = None, variant: str = "all"):
        """Download real artifact binary, verify SHA-256 digest, and stage atomically under ~/.mlops/models."""
        if url:
            if url.startswith("/"):
                from urllib.parse import urlparse
                parsed = urlparse(self.api_url)
                dl_url = f"{parsed.scheme}://{parsed.netloc}{url}"
            else:
                dl_url = url
        else:
            dl_url = f"{self.api_url}/models/{model_name}/{tag}/download?variant={variant}"
        print(f"\n[MLOps] Pulling deployment artifact: {model_name}:{tag} -> {dl_url}")
        resp = self._session.get(dl_url, timeout=120)
        resp.raise_for_status()
        payload = resp.content
        expected_sha = (resp.headers.get("X-MLOps-SHA256") or "").strip().lower()
        actual_sha = hashlib.sha256(payload).hexdigest().lower()
        if expected_sha and actual_sha != expected_sha:
            raise ValueError(f"Artifact SHA-256 mismatch for {model_name}:{tag}: expected {expected_sha}, got {actual_sha}")
        dest_dir = self._state_dir / "models" / model_name / tag
        dest_dir.mkdir(parents=True, exist_ok=True)
        tmp_path = dest_dir / "model.bin.staging"
        final_path = dest_dir / "model.bin"
        tmp_path.write_bytes(payload)
        tmp_path.replace(final_path)
        self.active_model = model_name
        self.active_tag = tag
        print(f"[MLOps] Verified SHA-256 ({actual_sha[:12]}...) and staged {final_path}\n")

    def log_inference(self, input_data, output_data):
        """
        Log an inference event and compute local sliding-window KL divergence over
        quantized input/confidence feature buckets with zero network dependency.
        """
        bucket = None
        conf = 1.0
        if isinstance(output_data, dict):
            conf = float(output_data.get("confidence", 1.0))
            if "feature_bucket" in output_data:
                bucket = int(output_data["feature_bucket"]) % self._num_buckets
        if bucket is None:
            try:
                if isinstance(input_data, (list, tuple)) and input_data:
                    val = float(sum(float(x) for x in input_data[:16]) / min(len(input_data), 16))
                    bucket = max(0, min(self._num_buckets - 1, int(abs(val) * (self._num_buckets - 1))))
                else:
                    bucket = max(0, min(self._num_buckets - 1, int(conf * (self._num_buckets - 1))))
            except Exception:
                bucket = max(0, min(self._num_buckets - 1, int(conf * (self._num_buckets - 1))))

        with self._telemetry_lock:
            self._inference_count += 1
            self._window_buckets.append(bucket)
            self._confs.append(conf)
            if len(self._window_buckets) > self._window_size:
                self._window_buckets = self._window_buckets[-self._window_size:]
                self._confs = self._confs[-self._window_size:]

            hist = [0.0] * self._num_buckets
            n = len(self._window_buckets)
            for b in self._window_buckets:
                hist[b] += 1.0
            hist = [(h + 1e-4) / (n + self._num_buckets * 1e-4) for h in hist]

            if self._baseline_hist is None:
                if n >= self._warmup_target:
                    self._baseline_hist = hist
                self._drift_score = 0.0
            else:
                kl = sum(p * math.log(p / q) for p, q in zip(hist, self._baseline_hist) if p > 0)
                self._drift_score = round(min(2.0, max(0.0, kl)), 4)
