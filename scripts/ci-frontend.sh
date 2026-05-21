#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

docker run --rm \
  -v "${ROOT_DIR}/frontend:/app" \
  -w /app \
  -e VITE_API_URL="${VITE_API_URL:-http://localhost:3000/api}" \
  node:20-alpine \
  sh -lc "npm ci --no-audit --no-fund && npm run lint && npm run test:unit -- --run && npm run build"
