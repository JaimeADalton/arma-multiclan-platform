Perfecto. Entonces conviene rehacerlo como una guía práctica para trabajar bien con PostgreSQL dentro de Docker en este proyecto, no como un registro de errores. La idea es que te sirva como referencia operativa: entrar, inspeccionar, consultar, limpiar datos de prueba y corregir registros con seguridad.

Aquí va una versión más útil, orientada a procedimiento correcto.

---

# Guía práctica de administración de PostgreSQL en Docker

## Proyecto Arma Multiclan Platform

Esta guía explica cómo acceder correctamente a la base de datos PostgreSQL del proyecto, consultar información, inspeccionar tablas, borrar datos de prueba y actualizar registros de forma segura desde la terminal.

Está pensada para un uso manual en entorno de servidor, cuando necesitas revisar o corregir datos directamente en la base de datos.

---

## 1. Identificar el contenedor de PostgreSQL

Lo primero es comprobar qué contenedores están levantados:

```bash
docker ps
```

Busca el contenedor de PostgreSQL. En este proyecto aparece como:

```bash
arma-multiclan-platform-postgres-1
```

Ese es el contenedor al que hay que entrar para usar `psql`.

---

## 2. Acceder al contenedor

Para abrir una shell dentro del contenedor de PostgreSQL:

```bash
docker exec -it arma-multiclan-platform-postgres-1 bash
```

Una vez dentro del contenedor, ya puedes lanzar el cliente de PostgreSQL.

---

## 3. Conectarse a la base de datos

El comando correcto para entrar en la base de datos es:

```bash
psql -U arma_user -W -d arma_platform
```

Donde:

* `-U arma_user` indica el usuario de base de datos.
* `-W` obliga a introducir contraseña.
* `-d arma_platform` indica la base de datos.

Si todo va bien, verás algo como:

```text
psql (16.13)
Type "help" for help.
```

Y el prompt cambiará a:

```text
arma_platform=#
```

Desde ese momento ya estás dentro de `psql`.

---

## 4. Ver las tablas disponibles

Para listar las tablas del esquema actual:

```sql
\dt
```

En este proyecto verás tablas como:

* `"User"`
* `"Event"`
* `"Squad"`
* `"Slot"`
* `"Clan"`
* `"FeedbackItem"`

Este comando es el punto de partida cuando quieres orientarte dentro del esquema.

---

## 5. Entender una regla clave del proyecto: tablas y columnas con comillas

Este esquema usa nombres con mayúsculas y camelCase, por ejemplo:

* `"Event"`
* `"User"`
* `"Squad"`
* `"eventId"`
* `"userId"`
* `"createdAt"`

En PostgreSQL, cuando un identificador fue creado con mayúsculas, debes escribirlo entre comillas dobles.

Por tanto, en este proyecto la forma correcta es:

```sql
SELECT id, name FROM "Event";
SELECT id, nickname FROM "User";
SELECT id, name, "eventId" FROM "Squad";
SELECT id, role, "userId", "status" FROM "Slot";
```

Esta práctica es fundamental. Si trabajas siempre así, evitarás la mayoría de los problemas al consultar.

---

## 6. Inspeccionar la estructura de una tabla

Antes de tocar datos, conviene ver bien cómo está definida la tabla. Para eso:

```sql
\d "Event"
```

O por ejemplo:

```sql
\d "User"
\d "Squad"
\d "Slot"
\d "FeedbackItem"
\d "Clan"
```

Este comando permite ver:

* columnas
* tipos de datos
* claves primarias
* índices
* claves foráneas
* comportamiento al borrar registros relacionados

Esto es muy importante porque te permite entender qué pasará si borras o actualizas algo.

Por ejemplo, en `"Squad"` puedes comprobar que `"eventId"` referencia a `"Event"` con borrado en cascada. Eso significa que si eliminas un evento, también desaparecerán automáticamente sus escuadras asociadas.

---

## 7. Consultar datos de forma limpia

Cuando quieras revisar contenido, empieza por consultas simples y legibles.

### Ver eventos

```sql
SELECT id, name FROM "Event";
```

### Ver usuarios

```sql
SELECT id, nickname FROM "User";
```

### Ver clanes

```sql
SELECT id, name FROM "Clan";
```

### Ver escuadras

```sql
SELECT id, name, "eventId" FROM "Squad";
```

### Ver slots

```sql
SELECT id, role, "squadId", "userId", "status" FROM "Slot";
```

La recomendación es no empezar con `SELECT *` salvo que realmente necesites todo. Para revisar y tomar decisiones, suele ser mejor seleccionar solo las columnas importantes.

---

## 8. Revisar relaciones antes de borrar

Antes de eliminar cualquier registro, revisa primero su estructura con `\d`.

Por ejemplo:

