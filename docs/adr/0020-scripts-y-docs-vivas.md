# ADR 0020: Scripts y documentacion viva

Estado: Propuesta. Fecha: 2026-12-04.

## Contexto

Hay gates pesados que no corren en cada pasada, y documentos que pueden quedar desactualizados respecto del SHA.

## Decision

1. Estado vivo en `docs/PROJECT_STATE.md`, con SHA y veredicto por gate. Un gate vale solo para el SHA en que corrio.
2. Lo no ejecutado se marca `NOT_RUN`. Nunca se escribe PASS sin el reporte.
3. Trabajo pesado (Maven, npm build, Playwright, docker) solo por `scripts/dev.sh`, con flock y guarda de disco.
4. Scripts en bash y jq (ADR 0006).

## Consecuencias

- `docs/PROJECT_STATE.md` se actualiza en cada cierre de unidad.
- `docs/EVIDENCE.md` y `docs/STRIDE.md` enlazan requisito o amenaza con test y estado.
