# ADR 0012: Pipeline de tickets (AI01) con etapas fijas y aprobación humana

- **Estado:** aceptada para la demo (AI01). Sin modelo de lenguaje en el camino de ejecución.
- **Fecha:** 2026-12-04

## Contexto

AI01 (SPEC §5) pide un flujo ticket → triage → reproducción → test rojo → parche → test verde → borrador de PR, con reporte de evidencia y aprobación del mantenedor. Las reglas del mandato (`CLAUDE_SIU_RECODE.md` §5) piden no cerrar tickets externos ni hacer auto-deploy, y no presentar como IA lo que no lo es. La IA ya es un tema de SIU (MARGA, según el mandato), así que la demo debe ser explícita sobre qué automatiza.

## Decisión

- Etapas en orden fijo en el enum `Stage` (`backend/src/main/java/ar/linsaftw/demo/tickets/Stage.java`): `TRIAGE`, `REPRODUCE`, `RED_TEST`, `PATCH`, `GREEN_TEST`, `PR_DRAFT`. Cada etapa corre solo desde su estado de origen.
- Estados terminales: `APPROVED`, `REJECTED`, `FAILED`. La decisión del mantenedor es `APPROVE` o `REJECT` (`POST /api/demo/v1/tickets/runs/{id}/decision`).
- Origen del ticket (`TicketSource`): `SYNTHETIC` o `PUBLIC`. Un ticket `PUBLIC` solo se triagea y reproduce; el pipeline nunca actúa sobre el ticket externo.
- Las verificaciones son un catálogo cerrado (`CheckCatalog`, `SyntheticCheck`). No hay generación de código por modelo en el código del repo: no aparecen clientes de OpenAI, Anthropic ni otros LLM en `backend/src/main/java/ar/linsaftw/demo/tickets`.
- `PR_DRAFT` deja un borrador en la base. El código del pipeline no llama a la API de GitHub: no crea PR, no hace push y no hace deploy.
- La idempotencia de `POST /api/demo/v1/tickets/runs` sigue ADR 0003 (misma clave y mismo cuerpo devuelve el mismo run).

## Consecuencias

- Positivo: el comportamiento es reproducible y auditable, sin costo ni dependencia de un proveedor de modelos.
- Negativo: el nombre "IA" de AI01 es un objetivo, no una capacidad medida. Lo que hoy existe es un pipeline de estados con verificaciones sintéticas. Si se quiere generación de parches con modelo, es un ADR nuevo, con evaluación propia y datos sintéticos.
- Negativo: `TicketPipelineIT` (8 `@Test`) tiene sufijo `IT`. `mvn verify` no lo ejecuta porque el `pom.xml` no configura failsafe. Su resultado es NOT_RUN hasta que se agregue la configuración (pedido en `docs/swarm/deps-requests.md` o `infra-requests.md`, según corresponda).
- Pendiente: la aprobación del mantenedor se registra en la base; no hay notificación ni integración con el flujo de revisión real.

## Evidencia

- Código: `TicketPipelineService`, `TicketPipelineController` (`/api/demo/v1/tickets/runs`), `Stage`, `TicketStatus`, `Decision`, `TicketSource`.
- Migraciones: `backend/src/main/resources/db/migration/V1100__tickets_pipeline.sql` y `backend/db/rollback/U1100__tickets_pipeline.sql`.
- Pruebas: `backend/src/test/java/ar/linsaftw/demo/tickets/TicketPipelineIT.java`. Estado: NOT_RUN en `mvn verify` (ver `docs/EVIDENCE.md`, AI01).