```sql
\d "Event"
```

Si en la sección de referencias ves algo como:

```text
FOREIGN KEY ("eventId") REFERENCES "Event"(id) ON DELETE CASCADE
```

significa que al borrar un evento se eliminarán automáticamente registros dependientes, como escuadras, ausencias, asistencias o snapshots vinculados a ese evento.

Esto no es un error: es parte del diseño. Pero hay que saberlo antes de ejecutar el `DELETE`.

---

## 9. Borrar registros de prueba de forma segura

La forma correcta de borrar datos es siempre en dos pasos.

Primero, revisar qué registros quieres eliminar:

```sql
SELECT id, name FROM "Event";
```

Después, borrar solo los IDs concretos:

```sql
DELETE FROM "Event"
WHERE id IN (
  '523e2099-9240-41f6-95b5-7d38d36acc4a',
  '56a9fc4c-c6c9-4a1d-b083-b86f1b1fe2a2'
);
```

Igual con usuarios:

```sql
DELETE FROM "User"
WHERE id IN (
  '7918157a-fe12-470f-8a33-aacaaa5e7035',
  'be59328e-f46c-4a5a-bb2e-8d98542f56ee'
);
```

Y con clanes:

```sql
DELETE FROM "Clan"
WHERE id IN (
  '87b65f57-17ff-485c-8cc1-507de196ab33'
);
```

La clave aquí es sencilla: primero identificas, luego borras.

Nunca conviene borrar “a ojo”.

---

## 10. Regla práctica para IDs y UUID

En esta base de datos, los IDs aparecen como cadenas de texto tipo UUID. Cuando se usan en SQL, deben ir entre comillas simples:

```sql
WHERE id = '7061685c-ab92-49fb-9a78-2ca585ed15ab'
```

O en listas:

```sql
WHERE id IN ('id1', 'id2', 'id3')
```

Es una buena práctica universal dentro de este proyecto.

---

## 11. Limpiar tablas de prueba

Cuando quieras vaciar datos de una tabla de pruebas, primero revisa el contenido:

```sql
SELECT id, type, title FROM "FeedbackItem";
```

Y luego elimina:

```sql
DELETE FROM "FeedbackItem";
```

Esto borra todos los registros de la tabla.

Debe usarse solo cuando tengas claro que quieres dejarla vacía. En tablas sensibles, es mejor borrar por ID o por condición específica.

Por ejemplo, para borrar solo feedback antiguo o de prueba, sería preferible algo como:

```sql
DELETE FROM "FeedbackItem"
WHERE title ILIKE '%prueba%';
```

o bien por IDs concretos.

---

## 12. Consultar escuadras por evento

Cuando trabajes con escuadras, lo normal es necesitar saber a qué evento pertenecen. La forma correcta es:

```sql
SELECT id, name, "eventId" FROM "Squad";
```

Si quieres ver todas las escuadras de un evento concreto:

```sql
SELECT id, name, "eventId"
FROM "Squad"
WHERE "eventId" = 'df2fb91a-ced1-44d1-aa0f-897964bc788b';
```

Esto resulta mucho más útil que consultar toda la tabla sin filtrar.

---

## 13. Consultar slots por escuadra

Para revisar la composición de una escuadra, puedes filtrar los slots por `squadId`:

```sql
SELECT id, role, "userId", "status"
FROM "Slot"
WHERE "squadId" = '4ccf5a26-c6e9-48af-84ae-5d10c38aead7';
```

Con esta consulta puedes comprobar:

* qué roles existen
* qué slots están ocupados
* qué usuario tiene asignado cada slot
* si hay incoherencias entre `status` y `userId`

Es una consulta muy útil para soporte funcional y revisión de asignaciones.

---

## 14. Actualizar registros correctamente

Para modificar valores, conviene escribir siempre el `UPDATE` de forma explícita y ordenada.

Ejemplo: dejar un slot como libre.

```sql
UPDATE "Slot"
SET "status" = 'FREE'
WHERE "id" = '41f58d93-0d13-47e7-9e88-0ec02f9f7f39';
```

En este proyecto, esta forma es la más segura porque:

* entrecomillas correctamente la tabla y las columnas
* usas el valor textual del enum entre comillas simples
* limitas el cambio a un único registro por `id`

Después de actualizar, conviene verificar:

```sql
SELECT id, role, "userId", "status"
FROM "Slot"
WHERE "id" = '41f58d93-0d13-47e7-9e88-0ec02f9f7f39';
```

---

## 15. Comprobar el efecto de borrados en cascada

En este esquema hay relaciones con `ON DELETE CASCADE`. Esto permite limpiar automáticamente datos dependientes.

Por ejemplo, si borras un evento:

```sql
DELETE FROM "Event"
WHERE id = '7061685c-ab92-49fb-9a78-2ca585ed15ab';
```

