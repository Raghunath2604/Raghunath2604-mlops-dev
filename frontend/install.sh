#!/bin/sh
set -e

# ==========================================================
# mlopsde.me — Production Go Edge Agent Installer (Apache 2.0)
# Single <8MB Static Binary · systemd Watchdog · A/B Slots
# ==========================================================

echo "=================================================="
echo "  mlopsde.me Go Edge Daemon Installer v0.7.0"
echo "=================================================="

MLOPS_RUNTIME=""
DRY_RUN=0
PROBE_ONLY=0
ALLOW_UNVERIFIED=0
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
        --sha256)
            require_arg "$1" "$2"
            EXPECTED_SHA256="$2"
            shift 2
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
            echo "Usage: install.sh [--token KEY] [--url API_URL] [--runtime RT] [--sha256 HEX] [--dry-run] [--probe-only]"
            exit 0
            ;;
        *)
            echo "ERROR: Unknown option '$1'. Run with --help for usage." >&2
            exit 1
            ;;
    esac
done

if [ -z "$MLOPS_API_KEY" ]; then
    echo "INFO: No MLOPS_API_KEY provided. Using 'demo' evaluation key."
    MLOPS_API_KEY="demo"
fi

if [ "$DRY_RUN" -eq 1 ]; then
    echo "DRY-RUN MODE: No files written, no systemd changes."
    echo "Architecture: $(uname -m) | API URL: ${MLOPS_API_URL:-https://mlopsde.me/v1}"
    echo "Reproducible source: https://github.com/Raghunath2604/Raghunath2604-mlops-dev/tree/main/edge-agent"
    exit 0
fi

if [ "$(id -u)" -ne 0 ] && [ "$PROBE_ONLY" -eq 0 ]; then
    echo "ERROR: Root privileges are required to configure systemd and cgroups v2."
    echo "Usage: curl -fsSL https://mlopsde.me/install.sh | sudo bash -s -- --token YOUR_KEY"
    exit 1
fi

API_URL="${MLOPS_API_URL:-https://mlopsde.me/v1}"
ARCH=$(uname -m)
case "$ARCH" in
    aarch64|arm64)
        GOARCH="arm64"
        ;;
    x86_64|amd64)
        GOARCH="amd64"
        ;;
    *)
        echo "ERROR: Unsupported architecture '$ARCH'. Supported: arm64 (aarch64), amd64 (x86_64)."
        exit 1
        ;;
esac

echo "Detected architecture: $ARCH ($GOARCH)"
if [ "$PROBE_ONLY" -eq 1 ] && [ "$(id -u)" -ne 0 ]; then
    BIN_PATH="${TMPDIR:-/tmp}/mlops-agent-probe"
else
    mkdir -p /etc/mlops /var/lib/mlops/models
    BIN_PATH="/usr/local/bin/mlops-agent"
fi

REPO_URL="https://github.com/Raghunath2604/Raghunath2604-mlops-dev"
RELEASE_BIN_URL="$REPO_URL/releases/latest/download/mlops-agent-linux-$GOARCH"
RELEASE_SUM_URL="$RELEASE_BIN_URL.sha256"
TMP_BIN="${TMPDIR:-/tmp}/mlops-agent.dl"
TMP_SUM="${TMPDIR:-/tmp}/mlops-agent.sha256"

