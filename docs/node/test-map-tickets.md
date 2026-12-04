# Mapa de tests: tickets (port Node de AI01)

Oraculo: `backend/src/main/java/ar/linsaftw/demo/tickets/` y `backend/src/test/java/ar/linsaftw/demo/tickets/TicketPipelineIntegracionTest.java`.
Codigo: `backend-node/src/modules/tickets/`. Tests: `backend-node/tests/tickets/`.

## Archivos

| Archivo Node | Equivalente Java |
|---|---|
| `dominio.ts` | `TicketStatus`, `TicketSource`, `Decision`, `Stage`, `TicketPipelineService` (severidad, borrador) |
| `catalogo.ts` | `CheckCatalog`, `SyntheticCheck`, redondeo BigDecimal sobre texto |
| `repositorio.ts` | puerto de persistencia + adaptador pg sobre `tk_ticket_run`, `tk_stage_event`, `tk_approval` |
| `servicio.ts` | `TicketPipelineService` (create, advance, decide, view, runToReview) |
| `dtos.ts` | anotaciones Jakarta de `TicketRequest` y `DecisionRequest` |
| `index.ts` | `TicketPipelineController` (plugin Fastify, sin tocar `main.ts`) |

## Casos cubiertos

| Caso | Archivo de test | Oraculo Java |
|---|---|---|
| Redondeo DOWN/HALF_UP sobre texto, negativos, cero, 9.95 -> 10.0 | `catalogo.test.ts` | `notas.redondeo.media-hacia-arriba` |
| Chequeo cupos: buggy toma el 2o valor, fixed el minimo, errores tipo Java | `catalogo.test.ts` | `cupos.ultimo-cupo` |
| Severidad HIGH por sobreventa/crash/perdida/pierde, MEDIUM resto | `catalogo.test.ts` | `SEVERE` |
| Orden fijo de etapas y terminales | `catalogo.test.ts` | `Stage`, `TicketStatus.terminal` |
| Pipeline completo hasta PR_DRAFTED con evidencia roja y verde | `servicio.test.ts` | `fullPipelineReachesDraftWithRedThenGreenEvidence` |
| Triage sin acciones externas | `servicio.test.ts` | `publicTicketIsTriaged...` |
| Idempotencia de create (201/200) y 409 por contenido distinto | `servicio.test.ts`, `plugin.test.ts` | `createIsIdempotent...` |
| Modulo fuera de alcance y checkId desconocido (422) | `servicio.test.ts` | `unknownCheckOrModuleIsRejected...` |
| Sintoma no reproducible: FAILED en REPRODUCE, sin borrador | `servicio.test.ts` | `nonReproducibleSymptom...` |
| expectedStatus distinto: 409 sin ejecutar etapa | `servicio.test.ts`, `plugin.test.ts` | `concurrentAdvance...` (parte de 409) |
| Avances concurrentes con expectedStatus: una sola triage | `servicio.test.ts` | `concurrentAdvanceWithExpectedStatusRunsTriageOnce` |
| Decision solo en PR_DRAFTED, APPROVED terminal | `servicio.test.ts`, `plugin.test.ts` | `humanDecisionIsOnlyAllowed...` |
| Decision exige ROLE_MAINTAINER (403) | `plugin.test.ts` | `TicketPipelineController.decide` |
| 401 sin sesion, 400 cuerpo/UUID invalido, 404 run inexistente | `plugin.test.ts` | ProblemDetail de Spring |
| Validacion de patrones y tamanos de TicketRequest / DecisionRequest | `plugin.test.ts` | anotaciones Jakarta |

Repositorio de tests: `tests/tickets/memoria.ts` implementa el puerto `RepositorioTickets` en memoria
con transacciones serializadas y rollback por snapshot. No es un mock de la base para reglas de
idempotencia de PostgreSQL: el `SELECT ... FOR UPDATE` y el `on conflict` reales NO estan probados aqui.

## No verificado (pendiente)

- Adaptador `repositorio.ts` contra PostgreSQL 17 real (equivalente a `TicketPipelineIntegracionTest`
  con Testcontainers). Requiere base aislada por run en el PostgreSQL compartido; no se corrio.
- Esquema: el DDL vive en la migracion Java `V1100__tickets_pipeline.sql`. Node no tiene migracion propia
  para tickets; si el runtime Node corre sobre una base sin la V1100, las consultas fallaran.
- Composicion: el plugin requiere un `PoolSql` (pg.Pool) en el punto de arranque; no se registro en `main.ts`.
- Rol de creacion: el oraculo Java no exige ROLE_MAINTAINER en `create` ni en `stages/*`; el port mantiene
  esa paridad. `routes.tsv` (ids 140-144) dice lo contrario y queda como discrepancia a decidir.
