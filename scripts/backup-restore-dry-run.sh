#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:?Uso: scripts/backup-restore-dry-run.sh /ruta/al/backup}"

scripts/backup-verify.sh "${BACKUP_DIR}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

echo "Testing uploads extraction..."
mkdir -p "${TMP_DIR}/uploads"
tar -xzf "${BACKUP_DIR}/uploads.tar.gz" -C "${TMP_DIR}/uploads"

echo "Testing database restore plan..."
docker run --rm -v "${BACKUP_DIR}:/backup:ro" postgres:16-alpine \
  pg_restore --schema-only --no-owner --no-privileges --file=/tmp/restore.sql /backup/database.dump

echo "Restore dry-run OK: ${BACKUP_DIR}"
