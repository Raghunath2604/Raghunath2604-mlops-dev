#!/bin/sh
set -e

# ==========================================================
# mlopsde.me — Production Edge Agent Installer (Apache 2.0)
# Works across root systemd servers & non-root edge/laptops.
# Order: Verified Release -> Go Source Build -> Python Daemon
# ==========================================================

echo "=================================================="
echo "  mlopsde.me Edge Daemon Installer v0.7.0"
echo "=================================================="

MLOPS_RUNTIME=""
MLOPS_DEVICE_NAME=""
DRY_RUN=0
PROBE_ONLY=0
ALLOW_UNVERIFIED=0
FORCE_PYTHON=0
EXPECTED_SHA256=""

require_arg() {
    if [ -z "$2" ]; then
        echo "ERROR: Option $1 requires a value." >&2
        exit 1
    fi
}

while [ $# -gt 0 ]; do
    case "$1" in
        --token|-t|--key|-k)
            require_arg "$1" "$2"
            MLOPS_API_KEY="$2"
            shift 2
            ;;
        --url|-u)
            require_arg "$1" "$2"
            MLOPS_API_URL="$2"
            shift 2
            ;;
        --runtime|-r)
            require_arg "$1" "$2"
            MLOPS_RUNTIME="$2"
            shift 2
            ;;
        --name|-n)
            require_arg "$1" "$2"
            MLOPS_DEVICE_NAME="$2"
            shift 2
            ;;
        --sha256)
            require_arg "$1" "$2"
            EXPECTED_SHA256="$2"
            shift 2
            ;;
        --python-agent)
            FORCE_PYTHON=1
            shift
            ;;
        --dry-run)
            DRY_RUN=1
            shift
            ;;
        --probe-only)
            PROBE_ONLY=1
            shift
            ;;
        --allow-unverified)
            ALLOW_UNVERIFIED=1
            shift
            ;;
        --help|-h)
            echo "Usage: install.sh [--token KEY] [--url API_URL] [--name DEVICE] [--runtime RT] [--sha256 HEX] [--python-agent] [--dry-run] [--probe-only]"
            exit 0
            ;;
        *)
            echo "ERROR: Unknown option '$1'. Run with --help for usage." >&2
            exit 1
            ;;
    esac
done

API_URL="${MLOPS_API_URL:-https://mlopsde.me/v1}"
SITE_ORIGIN=$(printf '%s' "$API_URL" | sed 's|/v1/*$||')
[ -z "$SITE_ORIGIN" ] && SITE_ORIGIN="https://mlopsde.me"
OS_SYS=$(uname -s)
ARCH=$(uname -m)
case "$ARCH" in
    aarch64|arm64) GOARCH="arm64" ;;
    x86_64|amd64)  GOARCH="amd64" ;;
    armv7l|armhf)  GOARCH="arm" ;;
    *)             GOARCH="$ARCH" ;;
esac

if [ -z "$MLOPS_API_KEY" ]; then
    echo "INFO: No --token provided; using 'demo' evaluation sandbox key (create your own key in Dashboard -> Settings)."
    MLOPS_API_KEY="demo"
fi

if [ "$DRY_RUN" -eq 1 ]; then
    echo "DRY-RUN MODE: No files written, no systemd changes."
    echo "OS: $OS_SYS | Architecture: $ARCH ($GOARCH) | API URL: $API_URL"
    echo "Source: https://github.com/Raghunath2604/Raghunath2604-mlops-dev/tree/master/edge-agent"
    exit 0
fi

IS_ROOT=0
[ "$(id -u)" -eq 0 ] && IS_ROOT=1

if [ "$PROBE_ONLY" -eq 1 ] && [ "$IS_ROOT" -eq 0 ]; then
    BIN_PATH="${TMPDIR:-/tmp}/mlops-agent-probe"
    CFG_DIR="${HOME}/.mlops"
elif [ "$IS_ROOT" -eq 1 ]; then
    CFG_DIR="/etc/mlops"
    STATE_DIR="/var/lib/mlops"
    mkdir -p "$CFG_DIR" "$STATE_DIR/models"
    BIN_PATH="/usr/local/bin/mlops-agent"
else
    CFG_DIR="${HOME}/.mlops"
    STATE_DIR="${HOME}/.mlops/state"
    mkdir -p "$CFG_DIR" "$STATE_DIR/models" "${HOME}/.local/bin"
    BIN_PATH="${HOME}/.local/bin/mlops-agent"
    echo "INFO: Running as non-root user; installing cleanly into ${BIN_PATH} (use sudo for system-wide systemd)."
fi

