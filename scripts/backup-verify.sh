#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:?Uso: scripts/backup-verify.sh /ruta/al/backup}"

test -f "${BACKUP_DIR}/database.dump"
test -f "${BACKUP_DIR}/uploads.tar.gz"
test -f "${BACKUP_DIR}/manifest.json"

if [ -f "${BACKUP_DIR}/checksums.sha256" ]; then
  (cd "${BACKUP_DIR}" && sha256sum -c checksums.sha256)
fi

docker run --rm -v "${BACKUP_DIR}:/backup:ro" postgres:16-alpine \
  pg_restore --list /backup/database.dump >/dev/null

tar -tzf "${BACKUP_DIR}/uploads.tar.gz" >/dev/null

echo "Backup verified: ${BACKUP_DIR}"
