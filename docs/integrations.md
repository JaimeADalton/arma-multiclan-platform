# Integraciones

## Principio

Toda integracion pertenece a un clan. Un clan no puede leer, probar ni ejecutar conectores de otro.

## Proveedores

- `NOTION`: proveedor real, compatible con endpoints legacy `/clans/:id/notion`.
- `DISCORD_WEBHOOK`: proveedor real para notificaciones.
- `GOOGLE_CALENDAR`: definido pero deshabilitado hasta tener requisitos.

## Endpoints

- `GET /api/clans/:id/integrations`
- `PUT /api/clans/:id/integrations/:provider`
- `POST /api/clans/:id/integrations/:provider/test`

Los secretos se cifran con la utilidad existente de AES-GCM. La API solo devuelve configuracion publica y valores enmascarados.