Y la tabla `"Squad"` tiene una clave foránea hacia `"Event"` con borrado en cascada, entonces las escuadras asociadas a ese evento se eliminarán automáticamente.

Esto es útil cuando quieres limpiar datos de prueba completos sin tener que borrar manualmente cada tabla hija.

Aun así, lo recomendable es comprobar antes la relación con:

```sql
\d "Squad"
```

---

## 16. Secuencia recomendada de trabajo

Cuando tengas que revisar o corregir datos, esta es una secuencia limpia y fiable.

Primero entra al contenedor y a PostgreSQL:

```bash
docker ps
docker exec -it arma-multiclan-platform-postgres-1 bash
psql -U arma_user -W -d arma_platform
```

Después, dentro de `psql`:

```sql
\dt
\d "Event"
SELECT id, name FROM "Event";
```

Si vas a revisar escuadras:

```sql
\d "Squad"
SELECT id, name, "eventId" FROM "Squad";
```

Si vas a revisar slots:

```sql
\d "Slot"
SELECT id, role, "userId", "status" FROM "Slot" WHERE "squadId" = '...';
```

Si vas a borrar algo:

```sql
SELECT id, name FROM "Event" WHERE id = '...';
DELETE FROM "Event" WHERE id = '...';
```

Si vas a actualizar algo:

```sql
SELECT id, "status" FROM "Slot" WHERE id = '...';
UPDATE "Slot" SET "status" = 'FREE' WHERE "id" = '...';
SELECT id, "status" FROM "Slot" WHERE id = '...';
```

Ese patrón de “consultar antes, ejecutar, verificar después” es la forma correcta de trabajar.

---

## 17. Buenas prácticas para este proyecto

La forma más segura de operar manualmente sobre esta base de datos es seguir estas reglas.

Usa siempre comillas dobles en tablas y columnas con mayúsculas o camelCase. En este esquema es lo normal, no la excepción.

Haz siempre una inspección previa con `\d "Tabla"` antes de borrar o modificar registros. Así entiendes dependencias y restricciones.

Cuando elimines datos, filtra por `id` o por una condición muy concreta. Evita borrados generales salvo que sea una limpieza controlada de pruebas.

Después de cada `DELETE` o `UPDATE`, ejecuta una consulta de verificación. No des por hecho que el cambio quedó exactamente como querías.

Cuando trabajes con datos relacionados, piensa en cascadas. Borrar un evento puede afectar a muchas tablas derivadas.

Si vas a hacer una intervención sensible, trabaja dentro de una transacción:

```sql
BEGIN;

UPDATE "Slot"
SET "status" = 'FREE'
WHERE "id" = '41f58d93-0d13-47e7-9e88-0ec02f9f7f39';

SELECT id, "status" FROM "Slot"
WHERE "id" = '41f58d93-0d13-47e7-9e88-0ec02f9f7f39';

COMMIT;
```

O, si algo no convence:

```sql
ROLLBACK;
```

Esto es especialmente recomendable cuando estás corrigiendo datos manualmente en un entorno importante.

---

## 18. Plantillas útiles

Aquí tienes varias plantillas reutilizables.

### Ver estructura de una tabla

```sql
\d "NombreTabla"
```

### Consultar registros

```sql
SELECT id, name FROM "NombreTabla";
```

### Consultar por ID

```sql
SELECT * FROM "NombreTabla"
WHERE id = 'uuid-aqui';
```

### Borrar por ID

```sql
DELETE FROM "NombreTabla"
WHERE id = 'uuid-aqui';
```

### Borrar varios registros

```sql
DELETE FROM "NombreTabla"
WHERE id IN ('uuid1', 'uuid2', 'uuid3');
```

### Actualizar un campo

```sql
UPDATE "NombreTabla"
SET "campo" = 'valor'
WHERE "id" = 'uuid-aqui';
```

### Verificar tras actualizar

```sql
SELECT "id", "campo"
FROM "NombreTabla"
WHERE "id" = 'uuid-aqui';
```

---

## 19. Resumen operativo

Para trabajar bien en esta base de datos, lo importante no es memorizar errores, sino aplicar un método consistente:

entras al contenedor, te conectas a `psql`, inspeccionas la tabla, consultas lo necesario, verificas relaciones, ejecutas cambios concretos y compruebas el resultado.

En este proyecto, además, hay dos reglas de oro: usar comillas dobles en identificadores y revisar siempre las relaciones antes de borrar.

Eso te permite administrar la base de datos con criterio, sin improvisar y sin correr riesgos innecesarios.

Si quieres, te la convierto en una versión todavía más profesional, tipo SOP interno, con secciones de “Objetivo”, “Alcance”, “Procedimiento” y “Checklist final”.

