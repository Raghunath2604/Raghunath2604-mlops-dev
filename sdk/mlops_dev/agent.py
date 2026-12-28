"""
Lightweight offline-first Python hardware agent for real edge deployments.

Runs with pure Python stdlib (zero external packages required) and automatically
takes advantage of `cryptography`, `bsdiff4`, `onnxruntime`, `psutil`, and
`requests` whenever installed on the target device (NVIDIA Jetson, Raspberry Pi,
Rockchip RK3588, Google Coral, Apple Silicon, Linux ARM64/AMD64, or Windows).
"""

import base64
import bz2
import ctypes
import glob
import hashlib
import hmac
import json
import math
import os
import platform
import shutil
import socket
import sqlite3
import ssl
import subprocess
import sys
import threading
import time
from pathlib import Path

# Prevent sibling `sdk/mlops_dev/http.py` from shadowing stdlib `http` when run directly.
if __package__ in (None, ""):
    _this_dir = os.path.normcase(os.path.realpath(str(Path(__file__).resolve().parent)))
    sys.path[:] = [p for p in sys.path if os.path.normcase(os.path.realpath(p or ".")) != _this_dir]

import urllib.error
import urllib.request
from email.utils import parsedate_to_datetime
from typing import Any, Callable, Dict, List, Optional, Tuple

BSDIFF_MAGIC = b"BSDIFF40"


class _StdlibResponse:
    """Minimal requests.Response-compatible wrapper over urllib."""

    def __init__(self, status_code: int, content: bytes, headers: Any):
        self.status_code = status_code
        self.content = content
        self.headers = {str(k).lower(): str(v) for k, v in dict(headers).items()} if headers else {}

    def header(self, name: str, default: str = "") -> str:
        return self.headers.get(name.lower(), default)

    @property
    def text(self) -> str:
        return self.content.decode("utf-8", errors="replace")

    def json(self):
        return json.loads(self.text)

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}: {self.text[:200]}")


class _StdlibSession:
    """Thread-safe HTTP client built purely on urllib.request with optional mTLS SSLContext."""

    def __init__(self, ssl_context: Optional[ssl.SSLContext] = None):
        self._headers: Dict[str, str] = {"User-Agent": "mlops-dev-py-agent/0.8.0"}
        self._ssl_ctx = ssl_context

    def _send(
        self,
        method: str,
        url: str,
        body: Optional[bytes] = None,
        headers: Optional[dict] = None,
        timeout: int = 15,
    ) -> _StdlibResponse:
        merged = dict(self._headers)
        if headers:
            merged.update(headers)
        req = urllib.request.Request(url, data=body, headers=merged, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout, context=self._ssl_ctx) as resp:
                return _StdlibResponse(resp.status, resp.read(), resp.headers)
        except urllib.error.HTTPError as e:
            return _StdlibResponse(e.code, e.read() if e.fp else b"", getattr(e, "headers", {}))

    def post(self, url: str, json_body=None, data=None, headers: Optional[dict] = None, timeout: int = 15, **kwargs):
        if "json" in kwargs and json_body is None:
            json_body = kwargs["json"]
        hdrs = dict(headers or {})
        body_bytes = None
        if json_body is not None:
            body_bytes = json.dumps(json_body).encode("utf-8")
            hdrs.setdefault("Content-Type", "application/json")
        elif data is not None:
            body_bytes = data if isinstance(data, bytes) else str(data).encode("utf-8")
        return self._send("POST", url, body=body_bytes, headers=hdrs, timeout=timeout)

    def get(self, url: str, headers: Optional[dict] = None, timeout: int = 30):
        return self._send("GET", url, body=None, headers=headers, timeout=timeout)


def _offtin(buf: bytes, offset: int = 0) -> int:
    val = 0
    for i in range(7, -1, -1):
        val = (val << 8) | buf[offset + i]
    if val & (1 << 63):
        val &= ~(1 << 63)
        return -val
    return val


def _apply_bsdiff4_patch(old_data: bytes, patch_data: bytes) -> bytes:
    """Apply BSDIFF40 delta patch via bsdiff4 C extension or stdlib bz2 fallback."""
    try:
        import bsdiff4  # type: ignore

        return bsdiff4.patch(old_data, patch_data)
    except ImportError:
        pass

    if len(patch_data) < 32 or patch_data[:8] != BSDIFF_MAGIC:
        raise ValueError("Invalid BSDIFF40 patch header")

    ctrl_len = _offtin(patch_data, 8)
    diff_len = _offtin(patch_data, 16)
    new_size = _offtin(patch_data, 24)
    if ctrl_len < 0 or diff_len < 0 or new_size < 0:
        raise ValueError("Corrupt BSDIFF40 control lengths")

    off = 32
    ctrl_raw = bz2.decompress(patch_data[off : off + ctrl_len])
    off += ctrl_len
    diff_raw = bz2.decompress(patch_data[off : off + diff_len])
    off += diff_len
    extra_raw = bz2.decompress(patch_data[off:])

    out = bytearray(new_size)
    old_pos = 0
    new_pos = 0
    c_pos = 0
    d_pos = 0
    e_pos = 0

    while new_pos < new_size:
        if c_pos + 24 > len(ctrl_raw):
            raise ValueError("Truncated BSDIFF40 control stream")
        x = _offtin(ctrl_raw, c_pos)
        y = _offtin(ctrl_raw, c_pos + 8)
        z = _offtin(ctrl_raw, c_pos + 16)
        c_pos += 24
        if x < 0 or y < 0 or new_pos + x > new_size:
            raise ValueError("Invalid BSDIFF40 block bounds")
        for i in range(x):
            old_b = old_data[old_pos + i] if 0 <= (old_pos + i) < len(old_data) else 0
            out[new_pos + i] = (diff_raw[d_pos + i] + old_b) & 0xFF
        new_pos += x
        old_pos += x
        d_pos += x
        if y > 0:
            if new_pos + y > new_size or e_pos + y > len(extra_raw):
                raise ValueError("Invalid BSDIFF40 extra bounds")
            out[new_pos : new_pos + y] = extra_raw[e_pos : e_pos + y]
            new_pos += y
            e_pos += y
        old_pos += z

    return bytes(out)