REPO_URL="https://github.com/Raghunath2604/Raghunath2604-mlops-dev"
RELEASE_BIN_URL="$REPO_URL/releases/latest/download/mlops-agent-linux-$GOARCH"
RELEASE_SUM_URL="$RELEASE_BIN_URL.sha256"
TMP_BIN="${TMPDIR:-/tmp}/mlops-agent.dl.$$"
TMP_SUM="${TMPDIR:-/tmp}/mlops-agent.sha256.$$"

DOWNLOADED=0
if [ "$FORCE_PYTHON" -eq 0 ] && [ "$OS_SYS" = "Linux" ] && command -v curl >/dev/null 2>&1; then
    if curl -fsSL --connect-timeout 8 "$RELEASE_BIN_URL" -o "$TMP_BIN" 2>/dev/null; then
        if [ -z "$EXPECTED_SHA256" ] && curl -fsSL --connect-timeout 5 "$RELEASE_SUM_URL" -o "$TMP_SUM" 2>/dev/null; then
            EXPECTED_SHA256=$(awk '{print $1}' "$TMP_SUM" | tr '[:upper:]' '[:lower:]')
        fi
        if [ -n "$EXPECTED_SHA256" ] && command -v sha256sum >/dev/null 2>&1; then
            ACTUAL_SHA256=$(sha256sum "$TMP_BIN" | awk '{print $1}' | tr '[:upper:]' '[:lower:]')
            if [ "$ACTUAL_SHA256" != "$EXPECTED_SHA256" ]; then
                echo "ERROR: SHA-256 mismatch! Expected $EXPECTED_SHA256, got $ACTUAL_SHA256" >&2
                rm -f "$TMP_BIN" "$TMP_SUM"
                exit 1
            fi
            chmod +x "$TMP_BIN"
            mv "$TMP_BIN" "$BIN_PATH"
            rm -f "$TMP_SUM"
            DOWNLOADED=1
            echo "Verified release binary installed to $BIN_PATH"
        elif [ "$ALLOW_UNVERIFIED" -eq 1 ]; then
            chmod +x "$TMP_BIN"
            mv "$TMP_BIN" "$BIN_PATH"
            DOWNLOADED=1
        else
            rm -f "$TMP_BIN" "$TMP_SUM"
        fi
    fi
fi

# Tier 2: Build Apache 2.0 static Go binary from control-plane bundle or GitHub archive (Go >=1.23)
if [ "$DOWNLOADED" -eq 0 ] && [ "$FORCE_PYTHON" -eq 0 ] && [ "$OS_SYS" = "Linux" ] && { [ "$GOARCH" = "arm64" ] || [ "$GOARCH" = "amd64" ]; }; then
    GO_BIN=""
    if command -v go >/dev/null 2>&1; then
        GO_BIN=$(command -v go)
    fi

    if [ -n "$GO_BIN" ] && command -v curl >/dev/null 2>&1 && command -v tar >/dev/null 2>&1; then
        echo "Building Apache 2.0 static Go daemon from source ($ARCH -> linux/$GOARCH)..."
        SRC_TMP=$(mktemp -d)
        if curl -fsSL --connect-timeout 10 "$SITE_ORIGIN/dl/edge-agent-src.tar.gz" | tar -xz -C "$SRC_TMP" 2>/dev/null || \
           curl -fsSL --connect-timeout 10 "$REPO_URL/archive/refs/heads/master.tar.gz" | tar -xz -C "$SRC_TMP" 2>/dev/null; then
            AGENT_DIR=$(find "$SRC_TMP" -maxdepth 2 -type d -name "edge-agent" | head -n 1)
            if [ -n "$AGENT_DIR" ]; then
                (cd "$AGENT_DIR" && CGO_ENABLED=0 GOOS=linux GOARCH="$GOARCH" "$GO_BIN" build -trimpath -ldflags="-s -w -X main.AgentVersion=0.7.0" -o "$BIN_PATH" .)
                if [ -x "$BIN_PATH" ]; then
                    DOWNLOADED=1
                    echo "Compiled static Go binary: $BIN_PATH"
                fi
            fi
        fi
        rm -rf "$SRC_TMP"
    fi
fi

# Tier 3: Cross-platform Python Edge Daemon (pure stdlib compatible — zero Go or pip required)
if [ "$DOWNLOADED" -eq 0 ]; then
    PY_BIN=""
    for cand in python3 python; do
        if command -v "$cand" >/dev/null 2>&1; then
            PY_BIN=$(command -v "$cand")
            break
        fi
    done
    if [ -z "$PY_BIN" ]; then
        echo "ERROR: Neither prebuilt binary, Go toolchain, nor python3 found on this system." >&2
        echo "Install Python 3.8+ or Go 1.23+ and re-run." >&2
        exit 1
    fi
    echo "Installing mlopsde.me Python Edge Agent bundle (pure Python 3 stdlib + SQLite WAL + KL drift)..."
    SDK_DIR="$CFG_DIR/sdk"
    mkdir -p "$SDK_DIR"
    TMP_SDK="${TMPDIR:-/tmp}/mlops-sdk.tar.gz.$$"
    if command -v curl >/dev/null 2>&1 && curl -fsSL --retry 2 --connect-timeout 10 -H "Accept: */*" "$SITE_ORIGIN/dl/mlops-sdk.tar.gz" -o "$TMP_SDK" 2>/dev/null; then
        "$PY_BIN" -c 'import sys, tarfile; tarfile.open(sys.argv[1], "r:gz").extractall(sys.argv[2])' "$TMP_SDK" "$SDK_DIR"
        rm -f "$TMP_SDK"
    else
        "$PY_BIN" -c '
