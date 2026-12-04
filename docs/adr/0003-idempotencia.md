# ADR 0003: Idempotencia por clave en operaciones de escritura

- **Estado:** aceptada para inscripción, pagos y tickets. Parcial para el resto.
- **Fecha:** 2026-12-03

## Contexto

SPEC §5 pide que repetir una solicitud de inscripción devuelva el mismo resultado (G02), que el webhook y las órdenes de pago no dupliquen cobros (E01), y que los reprocesos de interop no cambien el resultado (W01). Las redes fallan y los clientes reintentan.

## Decisión

- Cabecera `Idempotency-Key` en las escrituras con efecto de negocio.
  - `POST /api/demo/v1/inscripcion/solicitudes`: obligatoria. Rango 1 a 128 caracteres (`A-Z a-z 0-9 . _ : -`). Misma clave y mismo cuerpo devuelve el mismo resultado sin duplicar.
  - `POST /api/demo/v1/pagos/ordenes`: obligatoria. Rango 8 a 64 caracteres. Clave reutilizada con otro cuerpo responde 422 `IDEMPOTENCY_KEY_REUSED`.
  - `POST /api/demo/v1/tickets/runs`: misma clave y mismo cuerpo devuelve el mismo run (`createIsIdempotentForSameKeyAndRejectsDifferentPayload`).
- Otras escrituras idempotentes por contenido: lotes de interop (`mismoContenidoEsIdempotente`, `ingestasConcurrentesDelMismoLoteCreanUnaSolaVez`).
- Bloqueo pesimista para cupos y estados: `SELECT ... FOR UPDATE` en `InscripcionRepository` y `PagosRepositorio`, y en `BorradorRepositorio` (preinscripción) y `SimuladorServicio`.
- Tabla de auditoría de solo inserción en inscripción (`V401__inscripcion_auditoria_inmutable.sql`).

## Consecuencias

- Positivo: los reintentos del cliente son seguros en los flujos de inscripción y pagos.
- Negativo: el alcance de la clave (por alumno, por institución, por oferta) está en código. Hay que documentarlo en contrato OpenAPI, que todavía no existe (`contracts/` vacío).
- Negativo: no hay política de expiración de claves verificada. En esta pasada no encontré ningún job de purga.
- Pendiente: lo mismo en `preinscripcion` (el envío final) no está documentado como idempotente. No lo verifiqué.

## Evidencia

- `InscripcionIdempotenciaTest` (5 métodos, PASS en el run `20261204T044617Z-148172-backend`), `PagosIntegracionTest` (13, PASS), `InteropPostgresTest` (6, PASS).
- `TicketPipelineIT` NO corre en `mvn verify` (sufijo `IT`, sin failsafe): NOT_RUN. Ver `docs/EVIDENCE.md`, AI01.
- Commits `7853a9f` (inscripción idempotente), `9ebde2b` (pagos con idempotencia), `1831a04` (tickets).
