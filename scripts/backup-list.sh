#!/usr/bin/env bash
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/root/backups/arma-multiclan-platform}"

if [ ! -d "${BACKUP_ROOT}" ]; then
  echo "No backup directory: ${BACKUP_ROOT}"
  exit 0
fi

find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' \
  | sort -nr \
  | while read -r _ path; do
      size="$(du -sh "${path}" | awk '{print $1}')"
      created="$(basename "${path}")"
      echo "${created}  ${size}  ${path}"
    done