import io, sys, tarfile, time, urllib.request
url, dest = sys.argv[1], sys.argv[2]
for attempt in range(3):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "mlops-installer/0.7.0", "Accept": "*/*"})
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = resp.read()
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tf:
            tf.extractall(dest)
        break
    except Exception:
        if attempt == 2:
            raise
        time.sleep(1.0)
' "$SITE_ORIGIN/dl/mlops-sdk.tar.gz" "$SDK_DIR"
    fi
    cat << PYWRAP > "$BIN_PATH"
#!/bin/sh
export PYTHONPATH="$SDK_DIR\${PYTHONPATH:+:\$PYTHONPATH}"
if [ -f "$CFG_DIR/agent.env" ]; then
  set -a
  . "$CFG_DIR/agent.env"
  set +a
fi
if [ "\$1" = "--probe" ]; then
  exec "$PY_BIN" -m mlops_dev.cli agent probe
fi
exec "$PY_BIN" -m mlops_dev.cli agent start "\$@"
PYWRAP
    chmod +x "$BIN_PATH"
    if [ "$PROBE_ONLY" -eq 0 ]; then
        CLI_WRAP_PATH="$(dirname "$BIN_PATH")/mlops"
        cat << CLIWRAP > "$CLI_WRAP_PATH"
#!/bin/sh
export PYTHONPATH="$SDK_DIR\${PYTHONPATH:+:\$PYTHONPATH}"
if [ -f "$CFG_DIR/agent.env" ]; then
  set -a
  . "$CFG_DIR/agent.env"
  set +a
fi
exec "$PY_BIN" -m mlops_dev.cli "\$@"
CLIWRAP
        chmod +x "$CLI_WRAP_PATH"
        echo "Installed mlops-agent launcher at $BIN_PATH and CLI at $CLI_WRAP_PATH"
    fi
    DOWNLOADED=1
fi

if [ "$PROBE_ONLY" -eq 1 ]; then
    "$BIN_PATH" --probe
    [ "$IS_ROOT" -eq 0 ] && rm -f "$BIN_PATH" || true
    exit 0
fi

PUB_KEY=""
if command -v curl >/dev/null 2>&1; then
    PUB_KEY=$(curl -fsSL "$API_URL/keys/public" 2>/dev/null | sed -n 's/.*"public_key_ed25519"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' || true)
fi

ENV_FILE="$CFG_DIR/agent.env"
cat << EOF > "$ENV_FILE"
MLOPS_API_KEY=$MLOPS_API_KEY
MLOPS_API_URL=$API_URL
MLOPS_STATE_DIR=${STATE_DIR:-$CFG_DIR/state}
MLOPS_ED25519_PUBKEY=$PUB_KEY
MLOPS_PREFERRED_RUNTIME=$MLOPS_RUNTIME
MLOPS_DEVICE_NAME=$MLOPS_DEVICE_NAME
EOF
chmod 600 "$ENV_FILE"

echo "Hardware auto-probe:"
"$BIN_PATH" --probe || true

if [ "$IS_ROOT" -eq 1 ] && command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
    cat << EOF > /etc/systemd/system/mlops-agent.service
[Unit]
Description=mlopsde.me Edge AI Runtime & Self-Healing Daemon
Documentation=https://mlopsde.me/docs
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=root
WorkingDirectory=$STATE_DIR
EnvironmentFile=-$ENV_FILE
ExecStart=$BIN_PATH
Restart=always
RestartSec=3
MemoryHigh=2G
MemoryMax=3G
CPUQuota=80%
StandardOutput=journal
StandardError=journal
SyslogIdentifier=mlops-agent

[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload || true
    systemctl enable mlops-agent.service || true
    systemctl restart mlops-agent.service || true
    echo "=================================================="
    echo "  mlopsde.me Edge Agent Active (systemd)"
    echo "  Verify live at: https://mlopsde.me/dashboard"
    echo "=================================================="
else
    echo "=================================================="
    echo "  mlopsde.me Edge Agent Ready at: $BIN_PATH"
    echo "  Start streaming hardware telemetry now:"
    echo "    $BIN_PATH"
    echo "=================================================="
fi
