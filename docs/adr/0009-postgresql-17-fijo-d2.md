# ADR 0009: PostgreSQL 17 fijo (D2)

Estado: aceptada (2026-12-03).

## Contexto

`docs/CONTRACTS.md` fija Testcontainers con PostgreSQL 17 y prohíbe H2. `docker-compose.yml` usa `postgres:17.12-alpine3.23@sha256:…`. El `README.md` (sección limitaciones) registra que las pruebas usan la etiqueta `postgres:17` sin digest.

## Decisión

- **PostgreSQL 17 es la única versión soportada** para desarrollo, tests y demo (D2).
- Compose fija la imagen por tag y digest. Testcontainers debe fijar el mismo tag y digest; hasta que se haga, la discrepancia queda registrada como deuda.
- Ninguna prueba de integración usa H2 ni bases embebidas.
- Migraciones Flyway por rangos de módulo (CONTRACTS §Backend), con `U` documentado en `db/rollback/`.

## Consecuencias

- Las corridas con `scripts/dev.sh backend` dependen de Docker para Testcontainers.
- Cambiar a otra versión mayor requiere ADR nuevo y re-ejecutar `InteropPostgresTest` y las pruebas de concurrencia (`InscripcionConcurrenciaTest`), que dependen de `SELECT … FOR UPDATE`.
