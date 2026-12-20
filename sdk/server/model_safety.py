"""Domain 7: Malicious ONNX/pickle input validator & sandboxed compiler runner specification.

Pure stdlib implementation (no onnx/torch wheel required on Vercel serverless).
NEVER invokes pickle.load() — uses static pickletools opcode inspection only.
"""

from __future__ import annotations

import io
import pickletools
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

UNSAFE_SERIALIZATION_EXTENSIONS = frozenset({".pkl", ".pickle", ".joblib", ".dill", ".cpickle"})

SAFE_MODEL_EXTENSIONS = frozenset({
    ".onnx", ".tflite", ".engine", ".trt", ".plan", ".trtllm",
    ".pt", ".pth", ".h5", ".bin", ".safetensors", ".rknn", ".hef",
    ".blob", ".xml", ".mlpackage", ".mlmodel", ".torchscript",
    ".gguf", ".mlc", ".lora",
})

# Dangerous module/global prefixes blocked inside any embedded pickle stream (e.g., .pt/.pth archives)
_FORBIDDEN_PICKLE_MODULES = frozenset({
    "os", "posix", "nt", "subprocess", "commands", "pty", "shutil",
    "socket", "urllib", "http", "ctypes", "webbrowser", "marshal",
    "runpy", "importlib", "code", "codeop", "sys", "pathlib",
})
_FORBIDDEN_PICKLE_NAMES = frozenset({
    "system", "popen", "exec", "eval", "compile", "__import__",
    "Popen", "check_output", "check_call", "run", "getattr", "setattr",
    "open", "execfile", "fork", "spawn", "remove", "unlink", "rmtree",
})

# Unsafe custom/scripted ONNX operators that can execute arbitrary code inside vendor runtimes
_FORBIDDEN_ONNX_OPS = (
    b"PythonOp",
    b"PyFunc",
    b"ShellOp",
    b"ExecOp",
    b"ScriptOp",
    b"__import__",
    b"subprocess",
    b"os.system",
)

_PICKLE_OP_EXECUTION = frozenset({"GLOBAL", "STACK_GLOBAL", "REDUCE", "INST", "OBJ", "NEWOBJ", "NEWOBJ_EX", "BUILD"})


def _looks_like_raw_pickle(raw: bytes) -> bool:
    if len(raw) < 2:
        return False
    # Pickle protocol 2..5 binary header: 0x80 followed by protocol byte 2..5
    if raw[0] == 0x80 and raw[1] in (2, 3, 4, 5):
        return True
    return False


def _scan_pickle_stream(data: bytes, source_label: str) -> Optional[str]:
    """Statically inspect pickle opcodes via pickletools without executing anything."""
    try:
        prev_str_stack: List[str] = []
        for op, arg, _pos in pickletools.genops(io.BytesIO(data)):
            if op.name in ("SHORT_BINUNICODE", "BINUNICODE", "UNICODE", "STRING", "BINSTRING", "SHORT_BINSTRING"):
                if isinstance(arg, str):
                    prev_str_stack.append(arg)
                    if len(prev_str_stack) > 6:
                        prev_str_stack.pop(0)
            if op.name == "GLOBAL" and isinstance(arg, str):
                parts = arg.replace("\n", " ").split()
                mod = parts[0].split(".")[0] if parts else ""
                name = parts[1] if len(parts) > 1 else ""
                if mod in _FORBIDDEN_PICKLE_MODULES or name in _FORBIDDEN_PICKLE_NAMES:
                    return f"Blocked unsafe pickle GLOBAL '{mod}.{name}' in {source_label}"
            elif op.name == "STACK_GLOBAL" and len(prev_str_stack) >= 2:
                mod = prev_str_stack[-2].split(".")[0]
                name = prev_str_stack[-1]
                if mod in _FORBIDDEN_PICKLE_MODULES or name in _FORBIDDEN_PICKLE_NAMES:
                    return f"Blocked unsafe pickle STACK_GLOBAL '{mod}.{name}' in {source_label}"
            elif op.name == "INST" and isinstance(arg, str):
                mod = arg.split()[0].split(".")[0]
                if mod in _FORBIDDEN_PICKLE_MODULES:
                    return f"Blocked unsafe pickle INST '{arg}' in {source_label}"
    except Exception:
        # Malformed pickle stream inside an archive is suspicious when it starts with pickle magic
        if _looks_like_raw_pickle(data):
            return f"Malformed or obfuscated pickle stream rejected in {source_label}"
    return None


