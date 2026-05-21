# Guia Admin

## Responsabilidades

- Validar usuarios, revisar solicitudes de clan y mantener roles.
- Gestionar juegos, eventos, clanes y auditoria global.
- Ver y corregir incidencias con backups recientes antes de cualquier reparacion con datos reales.

## Operacion diaria

1. Revisar dashboard y solicitudes pendientes.
2. Revisar auditoria en `/audit` si hay acciones inesperadas.
3. Confirmar que `/health` responde `OK`.
4. Usar `npm test` backend y `npm run build` frontend antes de despliegues.

## Acciones criticas

- Cambios de rol, estado, permisos, integraciones y eventos quedan auditados.
- Backups manuales se crean con `cd backend && npm run backup:create`.
- Reparaciones con `--apply` deben tener backup reciente o usar `--force-without-backup` de forma explicita.
