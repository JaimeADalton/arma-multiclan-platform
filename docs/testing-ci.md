# Testing Y CI

## Local Docker

```bash
scripts/ci-backend.sh
scripts/ci-frontend.sh
scripts/ci-e2e.sh
```

Los scripts usan `COMPOSE_PROJECT_NAME`, volumenes y puertos aislados.

## Backend

```bash
docker run --rm -v "$PWD/backend:/app" -w /app -e JWT_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef node:20-bookworm sh -lc "npm test"
```

## Frontend

```bash
docker run --rm -v "$PWD/frontend:/app" -w /app node:20-bookworm sh -lc "npm run test:unit -- --run && npm run build"
```

## CI

`.github/workflows/ci.yml` ejecuta backend, frontend, Docker build y smoke Playwright en stacks aislados.
