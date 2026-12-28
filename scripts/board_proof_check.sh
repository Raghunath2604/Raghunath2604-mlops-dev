#!/usr/bin/env sh
# Real-hardware verification script for mlopsde.me (zero mocks, zero fake metrics).
# Run on:
#   - Oracle Cloud Always Free Ampere A1 (real ARM64 Linux, systemd, cgroups v2)
#   - NVIDIA Jetson Orin / Nano, Raspberry Pi 5 (+ Hailo-8), Rockchip RK3588, or x86 Linux
#   - RunPod / Vast.ai / Lambda Linux GPU box (auto-runs trtexec if installed)
#
# Usage:
#   sh scripts/board_proof_check.sh [OUTPUT_JSON]
#   Optional env: MLOPS_API_URL (default https://mlopsde.me), ONNX_MODEL=/path/to/model.onnx

set -eu

OUT_JSON="${1:-board_proof_report.json}"
API_ORIGIN="${MLOPS_API_URL:-https://mlopsde.me}"
API_ORIGIN="$(printf '%s' "$API_ORIGIN" | sed 's|/v1/*$||')"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/mlops_board_proof.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "============================================================"
echo "  mlopsde.me Real Hardware Proof Check (Zero Mocks)"
echo "============================================================"

OS_SYS="$(uname -s)"
ARCH_RAW="$(uname -m)"
KERNEL="$(uname -r)"
case "$ARCH_RAW" in
  aarch64|arm64) GOARCH="arm64" ;;
  x86_64|amd64)  GOARCH="amd64" ;;
  armv7l|armhf)  GOARCH="arm" ;;
  *)             GOARCH="$ARCH_RAW" ;;
esac

CGROUP_VER="unknown"
if [ -f /sys/fs/cgroup/cgroup.controllers ]; then
  CGROUP_VER="v2"
elif [ -d /sys/fs/cgroup/memory ]; then
  CGROUP_VER="v1"
fi

HAS_SYSTEMD="false"
command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ] && HAS_SYSTEMD="true"

DEV_NODES=""
for n in /dev/nvhost-ctrl /dev/nvidia0 /dev/hailo0 /dev/rknpu /dev/apex_0 /dev/dri/renderD128 /dev/accel/accel0; do
  if [ -e "$n" ]; then
    DEV_NODES="${DEV_NODES}${DEV_NODES:+,}\"$n\""
  fi
done

echo "[1/5] Host: ${OS_SYS} ${ARCH_RAW} (${GOARCH}) | kernel=${KERNEL} | cgroup=${CGROUP_VER} | systemd=${HAS_SYSTEMD}"
echo "      Detected accelerator nodes: [${DEV_NODES}]"

echo "[2/5] Running install.sh --dry-run..."
curl -fsSL "$API_ORIGIN/install.sh" -o "$TMP_DIR/install.sh"
sh "$TMP_DIR/install.sh" --dry-run >/dev/null
echo "      install.sh --dry-run: OK"

echo "[3/5] Downloading & SHA-256 verifying mlopsd-linux-${GOARCH}.tar.gz..."
TGZ_NAME="mlopsd-linux-${GOARCH}.tar.gz"
curl -fsSL "$API_ORIGIN/dl/$TGZ_NAME" -o "$TMP_DIR/$TGZ_NAME"
curl -fsSL "$API_ORIGIN/dl/$TGZ_NAME.sha256" -o "$TMP_DIR/$TGZ_NAME.sha256"
EXPECTED_SHA="$(awk '{print $1}' "$TMP_DIR/$TGZ_NAME.sha256" | tr '[:upper:]' '[:lower:]')"
ACTUAL_SHA="$(sha256sum "$TMP_DIR/$TGZ_NAME" | awk '{print $1}' | tr '[:upper:]' '[:lower:]')"
if [ "$EXPECTED_SHA" != "$ACTUAL_SHA" ]; then
  echo "ERROR: SHA-256 mismatch for $TGZ_NAME (expected=$EXPECTED_SHA actual=$ACTUAL_SHA)" >&2
  exit 1
fi
echo "      SHA-256 verified: $ACTUAL_SHA"

tar -xzf "$TMP_DIR/$TGZ_NAME" -C "$TMP_DIR"
chmod +x "$TMP_DIR/mlops-agent"

echo "[4/5] Executing real mlops-agent --version, --probe, --doctor..."
AGENT_VER="$("$TMP_DIR/mlops-agent" --version | tr -d '\r\n')"
PROBE_JSON="$("$TMP_DIR/mlops-agent" --probe)"
MLOPS_STATE_DIR="$TMP_DIR/state" MLOPS_API_URL="$API_ORIGIN/v1" \
  DOCTOR_JSON="$("$TMP_DIR/mlops-agent" --doctor)"
echo "      $AGENT_VER"

echo "[5/5] Checking real /readyz and optional trtexec / hailo / rknn toolchains..."
READYZ_JSON="$(curl -fsSL "$API_ORIGIN/readyz")"
HAS_TRT="false"; command -v trtexec >/dev/null 2>&1 && HAS_TRT="true"
HAS_HAILO="false"; command -v hailo >/dev/null 2>&1 && HAS_HAILO="true"
TRT_STATUS="not_installed"

if [ -n "${ONNX_MODEL:-}" ] && [ -f "${ONNX_MODEL:-}" ] && [ "$HAS_TRT" = "true" ]; then
  if trtexec --onnx="$ONNX_MODEL" --fp16 --saveEngine="$TMP_DIR/proof.engine" >"$TMP_DIR/trt.log" 2>&1; then
    TRT_STATUS="ok"
  else
    TRT_STATUS="failed"
  fi
fi

cat > "$OUT_JSON" <<EOF
{
  "timestamp_utc": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "api_origin": "$API_ORIGIN",
  "host": {
    "os": "$OS_SYS",
    "arch": "$ARCH_RAW",
    "goarch": "$GOARCH",
    "kernel": "$KERNEL",
    "cgroup_version": "$CGROUP_VER",
    "systemd_active": $HAS_SYSTEMD,
    "accelerator_nodes": [$DEV_NODES]
  },
  "binary": {
    "archive": "$TGZ_NAME",
    "sha256": "$ACTUAL_SHA",
    "version_output": "$AGENT_VER"
  },
  "toolchains": {
    "trtexec_present": $HAS_TRT,
    "hailo_present": $HAS_HAILO,
    "trtexec_run_status": "$TRT_STATUS"
  },
  "probe": $PROBE_JSON,
  "doctor": $DOCTOR_JSON,
  "readyz": $READYZ_JSON
}
EOF

echo "============================================================"
echo "  Wrote real proof report -> $OUT_JSON"
echo "============================================================"
