---
paths:
  - "backend/**"
---
# Reglas backend (Java 25, Spring Boot 4.0.10)
- Java es referencia/oráculo, no el runtime activo por defecto. No asumir equivalencia funcional por compilación.
- Migraciones nuevas deben cumplir el rango, tener rollback y prueba de integración con PostgreSQL; no editar migraciones ya aplicadas.
- Suites pesadas y Docker: un owner/lock global; sin ciclos de `up`/`down` por test ni limpieza global.

- Paquete por modulo: `backend/src/main/java/ar/linsaftw/demo/<modulo>/`. Codigo compartido solo en `comun/` y solo el coordinador lo cambia.
- Migracion nueva: `backend/src/main/resources/db/migration/V<rango>__<modulo>_<tema>.sql` y su `U<rango>__...sql` en `db/rollback/`. Rango segun CLAUDE.md.
- Consultas SQL en text blocks: revisar espacios finales y separacion antes de `WHERE`/`FROM`. Probar con Testcontainers PostgreSQL 17 (`8c6d548`, `936675e`).
- Tests de integracion con PostgreSQL real (Testcontainers). No agregar H2.
- Tests que hacen POST: enviar token CSRF y cookie de sesion (`caccd38`).
- Sesion expirada: 401 (`d70d7e5`). No cambiar la estrategia de `acceso` sin test de expiracion.
- Clock: inyectar el bean unico de `comun` (`cb3517d`). No declarar otro bean `Clock`.
- Montos y notas: `BigDecimal` con escala fija. Nunca `double`.
- Tablero W02: no exponer grupos con menos de k=5 personas (`59d0a99`).
- Cupos con bloqueo de fila en PostgreSQL; idempotencia con clave (ADR 0003).
- Verificar: `make verify-backend` (o `T=NombreTest make verify-backend`). El gate falla si hay cero tests o falta el reporte Surefire/Failsafe.
- Dependencias: no tocar `pom.xml`; pedirlas en `docs/swarm/deps-requests.md`.