def _validate_onnx_bytes(raw: bytes) -> Optional[str]:
    if len(raw) < 4:
        return "ONNX payload is truncated or invalid (<4 bytes)."
    if _looks_like_raw_pickle(raw):
        return "Raw pickle bytes disguised with .onnx extension rejected."
    if raw[:2] == b"PK":
        return "ZIP/archive payload disguised with .onnx extension rejected."
    for op_sig in _FORBIDDEN_ONNX_OPS:
        if op_sig in raw:
            return f"Unsafe ONNX operator or code-execution marker '{op_sig.decode('ascii', 'ignore')}' rejected."
    # Block external data path traversal strings in ONNX tensor metadata
    if b"../" in raw or b"..\\" in raw:
        return "ONNX external-data path traversal ('../') rejected."
    # Reject null-byte/empty-header binary garbage while keeping strict protobuf framing opt-in
    if raw[0] == 0x00:
        return "Invalid ONNX protobuf framing header (leading null byte)."
    return None


def validate_model_artifact(filename: str, raw_bytes: Optional[bytes] = None) -> Dict[str, Any]:
    """Validate uploaded model filename and contents against malicious pickle/ONNX payloads."""
    ext = Path(filename or "").suffix.lower()
    if ext in UNSAFE_SERIALIZATION_EXTENSIONS:
        return {
            "safe": False,
            "code": "UNSAFE_SERIALIZATION_FORMAT",
            "error": f"Serialization format '{ext}' is blocked for security reasons (arbitrary code execution risk via pickle). Export to ONNX, SafeTensors, GGUF, or TFLite instead.",
        }
    if ext and ext not in SAFE_MODEL_EXTENSIONS:
        return {
            "safe": False,
            "code": "INVALID_MODEL_FORMAT",
            "error": f"Invalid model format '{ext}'. Allowed safe extensions: {', '.join(sorted(SAFE_MODEL_EXTENSIONS))}",
        }

    warnings: List[str] = []
    if raw_bytes is None:
        return {"safe": True, "warnings": warnings, "ext": ext}

    if len(raw_bytes) == 0:
        return {"safe": False, "code": "EMPTY_FILE", "error": "Uploaded model file is empty (0 bytes)."}

    # Always block raw pickle magic outside PyTorch ZIP containers
    if ext not in (".pt", ".pth") and _looks_like_raw_pickle(raw_bytes):
        return {
            "safe": False,
            "code": "UNSAFE_SERIALIZATION_FORMAT",
            "error": "Raw pickle binary stream detected and rejected. Convert to ONNX or SafeTensors.",
        }

    # Inspect PyTorch zip archives (.pt/.pth) safely via pickletools without executing code
    if ext in (".pt", ".pth"):
        if zipfile.is_zipfile(io.BytesIO(raw_bytes)):
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                for member in zf.namelist():
                    if member.startswith("/") or ".." in member.split("/"):
                        return {
                            "safe": False,
                            "code": "ZIP_SLIP_DETECTED",
                            "error": f"Unsafe archive path '{member}' rejected inside {filename}.",
                        }
                    if member.endswith(".pkl"):
                        info = zf.getinfo(member)
                        if info.file_size > 16 * 1024 * 1024:
                            warnings.append(f"Skipped deep scan of oversized metadata pickle {member}")
                            continue
                        err = _scan_pickle_stream(zf.read(member), member)
                        if err:
                            return {"safe": False, "code": "MALICIOUS_PICKLE_DETECTED", "error": err}
        elif _looks_like_raw_pickle(raw_bytes):
            err = _scan_pickle_stream(raw_bytes, filename)
            if err:
                return {"safe": False, "code": "MALICIOUS_PICKLE_DETECTED", "error": err}

    if ext == ".onnx":
        onnx_err = _validate_onnx_bytes(raw_bytes)
        if onnx_err:
            return {"safe": False, "code": "UNSAFE_ONNX_MODEL", "error": onnx_err}

    return {"safe": True, "warnings": warnings, "ext": ext}


