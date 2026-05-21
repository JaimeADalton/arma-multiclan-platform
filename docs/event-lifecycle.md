# Ciclo De Evento

## Estados

- `DRAFT`: preparacion interna.
- `PUBLISHED`: visible, sin inscripcion abierta.
- `REGISTRATION_OPEN`: permite ocupar, liberar y gestionar slots.
- `REGISTRATION_CLOSED`: conserva el evento visible, pero bloquea slots.
- `FINISHED`: permite registrar asistencia.
- `ATTENDANCE_CLOSED`: bloquea asistencia, genera snapshots y dispara sync automatica de Notion si aplica.

## Transiciones principales

`DRAFT -> PUBLISHED -> REGISTRATION_OPEN -> REGISTRATION_CLOSED -> FINISHED -> ATTENDANCE_CLOSED`

Tambien se permite reabrir inscripciones desde `REGISTRATION_CLOSED` a `REGISTRATION_OPEN`.
