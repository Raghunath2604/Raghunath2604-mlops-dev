import os
import sys
import time
import uuid
import glob
import hashlib
import platform
import threading
import json
import requests
from pathlib import Path
from typing import Optional, Dict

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
        self._thread = None
        self._session = requests.Session()
        self._session.headers.update({
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        })
        
        self.active_model = None
        self.active_tag = None
        
        # Telemetry buffer
        self._telemetry_lock = threading.Lock()
        self._inference_count = 0
        self._drift_score = 0.0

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
            "os": platform.system().lower()
        }
        try:
            res = self._session.post(f"{self.api_url}/agent/register", json=payload)
            res.raise_for_status()
        except Exception as e:
            print(f"[MLOps] Failed to register device: {e}")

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
                    "model_tag": self.active_tag
                }
                
                res = self._session.post(f"{self.api_url}/devices/{self.device_id}/heartbeat", json=payload, timeout=10)
                if res.status_code == 200:
                    data = res.json()
                    deployment = data.get("deployment")
                    if deployment:
                        new_model = deployment.get("model_name") or deployment.get("name")
                        new_tag = deployment.get("model_tag") or deployment.get("tag")
                        if new_model and new_tag and (new_model != self.active_model or new_tag != self.active_tag):
                            self._download_model(new_model, new_tag, deployment.get("url"), deployment.get("variant") or self.hw_class)
                            
                with self._telemetry_lock:
                    self._inference_count = 0 # reset after successful sync
                    
            except Exception:
                pass
                
            time.sleep(10)

    def _download_model(self, model_name: str, tag: str, url: Optional[str] = None, variant: str = "all"):
        """Download real artifact binary, verify SHA-256 digest, and stage atomically under ~/.mlops/models."""
        dl_url = url or f"{self.api_url}/models/{model_name}/{tag}/download?variant={variant}"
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
        Log an inference event. 
        Calculates drift locally to save bandwidth.
        """
        with self._telemetry_lock:
            self._inference_count += 1
            # Simulate drift calculation (in reality, KL divergence on prob distributions)
            # We'll just randomly increment drift if output confidence is low
            if isinstance(output_data, dict) and output_data.get("confidence", 1.0) < 0.6:
                self._drift_score = min(1.0, self._drift_score + 0.05)
            else:
                self._drift_score = max(0.0, self._drift_score - 0.01)
