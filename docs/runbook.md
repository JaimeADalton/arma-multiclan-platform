# Runbook Operativo

## Salud

```bash
curl http://localhost:3000/health
```

El health comprueba API, DB y escritura en uploads. Dependencias opcionales como Discord o SMTP pueden figurar como no configuradas sin degradar el servicio principal.

## Metricas

```bash
curl -H "Authorization: Bearer $METRICS_TOKEN" http://localhost:3000/metrics
```

Sin `METRICS_TOKEN`, `/metrics` devuelve 404.

## Backups

```bash
cd backend
npm run backup:create
npm run backup:list
npm run backup:verify -- /root/backups/arma-multiclan-platform/<timestamp>
npm run backup:restore-dry-run -- /root/backups/arma-multiclan-platform/<timestamp>
```

## Reparacion de higiene

```bash
cd backend
npm run data:hygiene:report
npm run data:hygiene:repair -- --apply
```

`--apply` exige backup reciente salvo `--force-without-backup`.
