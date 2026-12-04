# simulador (W03): pedidos al coordinador

Estado: implementado en `feature/simulador`. Compila (`compile` y `test-compile`). La suite de integracion no se ejecuto por instruccion del modulo.

## Contrato
- Pedido: agregar a `contracts/demo-v1.yaml` los endpoints de `/api/demo/v1/simulador/*` (ver `backend/src/main/java/ar/linsaftw/demo/simulador/SimuladorControlador.java`).
- Namespace: no se usa `/rest/v1` ni `/rest/v2`.

## Dependencias
- Ninguna nueva. El modulo usa `spring-boot-starter-data-jpa` (JdbcClient, incluido en el starter JDBC), `spring-boot-starter-validation`, Flyway y Testcontainers, todos ya presentes en `pom.xml`.

## Seguridad y roles
- Pedido a `acceso` (G04): autorizacion por rol para escrituras (analista/administrador). Este modulo no agrega `SecurityConfig` ni `@PreAuthorize` porque no existe configuracion comun. Hoy cualquier usuario autenticado puede escribir.
- CSRF: los POST/PUT requieren token CSRF (default de Spring Security).

## Esquema
- Migracion `V900__simulador_esquema.sql` (rango 900-999). Rollback en `backend/src/main/resources/db/rollback/U900__simulador_esquema.sql`.
- Tablas `sim_*`: escenario, docente, comision, restriccion, corrida.
- Sin dependencias de FK a otros modulos.

## Gaps conocidos
- Sin Idempotency-Key en las altas (no lo exige SPEC para W03).
- Sin paginacion en listados (volumen esperado bajo).
- Sin endpoint de borrado de restricciones ni de comisiones.
- Sin seed de fixtures del simulador en `fixtures/` (datos sinteticos de prueba se generan en tests con semilla 2027).
- Tests de integracion escritos y compilan, pendientes de ejecucion en la corrida del coordinador.
