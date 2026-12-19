#!/usr/bin/env bash
# Sync mlopsde.me installer, Go edge-agent tarballs, and SHA-256 manifests to Cloudflare R2 / S3 CDN.
# Requires AWS CLI v2 (aws) and R2/S3 credentials in env:
#   R2_ENDPOINT_URL, R2_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
set -euo pipefail

: "${R2_ENDPOINT_URL:?Set R2_ENDPOINT_URL (e.g. https://<account>.r2.cloudflarestorage.com)}"
: "${R2_BUCKET:?Set R2_BUCKET (e.g. mlopsde-dl)}"

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DL_DIR="${REPO_ROOT}/frontend/dl"

echo "[sync-r2-cdn] Verifying SHA-256 checksums in ${DL_DIR}..."
(cd "${DL_DIR}" && sha256sum -c SHA256SUMS.txt --ignore-missing)

echo "[sync-r2-cdn] Uploading immutable binary tarballs, bsdiff4 deltas, & checksums..."
aws s3 sync "${DL_DIR}" "s3://${R2_BUCKET}/dl" \
  --endpoint-url "${R2_ENDPOINT_URL}" \
  --exclude "*" \
  --include "*.tar.gz" \
  --include "*.bsdiff4" \
  --include "*.bsdiff" \
  --include "*.delta" \
  --include "*.sha256" \
  --include "*.json" \
  --include "SHA256SUMS.txt" \
  --cache-control "public, max-age=31536000, immutable"

echo "[sync-r2-cdn] Uploading install.sh and install.ps1..."
aws s3 cp "${REPO_ROOT}/frontend/install.sh" "s3://${R2_BUCKET}/install.sh" \
  --endpoint-url "${R2_ENDPOINT_URL}" \
  --content-type "text/x-shellscript; charset=utf-8" \
  --cache-control "public, max-age=300, stale-while-revalidate=3600"

aws s3 cp "${REPO_ROOT}/frontend/install.ps1" "s3://${R2_BUCKET}/install.ps1" \
  --endpoint-url "${R2_ENDPOINT_URL}" \
  --content-type "text/plain; charset=utf-8" \
  --cache-control "public, max-age=300, stale-while-revalidate=3600"

echo "[sync-r2-cdn] Sync complete."
