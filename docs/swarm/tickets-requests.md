# tickets (AI01) - pedidos al coordinador

- Seguridad comun: `spring-boot-starter-security` ya esta en el pom. Sin configuracion de `SecurityFilterChain` todos los endpoints `/api/demo/v1/tickets/**` responden 401. Pedimos a comun un filtro para este prefijo con autenticacion de demo y rol `ROLE_MAINTAINER` (el controlador exige ese rol para `POST .../decision`).
- Contrato OpenAPI: pedimos al coordinador agregar a `contracts/demo-v1.yaml` las rutas listadas en el modulo (POST /runs, GET /runs/{id}, POST /runs/{id}/stages/next, POST /runs/{id}/stages/run, POST /runs/{id}/decision).
- Rollback: `backend/src/main/resources/db/rollback/U1100__tickets_pipeline.sql` es la convencion propuesta; confirmar ubicacion oficial.
- Dependencias: ninguna nueva. Se usa Testcontainers PostgreSQL 17 (fijado en el test del modulo).
