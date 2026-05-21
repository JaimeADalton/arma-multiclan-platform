#!/usr/bin/env bash
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/root/backups/arma-multiclan-platform}"
TIMESTAMP="${1:-$(date -u +%Y%m%dT%H%M%SZ)}"
BACKUP_DIR="${BACKUP_ROOT}/${TIMESTAMP}"
POSTGRES_USER="${POSTGRES_USER:-arma_user}"
POSTGRES_DB="${POSTGRES_DB:-arma_platform}"
UPLOADS_VOLUME="${BACKEND_UPLOADS_VOLUME_NAME:-arma-backend-uploads}"

mkdir -p "${BACKUP_DIR}"

echo "Creating database dump..."
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc > "${BACKUP_DIR}/database.dump"

echo "Archiving uploads volume..."
docker run --rm \
  -v "${UPLOADS_VOLUME}:/uploads:ro" \
  -v "${BACKUP_DIR}:/backup" \
  alpine:3.20 sh -c 'cd /uploads && tar -czf /backup/uploads.tar.gz .'

echo "Copying project files..."
rsync -a --delete \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude 'dist' \
  --exclude '.playwright' \
  ./ "${BACKUP_DIR}/project/"

if [ -f .env ]; then
  sed -E 's/^([^#=]*(PASSWORD|SECRET|TOKEN|KEY)[^=]*)=.*/\1=***MASKED***/I' .env > "${BACKUP_DIR}/env.masked"
fi

cat > "${BACKUP_DIR}/manifest.json" <<JSON
{
  "createdAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "project": "arma-multiclan-platform",
  "database": "${POSTGRES_DB}",
  "uploadsVolume": "${UPLOADS_VOLUME}",
  "format": {
    "database": "pg_dump custom",
    "uploads": "tar.gz",
    "project": "rsync copy"
  }
}
JSON

(
  cd "${BACKUP_DIR}"
  sha256sum database.dump uploads.tar.gz manifest.json > checksums.sha256
)

echo "Backup created: ${BACKUP_DIR}"
