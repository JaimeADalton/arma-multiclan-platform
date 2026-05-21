# Roadmap

## Estado

El antiguo `TODO.txt` describia la primera integracion Notion por clan. Esa base ya evoluciono: ahora hay centro de integraciones por clan, asistencia multi-clan, higiene de datos, backups, auditoria, observabilidad y CI.

## Pendiente recomendado

- Completar transporte SMTP real para notificaciones por email.
- Ampliar smoke e2e con datos fixture para lider y usuario normal.
- Anadir jobs programados para procesar outbox de notificaciones pendientes.
- Definir proveedor `GOOGLE_CALENDAR` cuando haya requisitos de calendario.
- Anadir panel visual de metricas con Prometheus/Grafana si la operacion lo requiere.
