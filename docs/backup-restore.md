# Backup Y Restore

## Crear

```bash
cd backend
npm run backup:create
```

El backup queda en `/root/backups/arma-multiclan-platform/<timestamp>/` con:

- `database.dump` en formato custom de `pg_dump`;
- `uploads.tar.gz`;
- copia del proyecto sin `node_modules` ni `dist`;
- `.env` enmascarado si existe;
- `manifest.json`;
- `checksums.sha256`.

## Verificar

```bash
cd backend
npm run backup:verify -- /root/backups/arma-multiclan-platform/<timestamp>
```

## Restore dry-run

```bash
cd backend
npm run backup:restore-dry-run -- /root/backups/arma-multiclan-platform/<timestamp>
```

El dry-run valida dump y extraccion sin tocar la base real.
