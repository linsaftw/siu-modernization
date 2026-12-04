# STRIDE: amenaza -> control -> test

Alcance: API propia `/api/demo/v1/...` y backend Node en `backend-node/src/modules/`. Datos sinteticos unicamente.

Estado de los tests: todo lo marcado `NOT_RUN` no se ejecuto en esta pasada.

| ID | Categoria | Amenaza | Control | Test asociado | Estado |
|---|---|---|---|---|---|
| S-01 | Spoofing | Acceso a rutas protegidas sin sesion | Filtro de seguridad en `acceso` (Java); autenticacion en plugins Node | Tests de `acceso` (Java); pruebas de auth en `backend-node/src/modules/inscripcion` | NOT_RUN |
| S-02 | Spoofing | Sesion expirada aceptada como valida | Respuesta 401 ante sesion expirada (commit `d70d7e5`) | Revisar en `acceso` al cambiar seguridad | NOT_RUN |
| T-01 | Tampering | POST sin token CSRF | Token CSRF y cookie de sesion obligatorios en POST | Tests de inscripcion con token (commit `caccd38`) | NOT_RUN |
| T-02 | Tampering | Migraciones irreversibles | Cada migracion Flyway tiene `U` en `db/rollback/` | Revision de rangos y pares U/V | NOT_RUN |
| R-01 | Repudiation | Operaciones de inscripcion o pago sin trazabilidad | Clave idempotente (ADR 0003) | Pruebas de idempotencia de inscripcion y pagos | NOT_RUN |
| I-01 | Information disclosure | Celdas de tablero con grupos menores a k=5 | Supresion k-anonimato en tablero W02 (commit `59d0a99`, ADR 0011) | Tests de supresion del tablero | NOT_RUN |
| I-02 | Information disclosure | Datos reales en fixtures o logs | Solo datos sinteticos (`CLAUDE.md`, `.env` no versionado) | Revision de fixtures en `fixtures/` | NOT_RUN |
| D-01 | Denial of service | Carrera sobre cupos y sobrecupo | Bloqueo de fila en PostgreSQL en la reserva (commit `7853a9f`) | Prueba de concurrencia de cupos | NOT_RUN |
| D-02 | Denial of service | Reintentos duplicados saturan la operacion | Idempotencia por clave | Pruebas de reintento | NOT_RUN |
| E-01 | Elevation of privilege | Catch-all de seguridad en modulo ajeno que anula `acceso` | Prohibido por regla de cadena de filtros (commit `fdfd673`, ADR 0013) | Revision de cadena de filtros | NOT_RUN |
| E-02 | Elevation of privilege | Bypass de permisos por modificacion de hooks | Hook `guard.sh` bloquea comandos peligrosos; sin bypass en `.claude/settings.json` | `test-guard`, `test-hooks` (scripts DX) | PASS en pasada DX previa, no re-ejecutado |
