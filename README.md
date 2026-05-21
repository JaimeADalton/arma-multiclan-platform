# Arma Multiclan Platform

Plataforma web para gestionar clanes, usuarios y operaciones de Arma 3 y Arma Reforger con foco en despliegue Docker, portabilidad y operación comunitaria.

## Estado actual

El proyecto está funcional y desplegable con `docker compose`.

Incluye:
- autenticación local y login/vinculación con Discord;
- catálogo de juegos administrable;
- clanes con avatar, edición, soft-delete y restauración;
- usuarios con roles, permisos efectivos y overrides;
- eventos públicos y privados con ciclo `DRAFT -> PUBLISHED -> REGISTRATION_OPEN -> REGISTRATION_CLOSED -> FINISHED -> ATTENDANCE_CLOSED`;
- invitaciones de clanes a eventos privados;
- escuadras, slots, reservas por clan y plantillas de escuadra;
- asistencia multi-clan: cada lider reporta solo sus miembros, admin ve todo;
- historico visible de participantes archivados y limpieza segura de datos operativos;
- share público de eventos;
- briefing HTML, briefing PDF y modset HTML;
- integraciones por clan: Notion y Discord webhook, con secretos cifrados y aislamiento por clan;
- outbox de notificaciones por clan;
- auditoria visible y filtrable;
- backups operativos con manifest y checksums;
- observabilidad con requestId, health extendido y `/metrics` protegido;
- CI versionado con backend, frontend, Docker build y Playwright smoke;
- zona horaria por usuario;
- onboarding de registro con solicitud de nuevo clan;
- aprobación administrativa que crea automáticamente el clan y convierte al solicitante en líder del clan;
- QA backend/frontend para flujos críticos.

## Stack

- Backend: Node.js, TypeScript, Express 5, Prisma, PostgreSQL
- Frontend: React, TypeScript, Vite, TanStack Query, Zustand, Tailwind
- Infra: Docker, Docker Compose, Nginx

## Arranque rápido

### Opción recomendada

```bash
./scripts/first-up.sh
```

Ese script:
- crea `.env` desde `.env.example` si falta;
- genera `JWT_SECRET` si sigue con el placeholder;
- limpia `node_modules` y `dist` locales;
- ejecuta `docker compose up --build -d`;
- limpia imágenes colgantes;
- muestra el estado final.

### Opción manual

```bash
cp .env.example .env
docker compose up --build -d
```

## Servicios por defecto

- Frontend HTTP: `http://localhost:8080`
- Frontend HTTPS: `https://localhost:8000`
- Backend API: `http://localhost:3000`
- PostgreSQL: `localhost:5432`

## Variables importantes

Revisa en `.env` al menos:
- `POSTGRES_PASSWORD`
- `JWT_SECRET`
- `FRONTEND_URL`
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `DISCORD_REDIRECT_URI`
- `COOKIE_SECURE`
- `METRICS_TOKEN`

Para desarrollo local, `./scripts/first-up.sh` genera certificados TLS self-signed
si no existen en `docker/certs/`. No subas certificados ni claves privadas reales
al repositorio.

## Flujos relevantes

### Registro con clan existente

El usuario se registra, queda `PENDING` y debe ser validado por admin o líder de clan según corresponda.

### Registro solicitando nuevo clan

El usuario crea cuenta y genera una `ClanCreationRequest`.

Cuando un admin la aprueba:
- se crea el clan automáticamente;
- el usuario pasa a `ACTIVE`;
- el usuario queda asignado al clan;
- el usuario pasa a `CLAN_LEADER`.

### Eventos privados

Un evento privado puede ser visible para:
- admins;
- clan creador;
- clanes invitados;
- clanes con escuadras reservadas;
- clanes con slots ocupados o asistencia historica registrada.

### Integraciones por clan

Cada clan configura sus conectores propios. Notion conserva compatibilidad con los endpoints actuales, pero internamente queda reflejado en el centro de integraciones. Discord webhook se usa para notificaciones; Google Calendar queda definido pero deshabilitado.

### Backups

```bash
cd backend
npm run backup:create
npm run backup:verify -- /root/backups/arma-multiclan-platform/<timestamp>
```

## QA y validación

Backend:

```bash
scripts/ci-backend.sh
```

Frontend:

```bash
scripts/ci-frontend.sh
```

Smoke e2e:

```bash
scripts/ci-e2e.sh
```

La validación más reciente del proyecto incluye arranque limpio en Docker desde copia tipo clon y verificación de servicios sanos.

## Estructura

```text
backend/     API, Prisma, servicios, tests
frontend/    aplicación React
docker/      certificados y utilidades de despliegue
docs/        documentación puntual
scripts/     automatización operativa
```

## Archivos útiles

- [DEPLOYMENT.md](DEPLOYMENT.md): despliegue y operación
- [CHANGELOG.md](CHANGELOG.md): resumen del estado entregado
- [MANUAL_DE_CAMBIOS.md](MANUAL_DE_CAMBIOS.md): síntesis funcional de lo implementado
- [docs/discord-integration.md](docs/discord-integration.md): flujo Discord
- [docs/admin-guide.md](docs/admin-guide.md): guia admin
- [docs/leader-guide.md](docs/leader-guide.md): guia lider
- [docs/runbook.md](docs/runbook.md): operacion diaria
- [docs/permissions.md](docs/permissions.md): permisos efectivos
- [docs/event-lifecycle.md](docs/event-lifecycle.md): ciclo de evento
- [docs/integrations.md](docs/integrations.md): conectores por clan
- [docs/backup-restore.md](docs/backup-restore.md): backup y restore
- [docs/testing-ci.md](docs/testing-ci.md): pruebas y CI
- [docs/troubleshooting.md](docs/troubleshooting.md): diagnostico
- [docs/roadmap.md](docs/roadmap.md): trabajo pendiente actual

## Notas operativas

- No hace falta guardar `node_modules` ni `dist`.
- Los datos persistentes viven en volúmenes Docker.
- Para levantar stacks de prueba en paralelo, cambia `POSTGRES_VOLUME_NAME` y
  `BACKEND_UPLOADS_VOLUME_NAME`; si no, compartirán los datos del despliegue principal.
- Si quieres reinicio total de datos, usa `docker compose down -v`.
- Para mover el proyecto a otra máquina puedes generar un paquete portable con `./scripts/create-transfer-tar.sh`.
- El paquete excluye `.git`, `node_modules`, `dist` y caches regenerables. La configuración de `.env` sí se incluye si existe en el árbol.