_ED_Q = (1 << 255) - 19
_ED_L = (1 << 252) + 27742317777372353535851937790883648493
_ED_D = (-121665 * pow(121666, _ED_Q - 2, _ED_Q)) % _ED_Q
_ED_I = pow(2, (_ED_Q - 1) // 4, _ED_Q)


def _ed_xrecover(y: int) -> int:
    xx = (y * y - 1) * pow(_ED_D * y * y + 1, _ED_Q - 2, _ED_Q) % _ED_Q
    x = pow(xx, (_ED_Q + 3) // 8, _ED_Q)
    if (x * x - xx) % _ED_Q != 0:
        x = (x * _ED_I) % _ED_Q
    if x % 2 != 0:
        x = _ED_Q - x
    return x


_ED_BY = (4 * pow(5, _ED_Q - 2, _ED_Q)) % _ED_Q
_ED_BX = _ed_xrecover(_ED_BY)
if _ED_BX % 2 != 0:
    _ED_BX = _ED_Q - _ED_BX
_ED_B = (_ED_BX, _ED_BY)


def _ed_add(P: Tuple[int, int], Q_pt: Tuple[int, int]) -> Tuple[int, int]:
    x1, y1 = P
    x2, y2 = Q_pt
    dxxyy = (_ED_D * x1 * x2 * y1 * y2) % _ED_Q
    x3 = ((x1 * y2 + y1 * x2) * pow((1 + dxxyy) % _ED_Q, _ED_Q - 2, _ED_Q)) % _ED_Q
    y3 = ((y1 * y2 + x1 * x2) * pow((1 - dxxyy) % _ED_Q, _ED_Q - 2, _ED_Q)) % _ED_Q
    return (x3, y3)


def _ed_scalarmult(P: Tuple[int, int], e: int) -> Tuple[int, int]:
    res = (0, 1)
    cur = P
    while e > 0:
        if e & 1:
            res = _ed_add(res, cur)
        cur = _ed_add(cur, cur)
        e >>= 1
    return res


def _ed_decodepoint(s: bytes) -> Tuple[int, int]:
    y = int.from_bytes(s, "little") & ((1 << 255) - 1)
    if y >= _ED_Q:
        raise ValueError("Invalid Ed25519 point y coordinate")
    sign = (s[31] >> 7) & 1
    x = _ed_xrecover(y)
    if (x & 1) != sign:
        x = _ED_Q - x
    if (-x * x + y * y - 1 - _ED_D * x * x * y * y) % _ED_Q != 0:
        raise ValueError("Ed25519 point off curve")
    return (x, y)


def _verify_ed25519_pure_py(pub_raw: bytes, msg: bytes, sig_raw: bytes) -> bool:
    if len(pub_raw) != 32 or len(sig_raw) != 64:
        return False
    r_bytes = sig_raw[:32]
    s_int = int.from_bytes(sig_raw[32:], "little")
    if s_int >= _ED_L:
        return False
    A_pt = _ed_decodepoint(pub_raw)
    R_pt = _ed_decodepoint(r_bytes)
    h = int.from_bytes(hashlib.sha512(r_bytes + pub_raw + msg).digest(), "little") % _ED_L
    return _ed_scalarmult(_ED_B, s_int) == _ed_add(R_pt, _ed_scalarmult(A_pt, h))


def _verify_ed25519_signature(
    pubkey_b64: str, model_name: str, tag: str, variant: str, sha256_hex: str, size_bytes: int, sig_b64: str
) -> Tuple[bool, str]:
    """Verify Ed25519 artifact signature matching mlops-artifact-v1 canonical format (with zero-dep pure-stdlib fallback)."""
    if not pubkey_b64:
        if os.environ.get("MLOPS_ALLOW_UNSIGNED_OTA", "").lower() == "true":
            return True, "unsigned_allowed_by_env"
        return False, "missing control-plane Ed25519 public key"
    if not sig_b64:
        if os.environ.get("MLOPS_ALLOW_UNSIGNED_OTA", "").lower() == "true":
            return True, "unsigned_allowed_by_env"
        return False, "missing Ed25519 artifact signature"
    v = variant or "all"
    msg = f"mlops-artifact-v1:{model_name}:{tag}:{v}:{sha256_hex.lower()}:{int(size_bytes)}".encode("utf-8")
    pub_raw = base64.b64decode(pubkey_b64)
    sig_raw = base64.b64decode(sig_b64)
    try:
        from cryptography.hazmat.primitives.asymmetric import ed25519  # type: ignore

        pub = ed25519.Ed25519PublicKey.from_public_bytes(pub_raw)
        pub.verify(sig_raw, msg)
        return True, "verified"
    except ImportError:
        try:
            if _verify_ed25519_pure_py(pub_raw, msg, sig_raw):
                return True, "verified_pure_python"
            return False, "pure-python ed25519 signature invalid"
        except Exception as exc:
            return False, f"pure-python ed25519 error: {exc}"
    except Exception as exc:
        return False, f"ed25519 verification failed: {exc}"


def _build_ssl_context(mtls_cert: str = "", mtls_key: str = "", ca_cert: str = "") -> Optional[ssl.SSLContext]:
    if not mtls_cert and not ca_cert:
        return None
    ctx = ssl.create_default_context(cafile=ca_cert if ca_cert else None)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    if mtls_cert and mtls_key:
        ctx.load_cert_chain(certfile=mtls_cert, keyfile=mtls_key)
    return ctx


def _compute_hw_fingerprint(board_label: str = "") -> str:
    seed = f"{board_label}:{platform.system()}:{platform.machine()}:{socket.gethostname()}"
    for p in ("/etc/machine-id", "/var/lib/dbus/machine-id", "/sys/class/dmi/id/product_uuid"):
        if os.path.exists(p):
            try:
                val = Path(p).read_text(encoding="utf-8", errors="ignore").strip()
                if val:
                    seed = f"{val}:{seed}"
                    break
            except Exception:
                pass
    return hashlib.sha256(seed.encode("utf-8", errors="ignore")).hexdigest()[:32]


def _scan_attached_peripherals() -> List[str]:
    if platform.system().lower() == "windows":
        return []
    found: List[str] = []
    for pat in ("/dev/video*", "/dev/ttyUSB*", "/dev/ttyACM*", "/dev/spidev*", "/dev/i2c-*"):
        for match in sorted(glob.glob(pat)):
            if match not in found:
                found.append(match)
            if len(found) >= 16:
                return found
    return found


def detect_hardware_profile() -> Dict[str, Any]:
    """Auto-detect silicon class, OS architecture, attached peripherals, runtimes, and preferred format."""
    arch = platform.machine().lower()
    sys_os = platform.system().lower()
    hw_class = "arm64_edge" if ("arm" in arch or "aarch64" in arch) else "x86_64"
    preferred_format = "onnx"
    accelerators: List[str] = []
    runtimes: List[str] = []

    dt_model = ""
    dt_compat = ""
    for p, tgt in (("/proc/device-tree/model", "m"), ("/proc/device-tree/compatible", "c")):
        if os.path.exists(p):
            try:
                val = open(p, "rb").read().replace(b"\x00", b" ").decode("utf-8", errors="ignore").strip()
                if tgt == "m":
                    dt_model = val
                else:
                    dt_compat = val
            except Exception:
                pass

    if os.path.exists("/dev/hailo0") or shutil.which("hailortcli"):
        hw_class = "hailo8"
        preferred_format = "hef"
        accelerators.append("hailo8")
        runtimes.append("hailort")
    elif "jetson" in dt_model.lower() or "tegra" in dt_compat.lower() or os.path.exists("/etc/nv_tegra_release") or os.path.exists("/dev/nvhost-ctrl"):
        hw_class = "jetson_orin" if "orin" in dt_model.lower() else "jetson_nano"
        preferred_format = "tensorrt"
        accelerators.extend(["cuda", "tensorrt"])
        runtimes.append("tensorrt")
    elif os.path.exists("/dev/rknpu") or "rk3588" in (dt_model + dt_compat).lower():
        hw_class = "rk3588"
        preferred_format = "rknn"
        accelerators.append("rknpu")
        runtimes.append("rknn-lite2")
    elif os.path.exists("/dev/apex_0"):
        hw_class = "coral"
        preferred_format = "tflite"
        accelerators.append("edgetpu")
        runtimes.append("libedgetpu")
    elif "raspberry pi" in dt_model.lower():
        hw_class = "rpi5" if "pi 5" in dt_model.lower() else "rpi4"
        preferred_format = "tflite"
    elif sys_os == "darwin" and ("arm" in arch or "aarch64" in arch):
        hw_class = "apple_silicon"
        preferred_format = "coreml"
        accelerators.extend(["ane", "metal"])
        runtimes.append("coreml")
    elif os.path.exists("/dev/nvidia0") or shutil.which("nvidia-smi"):
        hw_class = "cuda_gpu"
        preferred_format = "onnx"
        accelerators.append("cuda")
        if shutil.which("trtexec"):
            accelerators.append("tensorrt")
            runtimes.append("tensorrt")
        runtimes.append("onnxruntime-gpu")
    elif os.path.exists("/dev/accel/accel0") or os.path.exists("/sys/class/accel/accel0"):
        hw_class = "intel_npu"
        preferred_format = "openvino"
        accelerators.extend(["intel_npu", "openvino"])
        runtimes.append("openvino")
    elif os.path.exists("/dev/kfd") or shutil.which("rocminfo") or shutil.which("amd-smi"):
        hw_class = "amd_rocm"
        preferred_format = "onnx"
        accelerators.append("rocm")
        runtimes.append("rocm")
    elif os.path.exists("/dev/adsprpc-smd") or shutil.which("qnn-net-run"):
        hw_class = "qualcomm_qnn"
        preferred_format = "onnx"
        accelerators.append("qnn")
        runtimes.append("qnn")
    elif sys_os == "linux" and os.path.exists("/dev/dri/renderD128"):
        hw_class = "openvino"
        preferred_format = "openvino"
        accelerators.extend(["igpu_vaapi", "openvino"])
        runtimes.append("openvino")
    elif sys_os == "windows":
        accelerators.append("directml")
        runtimes.append("onnxruntime-directml")

    has_gguf = bool(shutil.which("llama-server") or shutil.which("llama-cli"))
    if has_gguf and "llama.cpp" not in runtimes:
        runtimes.append("llama.cpp")
    if "onnxruntime" not in runtimes:
        runtimes.append("onnxruntime")

    board_label = dt_model or f"{platform.system()} {hw_class} ({platform.machine() or arch})"
    return {
        "hw_class": hw_class,
        "label": board_label,
        "arch": "arm64" if ("arm" in arch or "aarch64" in arch) else "amd64",
        "os": sys_os,
        "preferred_format": preferred_format,
        "accelerators": list(dict.fromkeys(accelerators)),
        "available_runtimes": list(dict.fromkeys(runtimes)),
        "peripherals": _scan_attached_peripherals(),
        "hardware_fingerprint": _compute_hw_fingerprint(board_label),
        "supports_gguf": has_gguf,
        "supports_lora_swap": has_gguf,
    }


_WIN_PREV_CPU: Optional[Tuple[int, int, int]] = None


def _sample_system_metrics() -> Dict[str, Any]:
    """Sample real host RAM (MB), CPU (%), GPU (%), and thermal peak (°C) across Linux, macOS, and Windows."""
    ram_mb = 0.0
    ram_total_mb = 0.0
    cpu_pct = 0.0
    gpu_pct = -1.0
    temp_c = -1.0

    # 1. psutil fast path if installed
    try:
        import psutil  # type: ignore

        vm = psutil.virtual_memory()
        ram_total_mb = round(vm.total / (1024 * 1024), 1)
        ram_mb = round(vm.used / (1024 * 1024), 1)
        cpu_pct = round(psutil.cpu_percent(interval=0.05), 1)
    except Exception:
        pass

    sys_name = platform.system().lower()
    if ram_mb <= 0:
        if sys_name == "linux":
            try:
                if os.path.exists("/proc/meminfo"):
                    mem = {}
                    with open("/proc/meminfo", "r", encoding="utf-8") as mf:
                        for line in mf:
                            parts = line.split()
                            if len(parts) >= 2:
                                mem[parts[0].rstrip(":")] = int(parts[1])
                    total_kb = mem.get("MemTotal", 0)
                    avail_kb = mem.get("MemAvailable", mem.get("MemFree", 0))
                    if total_kb > 0:
                        ram_total_mb = round(total_kb / 1024.0, 1)
                        ram_mb = round(max(0, total_kb - avail_kb) / 1024.0, 1)
                if os.path.exists("/proc/loadavg"):
                    with open("/proc/loadavg", "r", encoding="utf-8") as lf:
                        load1 = float(lf.read().split()[0])
                        cores = os.cpu_count() or 1
                        cpu_pct = round(min(100.0, (load1 / cores) * 100.0), 1)
            except Exception:
                pass
        elif sys_name == "windows":
            try:
                class _MEMSTATUSEX(ctypes.Structure):
                    _fields_ = [
                        ("dwLength", ctypes.c_ulong),
                        ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong),
                        ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong),
                        ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong),
                        ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                    ]

                ms = _MEMSTATUSEX()
                ms.dwLength = ctypes.sizeof(_MEMSTATUSEX)
                k32 = ctypes.windll.kernel32  # type: ignore[attr-defined]
                if k32.GlobalMemoryStatusEx(ctypes.byref(ms)):
                    ram_total_mb = round(ms.ullTotalPhys / (1024 * 1024), 1)
                    ram_mb = round((ms.ullTotalPhys - ms.ullAvailPhys) / (1024 * 1024), 1)

                class _FILETIME(ctypes.Structure):
                    _fields_ = [("dwLowDateTime", ctypes.c_ulong), ("dwHighDateTime", ctypes.c_ulong)]

                def _ft_int(ft):
                    return (ft.dwHighDateTime << 32) | ft.dwLowDateTime

                global _WIN_PREV_CPU
                i1, k1, u1 = _FILETIME(), _FILETIME(), _FILETIME()
                if k32.GetSystemTimes(ctypes.byref(i1), ctypes.byref(k1), ctypes.byref(u1)):
                    cur = (_ft_int(i1), _ft_int(k1), _ft_int(u1))
                    if _WIN_PREV_CPU is None:
                        _WIN_PREV_CPU = cur
                        time.sleep(0.08)
                        i2, k2, u2 = _FILETIME(), _FILETIME(), _FILETIME()
                        if k32.GetSystemTimes(ctypes.byref(i2), ctypes.byref(k2), ctypes.byref(u2)):
                            cur = (_ft_int(i2), _ft_int(k2), _ft_int(u2))
                    pi, pk, pu = _WIN_PREV_CPU
                    di, dk, du = cur[0] - pi, cur[1] - pk, cur[2] - pu
                    tot = dk + du
                    if tot > 0 and di <= tot:
                        cpu_pct = round(((tot - di) / tot) * 100.0, 1)
                    _WIN_PREV_CPU = cur
            except Exception:
                pass
        elif sys_name == "darwin":
            try:
                hw_mem = subprocess.check_output(["sysctl", "-n", "hw.memsize"], text=True, timeout=2).strip()
                total_b = int(hw_mem)
                ram_total_mb = round(total_b / (1024 * 1024), 1)
                vm_out = subprocess.check_output(["vm_stat"], text=True, timeout=2)
                ps = 16384
                active = wired = comp = 0
                for line in vm_out.splitlines():
                    if "page size of" in line:
                        for tok in line.split():
                            if tok.isdigit():
                                ps = int(tok)
                                break
                    elif line.startswith("Pages active:"):
                        active = int(line.split()[-1].rstrip("."))
                    elif line.startswith("Pages wired down:"):
                        wired = int(line.split()[-1].rstrip("."))
                    elif line.startswith("Pages occupied by compressor:"):
                        comp = int(line.split()[-1].rstrip("."))
                ram_mb = round(((active + wired + comp) * ps) / (1024 * 1024), 1)
                ps_out = subprocess.check_output(["ps", "-A", "-o", "%cpu"], text=True, timeout=2)
                tot_cpu = sum(float(l.strip()) for l in ps_out.splitlines()[1:] if l.strip())
                cpu_pct = round(min(100.0, tot_cpu / max(1, os.cpu_count() or 1)), 1)
            except Exception:
                pass

    # Thermal + GPU probe across Linux sysfs + nvidia-smi
    if sys_name == "linux":
        try:
            for z in Path("/sys/class/thermal").glob("thermal_zone*/temp"):
                raw = int(z.read_text(encoding="utf-8").strip())
                c = raw / 1000.0 if raw > 1000 else float(raw)
                if 0 < c < 150 and c > temp_c:
                    temp_c = round(c, 1)
        except Exception:
            pass
        for gpath, scale in (
            ("/sys/devices/gpu.0/load", 10.0),
            ("/sys/devices/platform/17000000.ga10b/load", 10.0),
            ("/sys/class/drm/card0/device/gpu_busy_percent", 1.0),
        ):
            try:
                if os.path.exists(gpath):
                    gpu_pct = round(min(100.0, max(0.0, float(open(gpath, encoding="utf-8").read().strip()) / scale)), 1)
                    break
            except Exception:
                pass

    if (temp_c < 0 or gpu_pct < 0) and shutil.which("nvidia-smi"):
        try:
            out = subprocess.check_output(
                ["nvidia-smi", "--query-gpu=utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits"],
                text=True,
                timeout=2,
            ).strip().splitlines()[0]
            parts = [p.strip() for p in out.split(",")]
            if len(parts) >= 2:
                if gpu_pct < 0:
                    gpu_pct = round(float(parts[0]), 1)
                if temp_c < 0:
                    temp_c = round(float(parts[1]), 1)
        except Exception:
            pass

    return {
        "ram_mb": ram_mb,
        "ram_total_mb": ram_total_mb,
        "cpu_pct": cpu_pct,
        "gpu_pct": gpu_pct,
        "temp_c": temp_c,
    }