def build_compiler_sandbox_spec(
    target_runtime: str,
    model_name: str,
    precision: str = "fp16",
    timeout_s: int = 180,
) -> Dict[str, Any]:
    """Return the hardened container sandbox profile for executing vendor model compilers."""
    safe_timeout = max(30, min(600, int(timeout_s or 180)))
    image_map = {
        "tensorrt": "ghcr.io/mlopsde/compiler-tensorrt:10.x",
        "hef": "ghcr.io/mlopsde/compiler-hailo:3.x",
        "rknn": "ghcr.io/mlopsde/compiler-rknn:2.x",
        "openvino": "ghcr.io/mlopsde/compiler-openvino:2024.x",
        "coreml": "ghcr.io/mlopsde/compiler-coreml:8.x",
        "tflite": "ghcr.io/mlopsde/compiler-tflite:2.x",
    }
    image = image_map.get(target_runtime.lower(), "ghcr.io/mlopsde/compiler-onnx:1.x")
    return {
        "runner": "docker",
        "image": image,
        "network": "none",
        "read_only_rootfs": True,
        "user": "65534:65534",
        "cap_drop": ["ALL"],
        "security_opt": ["no-new-privileges:true"],
        "cpus": 2.0,
        "memory": "4g",
        "pids_limit": 128,
        "tmpfs": ["/tmp:rw,noexec,nosuid,size=1g"],
        "timeout_s": safe_timeout,
        "command": [
            "--model", f"/in/{model_name}.onnx",
            "--precision", precision,
            "--out", "/out/compiled.bin",
        ],
        "cli_flags": [
            "--network=none",
            "--read-only",
            "--user=65534:65534",
            "--cap-drop=ALL",
            "--security-opt=no-new-privileges:true",
            "--cpus=2.0",
            "--memory=4g",
            "--pids-limit=128",
            "--tmpfs=/tmp:rw,noexec,nosuid,size=1g",
        ],
    }


def parse_semver_tuple(raw: str) -> Optional[Tuple[int, int, int]]:
    clean = (raw or "").strip().lstrip("vV").split("-", 1)[0].split("+", 1)[0]
    if not clean:
        return None
    parts = clean.split(".")
    try:
        nums = [int(p) for p in parts[:3]]
    except ValueError:
        return None
    while len(nums) < 3:
        nums.append(0)
    return (nums[0], nums[1], nums[2])


def evaluate_agent_version_skew(agent_version: str, current_version: str = "0.8.0", min_supported: str = "0.6.0") -> Dict[str, Any]:
    """Enforce N-2 minor version compatibility window for rolling fleet upgrades."""
    av = parse_semver_tuple(agent_version)
    cv = parse_semver_tuple(current_version) or (0, 8, 0)
    mv = parse_semver_tuple(min_supported) or (0, 6, 0)
    if not agent_version or av is None:
        return {"status": "unknown", "agent_version": agent_version or "", "min_supported": min_supported, "current_version": current_version}
    if av < mv:
        return {"status": "unsupported", "agent_version": agent_version, "min_supported": min_supported, "current_version": current_version}
    if av < cv:
        return {"status": "upgrade_recommended", "agent_version": agent_version, "min_supported": min_supported, "current_version": current_version}
    return {"status": "supported", "agent_version": agent_version, "min_supported": min_supported, "current_version": current_version}
