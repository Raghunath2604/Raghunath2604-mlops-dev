#!/usr/bin/env bash
# Automated daily PostgreSQL snapshot + SHA-256 manifest + cross-region S3/R2 upload.
# For continuous Point-in-Time Recovery (PITR), pair with managed WAL archiving
# (Neon / Render / Supabase PITR) or self-hosted wal-g:
#   archive_mode = on
#   archive_command = 'wal-g wal-push %p'
#   WALG_S3_PREFIX = 's3://<backup-bucket>/pg-wal'
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "${BACKUP_DIR}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/mlops_${STAMP}.dump"

echo "[BACKUP] Dumping PostgreSQL database to ${OUT_FILE}..."
pg_dump --format=custom --compress=9 --no-owner --no-acl --dbname="${DATABASE_URL}" --file="${OUT_FILE}"
sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"

if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  if command -v aws >/dev/null 2>&1; then
    ENDPOINT_FLAG=""
    if [ -n "${BACKUP_S3_ENDPOINT_URL:-}" ]; then
      ENDPOINT_FLAG="--endpoint-url ${BACKUP_S3_ENDPOINT_URL}"
    fi
    aws s3 cp ${ENDPOINT_FLAG} "${OUT_FILE}" "s3://${BACKUP_S3_BUCKET}/daily/${STAMP}/$(basename "${OUT_FILE}")"
    aws s3 cp ${ENDPOINT_FLAG} "${OUT_FILE}.sha256" "s3://${BACKUP_S3_BUCKET}/daily/${STAMP}/$(basename "${OUT_FILE}.sha256")"
    echo "[BACKUP] Uploaded snapshot + SHA-256 digest to cross-region bucket s3://${BACKUP_S3_BUCKET}"
  else
    echo "[BACKUP] Warning: BACKUP_S3_BUCKET set but aws CLI missing; local snapshot preserved."
  fi
fi

# Prune local snapshots older than 14 days
find "${BACKUP_DIR}" -name 'mlops_*.dump*' -mtime +14 -delete || true
echo "[BACKUP] Completed successfully: ${OUT_FILE}"