DOWNLOADED=0
if command -v curl >/dev/null 2>&1; then
    if curl -fsSL --connect-timeout 10 "$RELEASE_BIN_URL" -o "$TMP_BIN" 2>/dev/null; then
        if [ -z "$EXPECTED_SHA256" ] && curl -fsSL --connect-timeout 5 "$RELEASE_SUM_URL" -o "$TMP_SUM" 2>/dev/null; then
            EXPECTED_SHA256=$(awk '{print $1}' "$TMP_SUM" | tr '[:upper:]' '[:lower:]')
        fi
        if [ -n "$EXPECTED_SHA256" ] && command -v sha256sum >/dev/null 2>&1; then
            ACTUAL_SHA256=$(sha256sum "$TMP_BIN" | awk '{print $1}' | tr '[:upper:]' '[:lower:]')
            if [ "$ACTUAL_SHA256" != "$EXPECTED_SHA256" ]; then
                echo "ERROR: SHA-256 checksum mismatch! Expected $EXPECTED_SHA256, got $ACTUAL_SHA256" >&2
                rm -f "$TMP_BIN" "$TMP_SUM"
                exit 1
            fi
            echo "Verified SHA-256 digest: $ACTUAL_SHA256"
        elif [ "$ALLOW_UNVERIFIED" -ne 1 ]; then
            echo "WARNING: Release .sha256 checksum missing; refusing unverified binary download and falling back to reproducible Go source build."
            rm -f "$TMP_BIN" "$TMP_SUM"
        fi
        if [ -f "$TMP_BIN" ]; then
            chmod +x "$TMP_BIN"
            mv "$TMP_BIN" "$BIN_PATH"
            rm -f "$TMP_SUM"
            DOWNLOADED=1
            echo "Installed binary to $BIN_PATH"
        fi
    fi
fi

if [ "$DOWNLOADED" -eq 0 ]; then
    if command -v go >/dev/null 2>&1 && command -v git >/dev/null 2>&1; then
        echo "Building Apache 2.0 static Go binary from source ($REPO_URL)..."
        SRC_TMP=$(mktemp -d)
        git clone --depth 1 "$REPO_URL.git" "$SRC_TMP"
        cd "$SRC_TMP/edge-agent"
        CGO_ENABLED=0 GOOS=linux GOARCH="$GOARCH" go build -trimpath -ldflags="-s -w -X main.AgentVersion=0.7.0" -o "$BIN_PATH" .
        if command -v upx >/dev/null 2>&1; then upx --best --lzma "$BIN_PATH" || true; fi
        cd / && rm -rf "$SRC_TMP"
    else
        echo "ERROR: No verified prebuilt release binary found and reproducible source build requires Go >=1.25 + git." >&2
        echo "Install Go 1.25+ & git or pass --sha256 <digest> from $REPO_URL/releases." >&2
        exit 1
    fi
fi

if [ "$PROBE_ONLY" -eq 1 ]; then
    "$BIN_PATH" --probe
    [ "$(id -u)" -ne 0 ] && rm -f "$BIN_PATH" || true
    exit 0
fi

# Fetch Ed25519 control-plane signing public key for zero-trust OTA verification
PUB_KEY=$(curl -fsSL "$API_URL/keys/public" 2>/dev/null | sed -n 's/.*"public_key_ed25519"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' || true)
if [ -z "$PUB_KEY" ]; then
    echo "WARNING: Could not fetch Ed25519 signing public key from $API_URL/keys/public."
    echo "Signed OTA verification requires setting MLOPS_ED25519_PUBKEY in /etc/mlops/agent.env."
fi

cat << EOF > /etc/mlops/agent.env
MLOPS_API_KEY=$MLOPS_API_KEY
MLOPS_API_URL=$API_URL
MLOPS_STATE_DIR=/var/lib/mlops
MLOPS_ED25519_PUBKEY=$PUB_KEY
MLOPS_PREFERRED_RUNTIME=$MLOPS_RUNTIME
EOF
chmod 600 /etc/mlops/agent.env

echo "Hardware auto-probe:"
"$BIN_PATH" --probe || true

cat << 'EOF' > /etc/systemd/system/mlops-agent.service
[Unit]
Description=mlopsde.me Edge AI Runtime & Self-Healing Daemon
Documentation=https://mlopsde.me/docs
After=network-online.target
Wants=network-online.target

[Service]
Type=notify
User=root
WorkingDirectory=/var/lib/mlops
EnvironmentFile=-/etc/mlops/agent.env
ExecStart=/usr/local/bin/mlops-agent
Restart=always
RestartSec=3
WatchdogSec=15s
NotifyAccess=main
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
echo "  mlopsde.me Edge Agent Active (systemd + WAL)"
echo "  Control Plane: https://mlopsde.me/dashboard"
echo "=================================================="
