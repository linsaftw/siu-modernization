# Estado vivo del proyecto

Actualizado: 2026-12-04. SHA de referencia: `163ce2c` (rama de trabajo fast-forward a `master`).

Todo lo que aparece como `NOT_RUN` no se ejecuto en esta pasada. No se declara verde ningun gate sin corrida registrada para el SHA.

## Fases

| Fase | Descripcion | Estado |
|---|---|---|
| A | Consolidar backend Java (oraculo) y su tag baseline | En curso, sin verificacion nueva |
| B | Backend Node (Fastify + TypeScript estricto) por modulo | Parcial: `inscripcion`, `catalogo`, `planning` en `backend-node/src/modules/` |
| C | Frontend y UI sobre la API propia | Sin cambios en esta pasada |
| D | Compatibilidad Toba/Guarani y pruebas diferenciales | No implementada (ver `docs/COMPATIBILITY.md`) |

## Gates

| Gate | Veredicto | Motivo |
|---|---|---|
| backend Java (`make verify-backend`) | NOT_RUN | Pesado, no corrido en esta pasada |
| frontend (`make verify-frontend`) | NOT_RUN | No corrido |
| e2e (`make verify-e2e`) | NOT_RUN | Requiere docker |
| backend-node (tests Vitest por modulo) | NOT_RUN | No se compila ni instala en esta pasada (regla del workflow) |
| compat (`make compat`) | FAIL esperado | No hay tests de compatibilidad |
| toba (`make baseline`) | FAIL esperado | Sin reporte JUnit |

Referencia de estado previo: `docs/STATUS.md`.

## Worktrees

- Trabajo actual: `.claude/worktrees/wf_c9dcb9f5-284-9` (rama `worktree-wf_c9dcb9f5-284-9`).
- Otros worktrees pueden existir en `.claude/worktrees/`. Revisar con `git worktree list` antes de editar archivos compartidos.

## Blockers

- Ninguno de DX.
- Gates de producto sin corrida en el SHA actual.
- Dependencias de Node pendientes en `docs/swarm/deps-requests.md`.

## Proximo paso

1. Ejecutar `make status` y `make quick` en el SHA actual.
2. Correr `make verify-backend` y registrar el veredicto en `docs/STATUS.md`.
3. Completar la verificacion de `backend-node` con Vitest, en un slot de carga pesada.

## Comandos

- `make help`, `make status`, `make quick`
- `make verify-backend|verify-frontend|verify-e2e|compat|baseline`
- Pesado solo por `scripts/dev.sh` (flock unico, guarda de disco).

## Referencias

- Requisitos y pruebas: `docs/EVIDENCE.md`
- Amenazas: `docs/STRIDE.md`
- Decisiones: `docs/adr/`
- Reglas para agentes: `.claude/rules/`, `CLAUDE.md`
