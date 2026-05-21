# Permisos

El backend es la autoridad. El frontend solo oculta acciones que el backend rechazaria.

## Permisos nuevos

- `integration.manage`: configurar conectores del clan.
- `notification.manage`: configurar outbox y reintentos del clan.
- `audit.view`: ver auditoria global si es admin o reducida al clan si es lider.
- `backup.manage`: reservado a administradores.

## Permisos efectivos

`GET /api/users/:id/effective-permissions` devuelve:

- rol base;
- permisos del rol;
- overrides;
- permisos efectivos;
- razon por permiso.

Los overrides delegables siguen limitados a permisos de alcance clan.
