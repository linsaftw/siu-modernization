# Mapa de pruebas: pagos (webhook sandbox), Java → Node

Estado: PARCIAL. Solo firma HMAC y validacion de evento portadas. Sin ejecutar (no compilar, no npm install en esta unidad).

| Java (oraculo) | Node | Caso | Estado |
|---|---|---|---|
| `FirmaWebhookSandboxTest` (4) | `tests/pagos/firma.test.ts` | firma valida, borde 300 s, replay, byte alterado | escrito, NO ejecutado |
| `FirmaWebhookSandbox.verificar` | `src/modules/pagos/firma.ts` `verificarWebhook` | timingSafeEqual, prefijo v1= | portado, NO compilado |
| `EventoWebhook.errorDeValidacion` | `src/modules/pagos/evento.ts` | event_id, tipo, referencia, monto (scale<=2), moneda | portado, NO compilado |
| `PagosWebhookController.recibir` (orden: habilitado → timestamp → firma → JSON → validacion → persistencia) | pendiente: `src/modules/pagos/index.ts` | 503/401/400/422/404/409/200 | PENDIENTE |
| `PagosIntegracionTest` (13), replay/duplicado en DB | pendiente | idempotencia por event_id, DB Postgres real | PENDIENTE |

Notas:
- Los bytes firmados son el cuerpo crudo (Buffer). El fastify plugin debe registrar parser `buffer` para la ruta del webhook.
- Secreto sintetico solo en tests; el secreto real llega por `DEMO_PAGOS_WEBHOOK_SECRET`.
- Esquema de campos (`eventId`, `tipo`, ...) es propuesta; ver `docs/swarm/pagos-requests.md`.
