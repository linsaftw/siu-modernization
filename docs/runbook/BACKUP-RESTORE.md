# Backup y restore

Herramientas locales para bases sintéticas autorizadas únicamente. No apuntar a producción ni a una base externa sin autorización.

## Backup

`scripts/db/backup.sh <ruta/nueva.dump>` genera un archivo PostgreSQL custom (`pg_dump -Fc`), comprueba que sea legible con `pg_restore --list` y crea `<ruta/nueva.dump>.sha256`. Por defecto usa `siu-test-pg`/`siu_test`; alternativamente `SIU_DB_URL` selecciona una conexión URL o `PGHOST`/variables `PG*` seleccionan una conexión libpq y `SIU_DB_NAME` la base. La ruta debe ser nueva.

## Restore aislado

`scripts/db/restore.sh <ruta/backup.dump> <base-nueva>` verifica el SHA-256 y solo acepta nombres reconocidos por `scripts/lib/seguro.sh`. La base debe no existir; el script no borra ni reemplaza bases. El destino usa `SIU_DB_ADMIN_URL` o variables libpq; sin ellas, usa el PostgreSQL local `siu-test-pg`. Restore nunca se dirige a la base origen por inferencia. Conserva la base creada si el restore falla: inspeccionarla manualmente y elegir otro nombre antes de reintentar. Muestra conteos de tablas públicas e historial Flyway cuando está disponible.

## Preflight

`scripts/db/upgrade-preflight.sh` es de solo lectura. Reporta versión Flyway, tablas, extensiones, encoding, collation, ctype y zona horaria. Si el historial o su versión no se reconoce, devuelve `NO-MIGRAR` y exit 3. La inspección descriptiva no certifica compatibilidad ni autoriza migración.

Evidencia ejecutada aquí: solo comprobaciones estáticas de shell; el restore smoke requiere PostgreSQL sintético autorizado y queda pendiente.
