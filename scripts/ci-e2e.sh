#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-arma-ci-e2e-$(date +%s)}"

export COMPOSE_PROJECT_NAME="${PROJECT_NAME}"
export POSTGRES_USER="${POSTGRES_USER:-arma_user}"
export POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-arma_password_ci}"
export POSTGRES_DB="${POSTGRES_DB:-arma_platform_ci}"
export JWT_SECRET="${JWT_SECRET:-ci-jwt-secret-change-me-0123456789abcdef}"
export POSTGRES_PORT="${POSTGRES_PORT:-55433}"
export BACKEND_PORT="${BACKEND_PORT:-3301}"
export FRONTEND_HTTP_PORT="${FRONTEND_HTTP_PORT:-8181}"
export FRONTEND_PORT="${FRONTEND_PORT:-9444}"
export FRONTEND_URL="${FRONTEND_URL:-https://127.0.0.1}"
export CORS_EXTRA_ORIGINS="${CORS_EXTRA_ORIGINS:-https://127.0.0.1:${FRONTEND_PORT}}"
export POSTGRES_VOLUME_NAME="${PROJECT_NAME}-postgres"
export BACKEND_UPLOADS_VOLUME_NAME="${PROJECT_NAME}-uploads"
export VITE_API_URL="${VITE_API_URL:-/api}"

cleanup() {
  docker compose -f "${ROOT_DIR}/docker-compose.yml" down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker compose -f "${ROOT_DIR}/docker-compose.yml" up -d --build

docker run --rm \
  --network host \
  -v "${ROOT_DIR}/frontend:/work" \
  -w /work \
  -e PLAYWRIGHT_BASE_URL="${PLAYWRIGHT_BASE_URL:-https://127.0.0.1:${FRONTEND_PORT}}" \
  mcr.microsoft.com/playwright:v1.60.0-noble \
  sh -lc "npm ci --no-audit --no-fund && npx playwright test"
