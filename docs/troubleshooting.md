# Troubleshooting

## Error de permisos

1. Revisar `/api/users/:id/effective-permissions`.
2. Confirmar rol, clan y overrides.
3. Revisar `/audit` para ver el ultimo rechazo o cambio.

## Evento no visible

Un evento privado es visible para admin, owner, invitado, clan con escuadra reservada, clan con slot ocupado o clan con asistencia registrada.

## Asistencia con usuarios inexistentes

Ejecutar:

```bash
cd backend
npm run data:hygiene:report
```

Los usuarios archivados historicos deben aparecer como solo lectura; los operativos se limpian con reparacion controlada.

## Mermaid o comunicaciones no renderiza

Recargar pagina. Si persiste, copiar fuente Mermaid desde el panel de error y revisar caracteres especiales.
