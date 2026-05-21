#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-arma-ci-$(date +%s)}"
POSTGRES_USER="${POSTGRES_USER:-arma_user}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-arma_password_ci}"
POSTGRES_DB="${POSTGRES_DB:-arma_platform_ci}"

export COMPOSE_PROJECT_NAME="${PROJECT_NAME}"
export POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB
export JWT_SECRET="${JWT_SECRET:-ci-jwt-secret-change-me-0123456789abcdef}"
export POSTGRES_PORT="${POSTGRES_PORT:-55432}"
export BACKEND_PORT="${BACKEND_PORT:-3300}"
export FRONTEND_HTTP_PORT="${FRONTEND_HTTP_PORT:-8180}"
export FRONTEND_PORT="${FRONTEND_PORT:-9443}"
export POSTGRES_VOLUME_NAME="${PROJECT_NAME}-postgres"
export BACKEND_UPLOADS_VOLUME_NAME="${PROJECT_NAME}-uploads"

cleanup() {
  docker compose -f "${ROOT_DIR}/docker-compose.yml" down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker compose -f "${ROOT_DIR}/docker-compose.yml" up -d postgres

docker run --rm \
  --network "${PROJECT_NAME}_default" \
  -v "${ROOT_DIR}/backend:/app" \
  -w /app \
  -e DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}" \
  -e JWT_SECRET="${JWT_SECRET}" \
  node:20-bookworm \
  sh -lc "npm ci --no-audit --no-fund && node ./node_modules/prisma/build/index.js generate && node ./node_modules/prisma/build/index.js migrate deploy && npm test"