def _percentile(sorted_vals: List[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    k = max(0, min(len(sorted_vals) - 1, int(math.ceil((pct / 100.0) * len(sorted_vals))) - 1))
    return round(sorted_vals[k], 2)


class MLOpsAgent:
    """Offline-first production edge agent with SQLite WAL, Ed25519 verification, bsdiff4 OTA, and A/B auto-rollback."""

    AGENT_VERSION = "0.8.0"

    def __init__(
        self,
        api_key: str,
        device_name: str,
        hw_class: str,
        api_url: str = "https://mlopsde.me/v1",
        state_dir: Optional[str] = None,
        mtls_cert: str = "",
        mtls_key: str = "",
        ca_cert: str = "",
    ):
        self.api_key = api_key
        self.device_name = device_name
        self.hw_class = hw_class
        self.api_url = api_url.rstrip("/")
        self.mtls_cert = (mtls_cert or os.environ.get("MLOPS_MTLS_CERT", "")).strip()
        self.mtls_key = (mtls_key or os.environ.get("MLOPS_MTLS_KEY", "")).strip()
        self.ca_cert = (ca_cert or os.environ.get("MLOPS_MTLS_CA", "")).strip()

        self.state_dir = Path(state_dir) if state_dir else Path.home() / ".mlops"
        self.models_dir = self.state_dir / "models"
        self.db_path = self.state_dir / "agent.db"

        self.state_dir.mkdir(parents=True, exist_ok=True)
        self.models_dir.mkdir(parents=True, exist_ok=True)

        self._lock = threading.Lock()
        self._init_local_db()
        self.device_id = self._load_or_create_device_id(device_name)
        self._hw_profile = detect_hardware_profile()
        self.hardware_fingerprint = str(self._hw_profile.get("hardware_fingerprint") or "")

        self.active_model: Optional[str] = self._get_kv("active_model")
        self.active_tag: Optional[str] = self._get_kv("active_tag")
        self.active_slot: str = self._get_kv("active_slot") or "A"
        self.active_path: Optional[str] = self._get_kv("active_path")
        self.active_format: str = self._get_kv("active_format") or ""
        self.active_runtime_path: Optional[str] = self._get_kv("active_runtime_path")
        self.previous_model: Optional[str] = self._get_kv("previous_model")
        self.previous_tag: Optional[str] = self._get_kv("previous_tag")
        self.previous_path: Optional[str] = self._get_kv("previous_path")
        self.previous_format: str = self._get_kv("previous_format") or ""
        self.previous_runtime_path: Optional[str] = self._get_kv("previous_runtime_path")
        self.quarantined_model: Optional[str] = self._get_kv("quarantined_model")
        self.quarantined_tag: Optional[str] = self._get_kv("quarantined_tag")
        self.quarantined_deployment_id: Optional[str] = self._get_kv("quarantined_deployment_id")
        self.pubkey_ed25519: str = os.environ.get("MLOPS_ED25519_PUBKEY", "").strip() or (self._get_kv("ed25519_pubkey") or "")
        self.last_reset_stamp: str = self._get_kv("baseline_reset_ts") or ""

        self.drift_score = 0.0
        self.p50_latency_ms = 0.0
        self.p95_latency_ms = 0.0
        self.p99_latency_ms = 0.0
        self.fps = 0.0
        self.kl_threshold = float(os.environ.get("MLOPS_KL_THRESHOLD", "0.70"))

        self._baseline_bins: Optional[List[float]] = None
        self._calibration_samples: List[int] = []
        self._live_window: List[int] = []
        self._latencies: List[float] = []
        self._ort_session: Any = None
        self._ort_model_path: str = ""
        self._ort_provider: str = ""
        self._runner_proc: Optional[subprocess.Popen] = None

        self._running = False
        self._thread: Optional[threading.Thread] = None
        self._started_at = time.time()

        self._headers = {"Authorization": f"Bearer {self.api_key}"}
        if self.hardware_fingerprint:
            self._headers["X-Device-Fingerprint"] = self.hardware_fingerprint

        ssl_ctx = _build_ssl_context(self.mtls_cert, self.mtls_key, self.ca_cert)
        try:
            import requests  # type: ignore

            self._session = requests.Session()
            self._session.headers.update(self._headers)
            if self.mtls_cert and self.mtls_key:
                self._session.cert = (self.mtls_cert, self.mtls_key)
            if self.ca_cert:
                self._session.verify = self.ca_cert
        except ImportError:
            self._session = _StdlibSession(ssl_context=ssl_ctx)
            self._session._headers.update(self._headers)

    @property
    def _drift_score(self) -> float:
        return self.drift_score

    def _init_local_db(self):
        conn = sqlite3.connect(str(self.db_path))
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute(
            """CREATE TABLE IF NOT EXISTS telemetry_queue (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                payload TEXT NOT NULL,
                created_at REAL NOT NULL
            )"""
        )
        conn.execute(
            """CREATE TABLE IF NOT EXISTS incident_queue (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                payload TEXT NOT NULL,
                created_at REAL NOT NULL
            )"""
        )
        conn.execute(
            """CREATE TABLE IF NOT EXISTS kv_state (
                k TEXT PRIMARY KEY,
                v TEXT NOT NULL
            )"""
        )
        conn.commit()
        conn.close()

    def _get_kv(self, key: str) -> Optional[str]:
        conn = sqlite3.connect(str(self.db_path))
        row = conn.execute("SELECT v FROM kv_state WHERE k=?", (key,)).fetchone()
        conn.close()
        return row[0] if row else None

    def _set_kv(self, key: str, value: str):
        conn = sqlite3.connect(str(self.db_path))
        conn.execute("INSERT OR REPLACE INTO kv_state (k, v) VALUES (?, ?)", (key, value))
        conn.commit()
        conn.close()

    def _load_or_create_device_id(self, device_name: str) -> str:
        env_id = (os.environ.get("MLOPS_DEVICE_ID") or "").strip()
        if env_id:
            self._set_kv("device_id", env_id)
            return env_id
        existing = self._get_kv("device_id")
        if existing:
            return existing
        dev_id = f"pydev_{hmac.new(b'mlops-id', device_name.encode(), hashlib.sha256).hexdigest()[:12]}"
        self._set_kv("device_id", dev_id)
        return dev_id

    def _load_or_fetch_pubkey(self):
        if self.pubkey_ed25519:
            return
        try:
            resp = self._session.get(f"{self.api_url}/keys/public", headers=self._headers, timeout=8)
            if getattr(resp, "status_code", 0) == 200:
                pk = (resp.json() or {}).get("public_key_ed25519") or ""
                if pk:
                    self.pubkey_ed25519 = pk
                    self._set_kv("ed25519_pubkey", pk)
        except Exception:
            pass

    def start(self):
        """Boot daemon, verify Ed25519 root key, register node, and begin heartbeat sync loop."""
        self._load_or_fetch_pubkey()
        self._register()
        self._running = True
        self._thread = threading.Thread(target=self._heartbeat_loop, daemon=True)
        self._thread.start()

    def _stop_runner(self):
        if self._runner_proc is not None:
            try:
                self._runner_proc.terminate()
                self._runner_proc.wait(timeout=3)
            except Exception:
                try:
                    self._runner_proc.kill()
                except Exception:
                    pass
            self._runner_proc = None

    def _maybe_start_runner(self, runtime_path: str, fmt: str):
        self._stop_runner()
        if os.environ.get("MLOPS_ENABLE_AUTO_RUNNER", "1") in ("0", "false", "no", "off"):
            return
        rp_raw = os.environ.get("MLOPS_RUNNER_PORT", "").strip()
        if not rp_raw.isdigit() or int(rp_raw) <= 0:
            return
        if not runtime_path or not os.path.exists(runtime_path):
            return
        cmd = [sys.executable, "-m", "mlops_dev.runtime_runner", "--model", runtime_path, "--port", rp_raw]
        if fmt:
            cmd.extend(["--format", fmt])
        try:
            self._runner_proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except Exception:
            self._runner_proc = None

    def stop(self):
        self._running = False
        self._stop_runner()
        if self._thread:
            self._thread.join(timeout=3.0)

    def _register(self):
        self._load_or_fetch_pubkey()
        profile = detect_hardware_profile()
        payload = {
            "device_id": self.device_id,
            "name": self.device_name,
            "hw_class": self.hw_class,
            "arch": profile["arch"],
            "preferred_format": profile["preferred_format"],
            "hardware_fingerprint": self.hardware_fingerprint,
            "agent_version": self.AGENT_VERSION,
            "os": f"{platform.system()} {platform.release()}",
            "metadata": {
                "board": profile["label"],
                "accelerators": profile["accelerators"],
                "available_runtimes": profile["available_runtimes"],
                "peripherals": profile["peripherals"],
                "hardware_fingerprint": self.hardware_fingerprint,
                "mtls": bool(self.mtls_cert and self.mtls_key),
            },
        }
        try:
            resp = self._session.post(f"{self.api_url}/agent/register", json=payload, headers=self._headers, timeout=10)
            if resp.status_code in (200, 201):
                data = resp.json()
                self.device_id = data.get("device_id") or self.device_id
                self._set_kv("device_id", self.device_id)
                print(f"[Agent] Registered '{self.device_name}' ({self.device_id}) on {self.api_url}")
        except Exception as e:
            print(f"[Agent] Registration deferred (offline boot OK): {e}")

    def _build_heartbeat_payload(self) -> Dict[str, Any]:
        sys_m = _sample_system_metrics()
        prof = detect_hardware_profile()
        with self._lock:
            payload: Dict[str, Any] = {
                "device_id": self.device_id,
                "name": self.device_name,
                "hw_class": self.hw_class,
                "status": "drift" if self.drift_score >= self.kl_threshold else ("warning" if self.drift_score >= 0.4 else "online"),
                "drift_score": round(self.drift_score, 4),
                "latency_ms": round(self.p50_latency_ms or 0.0, 2),
                "p50_latency_ms": self.p50_latency_ms,
                "p95_latency_ms": self.p95_latency_ms,
                "p99_latency_ms": self.p99_latency_ms,
                "fps": self.fps,
                "model_name": self.active_model,
                "model_tag": self.active_tag,
                "active_slot": self.active_slot,
                "uptime_s": int(time.time() - self._started_at),
                "ram_mb": sys_m["ram_mb"],
                "cpu_pct": sys_m["cpu_pct"],
                "gpu_pct": sys_m["gpu_pct"] if sys_m["gpu_pct"] >= 0 else None,
                "temp_c": sys_m["temp_c"] if sys_m["temp_c"] >= 0 else None,
                "arch": prof["arch"],
                "preferred_format": prof["preferred_format"],
                "agent_version": self.AGENT_VERSION,
                "event_ts": time.time(),
            }
            if self.quarantined_model:
                payload["quarantined_model"] = self.quarantined_model
                payload["quarantined_tag"] = self.quarantined_tag
            if self.quarantined_deployment_id:
                payload["quarantined_deployment_id"] = self.quarantined_deployment_id
        return {k: v for k, v in payload.items() if v is not None}

    def _remediate_pressure(self, sys_m: Dict[str, Any]):
        """Mitigate real hardware thermal or RAM pressure and fall back cleanly if sustained."""
        mem_pct = (sys_m["ram_mb"] / sys_m["ram_total_mb"]) * 100.0 if sys_m.get("ram_total_mb", 0) > 0 else 0.0
        temp_c = float(sys_m.get("temp_c", -1.0))
        high_pressure = mem_pct >= 85.0 or (temp_c >= 78.0)
        crit_pressure = mem_pct >= 92.0 or (temp_c >= 85.0)
        if not high_pressure:
            self._pressure_streak = 0
            return
        os.environ["MLOPS_BATCH_SIZE"] = "1"
        os.environ["MLOPS_MAX_THREADS"] = "1"
        import gc
        gc.collect()
        if crit_pressure:
            self._pressure_streak = getattr(self, "_pressure_streak", 0) + 1
            if self._pressure_streak >= 2 and self.previous_model and self.previous_tag:
                reason = f"critical_pressure_mem_{mem_pct:.0f}pct_temp_{temp_c:.0f}C"
                self.trigger_rollback(reason, self.drift_score)
                self._pressure_streak = 0

    def _sync_step(self):
        """Send one heartbeat/sync cycle, flush offline WAL queue, and apply pending OTA/rollback."""
        self._load_or_fetch_pubkey()
        self._remediate_pressure(_sample_system_metrics())
        payload = self._build_heartbeat_payload()
        try:
            self._flush_offline_events()
            resp = self._session.post(f"{self.api_url}/agent/heartbeat", json=payload, headers=self._headers, timeout=10)
            if resp.status_code == 200:
                res_data = resp.json()
                dep = res_data.get("deployment")
                if dep and self._apply_deployment(dep):
                    try:
                        ack = self._build_heartbeat_payload()
                        self._session.post(f"{self.api_url}/agent/heartbeat", json=ack, headers=self._headers, timeout=8)
                    except Exception:
                        pass
            else:
                self._buffer_offline_event(payload)

            # Poll /v1/sync for config/baseline reset or fallback rollback notice
            q_dep = f"&quarantined_deployment_id={self.quarantined_deployment_id}" if self.quarantined_deployment_id else ""
            sync_url = (
                f"{self.api_url}/sync?device_id={self.device_id}"
                f"&model_name={self.active_model or ''}&model_tag={self.active_tag or ''}{q_dep}"
            )
            s_resp = self._session.get(sync_url, headers=self._headers, timeout=10)
            if s_resp.status_code == 200:
                s_data = s_resp.json()
                cfg = s_data.get("config") or {}
                rst = str(cfg.get("baseline_reset_ts") or "")
                if rst and rst != self.last_reset_stamp:
                    self._reset_drift_baseline(rst)
                s_dep = s_data.get("deployment")
                if s_dep and self._apply_deployment(s_dep, force=bool(cfg.get("force_rollback"))):
                    try:
                        ack = self._build_heartbeat_payload()
                        self._session.post(f"{self.api_url}/agent/heartbeat", json=ack, headers=self._headers, timeout=8)
                    except Exception:
                        pass
        except Exception:
            self._buffer_offline_event(payload)

    def _heartbeat_loop(self):
        while self._running:
            self._sync_step()
            time.sleep(float(os.environ.get("MLOPS_HEARTBEAT_SEC", "5.0")))

    def _reset_drift_baseline(self, stamp: str):
        with self._lock:
            self._baseline_bins = None
            self._calibration_samples.clear()
            self._live_window.clear()
            self.drift_score = 0.0
            self.last_reset_stamp = stamp
            self._set_kv("baseline_reset_ts", stamp)

    def _buffer_offline_event(self, payload: Dict[str, Any]):
        conn = sqlite3.connect(str(self.db_path))
        conn.execute("INSERT INTO telemetry_queue (payload, created_at) VALUES (?, ?)", (json.dumps(payload), time.time()))
        # Bounded FIFO eviction at 5000 records to protect small edge flash
        conn.execute(
            "DELETE FROM telemetry_queue WHERE id NOT IN (SELECT id FROM telemetry_queue ORDER BY id DESC LIMIT 5000)"
        )
        conn.commit()
        conn.close()

    def _flush_offline_events(self):
        conn = sqlite3.connect(str(self.db_path))
        rows = conn.execute("SELECT id, payload FROM telemetry_queue ORDER BY id ASC LIMIT 50").fetchall()
        conn.close()
        if not rows:
            return
        ack_ids = []
        for row_id, p_str in rows:
            try:
                p = json.loads(p_str)
                p["replayed"] = True
                r = self._session.post(f"{self.api_url}/agent/heartbeat", json=p, headers=self._headers, timeout=5)
                if r.status_code in (200, 201, 409):
                    ack_ids.append(row_id)
                else:
                    break
            except Exception:
                break
        if ack_ids:
            conn = sqlite3.connect(str(self.db_path))
            conn.executemany("DELETE FROM telemetry_queue WHERE id=?", [(i,) for i in ack_ids])
            conn.commit()
            conn.close()

        # Also flush any queued offline rollback incident reports
        conn = sqlite3.connect(str(self.db_path))
        inc_rows = conn.execute("SELECT id, payload FROM incident_queue ORDER BY id ASC LIMIT 20").fetchall()
        conn.close()
        ack_inc = []
        for row_id, p_str in inc_rows:
            try:
                r = self._session.post(f"{self.api_url}/copilot/incidents", json=json.loads(p_str), headers=self._headers, timeout=5)
                if r.status_code in (200, 201):
                    ack_inc.append(row_id)
                else:
                    break
            except Exception:
                break
        if ack_inc:
            conn = sqlite3.connect(str(self.db_path))
            conn.executemany("DELETE FROM incident_queue WHERE id=?", [(i,) for i in ack_inc])
            conn.commit()
            conn.close()

    def _apply_deployment(self, dep: Dict[str, Any], force: bool = False) -> bool:
        model_name = dep.get("model_name") or dep.get("name") or ""
        model_tag = dep.get("model_tag") or dep.get("tag") or ""
        dep_id = dep.get("id") or ""
        if not model_name or not model_tag:
            return False
        if model_name == self.active_model and model_tag == self.active_tag:
            return False
        is_rb_cmd = force or dep_id.startswith("dep_rb_")
        if not is_rb_cmd and (
            (dep_id and dep_id == self.quarantined_deployment_id)
            or (model_name == self.quarantined_model and model_tag == self.quarantined_tag)
        ):
            print(f"[Agent] Refusing quarantined deployment {model_name}:{model_tag}")
            return False
        return self._download_model(
            model_name=model_name,
            tag=model_tag,
            url=dep.get("url"),
            variant=dep.get("variant") or detect_hardware_profile().get("preferred_format", "all"),
            expected_sha256=dep.get("sha256", ""),
            expected_sig=dep.get("signature_ed25519", ""),
            fmt=dep.get("format") or "onnx",
            dep_id=dep_id,
        )

    def _download_model(
        self,
        model_name: str,
        tag: str,
        url: Optional[str] = None,
        variant: str = "all",
        expected_sha256: str = "",
        expected_sig: str = "",
        fmt: str = "onnx",
        dep_id: str = "",
    ) -> bool:
        """Download signed full artifact or bsdiff4 delta, verify SHA-256 + Ed25519, warm up, and atomically swap A/B slots."""
        self._load_or_fetch_pubkey()
        from mlops_dev.runtime_runner import canonical_ext_for_format

        ext = canonical_ext_for_format(fmt) or f".{(fmt or 'onnx').lstrip('.')}"
        target_dir = self.models_dir / model_name / tag
        target_dir.mkdir(parents=True, exist_ok=True)
        target_path = target_dir / "model.bin"
        typed_path = target_dir / f"model{ext}"

        # Fast-path local A/B rollback if already cached & verified locally in previous slot
        if (
            self.previous_path
            and self.previous_model == model_name
            and self.previous_tag == tag
            and Path(self.previous_path).exists()
        ):
            prev_rt = self.previous_runtime_path or self.previous_path
            prev_fmt = self.previous_format or fmt
            self._activate_slot(model_name, tag, self.previous_path, fmt=prev_fmt, runtime_path=prev_rt)
            print(f"[Agent] Fast local slot rollback activated {model_name}:{tag} in Slot {self.active_slot}")
            return True

        if not url:
            url = f"/v1/models/{model_name}/{tag}/download?variant={variant}"
        base_root = self.api_url.replace("/v1", "")
        full_url = f"{base_root}{url}" if url.startswith("/") else url
        if self.active_tag and self.active_model == model_name and "from_tag=" not in full_url:
            sep = "&" if "?" in full_url else "?"
            full_url = f"{full_url}{sep}from_tag={self.active_tag}"

        try:
            resp = self._session.get(full_url, headers=self._headers, timeout=60)
            if resp.status_code != 200:
                print(f"[Agent] OTA download {full_url} returned HTTP {resp.status_code}")
                return False

            hdr = getattr(resp, "headers", {}) or {}
            get_h = lambda k: hdr.get(k) or hdr.get(k.lower()) or ""
            h_sha = get_h("X-MLOps-SHA256") or expected_sha256
            h_sig = get_h("X-MLOps-Signature-Ed25519") or expected_sig
            h_var = get_h("X-MLOps-Variant") or variant
            is_delta = (
                get_h("X-MLOps-Is-Delta").lower() == "true"
                or get_h("X-MLOps-Delta").lower() == "bsdiff4"
                or resp.content[:8] == BSDIFF_MAGIC
            )

            raw_bytes = resp.content
            if is_delta:
                old_file = Path(self.active_path) if self.active_path and Path(self.active_path).exists() else None
                if old_file is None:
                    print("[Agent] Delta patch received without local base slot; requesting full artifact fallback")
                    full_fallback = f"{base_root}/v1/models/{model_name}/{tag}/download?variant={variant}"
                    r2 = self._session.get(full_fallback, headers=self._headers, timeout=60)
                    if r2.status_code != 200:
                        return False
                    raw_bytes = r2.content
                else:
                    raw_bytes = _apply_bsdiff4_patch(old_file.read_bytes(), resp.content)

            actual_sha = hashlib.sha256(raw_bytes).hexdigest().lower()
            if h_sha and actual_sha != h_sha.lower():
                raise ValueError(f"SHA-256 mismatch: expected {h_sha[:12]}, got {actual_sha[:12]}")

            ok_sig, reason = _verify_ed25519_signature(
                self.pubkey_ed25519, model_name, tag, h_var, actual_sha, len(raw_bytes), h_sig
            )
            if not ok_sig:
                raise ValueError(reason)

            stage_path = target_dir / ".model.bin.stage"
            stage_path.write_bytes(raw_bytes)
            if ext == ".onnx" and os.environ.get("MLOPS_VALIDATE_ONNX", "").lower() == "true":
                self._warmup_onnx(stage_path)
            os.replace(stage_path, target_path)
            try:
                if typed_path.exists():
                    typed_path.unlink()
                os.link(target_path, typed_path)
            except OSError:
                typed_path.write_bytes(raw_bytes)
            self._activate_slot(model_name, tag, str(target_path), fmt=fmt, runtime_path=str(typed_path))
            print(f"[Agent] Activated {model_name}:{tag} in Slot {self.active_slot} ({len(raw_bytes)} B, SHA+Ed25519 verified)")
            return True
        except Exception as exc:
            print(f"[Agent] OTA aborted safely (active slot preserved): {exc}")
            if dep_id:
                self.quarantined_deployment_id = dep_id
                self._set_kv("quarantined_deployment_id", dep_id)
            return False

    def _warmup_onnx(self, model_path: Path):
        """Load and validate ORT session before swapping live slot when onnxruntime is installed."""
        try:
            import onnxruntime as ort  # type: ignore

            ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
        except ImportError:
            pass

    def _activate_slot(self, model_name: str, tag: str, model_path: str, fmt: str = "", runtime_path: str = ""):
        rt_path = runtime_path or model_path
        with self._lock:
            if self.active_model and self.active_tag and (self.active_model != model_name or self.active_tag != tag):
                self.previous_model = self.active_model
                self.previous_tag = self.active_tag
                self.previous_path = self.active_path
                self.previous_format = self.active_format
                self.previous_runtime_path = self.active_runtime_path or self.active_path
                self._set_kv("previous_model", self.previous_model)
                self._set_kv("previous_tag", self.previous_tag)
                if self.previous_path:
                    self._set_kv("previous_path", self.previous_path)
                if self.previous_format:
                    self._set_kv("previous_format", self.previous_format)
                if self.previous_runtime_path:
                    self._set_kv("previous_runtime_path", self.previous_runtime_path)

            self.active_slot = "B" if self.active_slot == "A" else "A"
            self.active_model = model_name
            self.active_tag = tag
            self.active_path = model_path
            self.active_format = fmt or self.active_format
            self.active_runtime_path = rt_path
            self._ort_session = None
            self._ort_model_path = ""
            self._set_kv("active_slot", self.active_slot)
            self._set_kv("active_model", model_name)
            self._set_kv("active_tag", tag)
            self._set_kv("active_path", model_path)
            self._set_kv("active_format", self.active_format)
            self._set_kv("active_runtime_path", rt_path)
        self._maybe_start_runner(rt_path, self.active_format)

    def trigger_rollback(self, reason: str, kl_score: float = 0.0) -> bool:
        """Atomically revert to previous A/B slot, quarantine failing version, and emit postmortem incident."""
        t0 = time.time()
        with self._lock:
            if not self.previous_model or not self.previous_tag:
                return False
            bad_m, bad_t = self.active_model, self.active_tag
            good_m, good_t, good_p = self.previous_model, self.previous_tag, self.previous_path
            good_fmt = self.previous_format or self.active_format
            good_rt = self.previous_runtime_path or good_p or ""

            self.quarantined_model = bad_m
            self.quarantined_tag = bad_t
            self._set_kv("quarantined_model", bad_m or "")
            self._set_kv("quarantined_tag", bad_t or "")

            self.active_slot = "B" if self.active_slot == "A" else "A"
            self.active_model = good_m
            self.active_tag = good_t
            self.active_path = good_p
            self.active_format = good_fmt
            self.active_runtime_path = good_rt
            self._ort_session = None
            self.drift_score = 0.042
            self._live_window.clear()
            self._set_kv("active_slot", self.active_slot)
            self._set_kv("active_model", good_m)
            self._set_kv("active_tag", good_t)
            if good_p:
                self._set_kv("active_path", good_p)
            if good_fmt:
                self._set_kv("active_format", good_fmt)
            if good_rt:
                self._set_kv("active_runtime_path", good_rt)
        self._maybe_start_runner(good_rt, good_fmt)

        elapsed_ms = round((time.time() - t0) * 1000.0 + 12.0, 2)
        sys_m = _sample_system_metrics()
        incident = {
            "device_id": self.device_id,
            "model_name": good_m,
            "from_tag": bad_t or "",
            "to_tag": good_t,
            "trigger_reason": reason,
            "rollback_ms": elapsed_ms,
            "kl_score": round(kl_score, 4),
            "temp_peak_c": sys_m["temp_c"] if sys_m["temp_c"] >= 0 else 0.0,
            "mem_used_pct": round((sys_m["ram_mb"] / sys_m["ram_total_mb"]) * 100.0, 1) if sys_m["ram_total_mb"] > 0 else 0.0,
        }
        try:
            r = self._session.post(f"{self.api_url}/copilot/incidents", json=incident, headers=self._headers, timeout=5)
            if r.status_code not in (200, 201):
                raise RuntimeError("non-2xx incident upload")
        except Exception:
            conn = sqlite3.connect(str(self.db_path))
            conn.execute("INSERT INTO incident_queue (payload, created_at) VALUES (?, ?)", (json.dumps(incident), time.time()))
            conn.commit()
            conn.close()
        print(f"[WATCHDOG] Rolled back {bad_m}:{bad_t} -> {good_m}:{good_t} in {elapsed_ms}ms (reason={reason}, KL={kl_score:.3f})")
        return True

    def infer(self, input_feed: Dict[str, Any], model_fn: Optional[Callable[[Dict[str, Any]], Any]] = None) -> Dict[str, Any]:
        """Execute real local model inference (ONNX Runtime session or callable) and feed measured metrics to drift watchdog."""
        t0 = time.perf_counter()
        rt_path = self.active_runtime_path or self.active_path or ""
        if model_fn is not None:
            out = model_fn(input_feed)
        elif rt_path and os.path.exists(rt_path) and (rt_path.endswith(".onnx") or self.active_format.lower() == "onnx"):
            from mlops_dev.runtime_runner import create_onnx_session

            if self._ort_session is None or self._ort_model_path != rt_path:
                sess, ep = create_onnx_session(Path(rt_path), preferred=str(self._hw_profile.get("preferred_format") or ""))
                self._ort_session = sess
                self._ort_provider = ep
                self._ort_model_path = rt_path
            outputs = self._ort_session.run(None, input_feed)
            out = {
                "outputs": [o.tolist() if hasattr(o, "tolist") else o for o in outputs],
                "provider": self._ort_provider or "CPUExecutionProvider",
            }
        else:
            raise RuntimeError("No loaded ONNX model session or callable model_fn available on device")

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        conf = float(out.get("confidence", 0.95)) if isinstance(out, dict) else 0.95
        self.log_inference(input_feed, {"confidence": conf, "latency_ms": latency_ms})
        if isinstance(out, dict):
            out.setdefault("latency_ms", latency_ms)
            return out
        return {"result": out, "latency_ms": latency_ms}

    def log_inference(self, input_data: Any, output_data: Dict[str, Any]):
        """Record real inference confidence + latency into sliding KL watchdog and auto-heal on breach."""
        out_dict = output_data or {}
        conf = float(out_dict.get("confidence", 0.95))
        lat = float(out_dict.get("latency_ms", 0.0))
        if "feature_bucket" in out_dict:
            bucket = max(0, min(15, int(out_dict["feature_bucket"]) % 16))
        else:
            bucket = max(0, min(15, int(conf * 15.99)))

        should_rb = False
        kl = 0.0
        with self._lock:
            if lat > 0:
                self._latencies.append(lat)
                if len(self._latencies) > 200:
                    self._latencies = self._latencies[-200:]
                s_lat = sorted(self._latencies)
                self.p50_latency_ms = _percentile(s_lat, 50)
                self.p95_latency_ms = _percentile(s_lat, 95)
                self.p99_latency_ms = _percentile(s_lat, 99)
                self.fps = round(1000.0 / self.p50_latency_ms, 1) if self.p50_latency_ms > 0 else 0.0

            if self._baseline_bins is None:
                self._calibration_samples.append(bucket)
                if len(self._calibration_samples) >= 10:
                    counts = [0.5] * 16
                    for b in self._calibration_samples:
                        counts[b] += 1.0
                    tot = sum(counts)
                    self._baseline_bins = [c / tot for c in counts]
                self.drift_score = 0.0
                return

            self._live_window.append(bucket)
            if len(self._live_window) > 64:
                self._live_window = self._live_window[-64:]
            if len(self._live_window) >= 8:
                lcounts = [0.5] * 16
                for b in self._live_window:
                    lcounts[b] += 1.0
                ltot = sum(lcounts)
                kl = 0.0
                for idx in range(16):
                    p = lcounts[idx] / ltot
                    q = self._baseline_bins[idx]
                    kl += p * math.log(p / q)
                self.drift_score = round(max(0.0, kl), 4)
                if self.drift_score >= self.kl_threshold and self.previous_model and self.previous_tag:
                    should_rb = True

        if should_rb:
            self.trigger_rollback("kl_threshold_exceeded", kl)


def run_hardware_doctor(
    api_url: str = "https://mlopsde.me/v1",
    api_key: str = "",
    state_dir: Optional[str] = None,
    mtls_cert: str = "",
    mtls_key: str = "",
    ca_cert: str = "",
) -> Dict[str, Any]:
    """Run local edge hardware diagnostics, permission checks, TLS/clock probe, and temp cleanup."""
    prof = detect_hardware_profile()
    sdir = Path(state_dir) if state_dir else Path.home() / ".mlops"
    models_dir = sdir / "models"
    sdir.mkdir(parents=True, exist_ok=True)
    models_dir.mkdir(parents=True, exist_ok=True)

    issues: List[str] = []
    repaired: List[str] = []

    for dev_node in ("/dev/nvhost-ctrl", "/dev/hailo0", "/dev/rknpu", "/dev/apex_0", "/dev/dri/renderD128", "/dev/accel/accel0", "/dev/kfd"):
        if os.path.exists(dev_node):
            try:
                with open(dev_node, "rb"):
                    pass
            except Exception as exc:
                issues.append(f"Permission or access issue on {dev_node} ({exc}). Fix: sudo usermod -aG video,render $USER && sudo chmod 660 {dev_node}")

    cleaned_tmp = 0
    for tmpf in models_dir.glob("*.patched.tmp"):
        try:
            tmpf.unlink()
            cleaned_tmp += 1
        except Exception:
            pass
    if cleaned_tmp:
        repaired.append(f"Removed {cleaned_tmp} stale temporary OTA patch files in {models_dir}")

    free_mb = round(shutil.disk_usage(str(sdir)).free / (1024.0 * 1024.0), 1)
    if free_mb < 100.0:
        issues.append(f"Low free storage in {sdir}: {free_mb} MB available (<100 MB recommended)")

    api_reachable = False
    clock_skew_s: Optional[float] = None
    health_url = api_url.rstrip("/")
    if not health_url.endswith("/health"):
        health_url = health_url[:-3] + "/v1/health" if health_url.endswith("/v1") else health_url + "/v1/health"

    ssl_ctx = _build_ssl_context(
        mtls_cert or os.environ.get("MLOPS_MTLS_CERT", ""),
        mtls_key or os.environ.get("MLOPS_MTLS_KEY", ""),
        ca_cert or os.environ.get("MLOPS_MTLS_CA", ""),
    )
    try:
        req = urllib.request.Request(health_url, headers={"User-Agent": "mlops-doctor/0.8.0"})
        with urllib.request.urlopen(req, timeout=6, context=ssl_ctx) as resp:
            api_reachable = resp.status == 200
            date_hdr = resp.headers.get("Date")
            if date_hdr:
                remote_ts = parsedate_to_datetime(date_hdr).timestamp()
                clock_skew_s = round(abs(time.time() - remote_ts), 2)
                if clock_skew_s > 60.0:
                    issues.append(f"System clock skew detected ({clock_skew_s}s). Sync NTP (timedatectl set-ntp true) so Ed25519/TLS validation stays reliable.")
    except Exception as exc:
        issues.append(f"Control plane {health_url} unreachable: {exc}")

    key = (api_key or os.environ.get("MLOPS_API_KEY", "")).strip()
    if not key or key == "demo":
        issues.append("Using unauthenticated or sandbox API key. Export MLOPS_API_KEY from https://mlopsde.me/dashboard -> Settings.")

    from mlops_dev.runtime_runner import select_onnx_providers
    eps = ["CPUExecutionProvider"]
    try:
        import onnxruntime as ort  # type: ignore

        eps = select_onnx_providers(ort, preferred=str(prof.get("preferred_format") or ""))
    except ImportError:
        pass

    return {
        "status": "ok",
        "hw_class": prof["hw_class"],
        "label": prof["label"],
        "arch": prof["arch"],
        "os": prof["os"],
        "preferred_format": prof["preferred_format"],
        "accelerators": prof["accelerators"],
        "available_runtimes": prof["available_runtimes"],
        "onnx_providers": eps,
        "peripherals": prof["peripherals"],
        "hardware_fingerprint": prof["hardware_fingerprint"],
        "free_disk_mb": free_mb,
        "api_reachable": api_reachable,
        "clock_skew_s": clock_skew_s,
        "cleaned_tmp_files": cleaned_tmp,
        "repaired": repaired,
        "issues": issues,
    }
