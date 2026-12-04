# Estado vivo del proyecto

Actualizado: 2026-12-04. SHA de referencia: `163ce2c` (rama de trabajo fast-forward a `master`).

Todo lo que aparece como `NOT_RUN` no se ejecuto en esta pasada. No se declara verde ningun gate sin corrida registrada para el SHA.

## Fases

| Fase | Descripcion | Estado |
|---|---|---|
| A | Consolidar backend Java (oraculo) y su tag baseline | En curso, sin verificacion nueva |
| B | Backend Node (Node 26, Fastify v5, TypeScript estricto, pg) por modulo | Parcial: `inscripcion`, `catalogo`, `planning` en `backend-node/src/modules/`. Runtime por defecto pasa a Node tras el gate diferencial |
| U | Arquitectura ultraligera (monolito modular, PostgreSQL unica, sin Redis/ORM, ARK AI para inferencia) | Decidida y documentada en CLAUDE.md y `.claude/rules/backend-node.md`. Baseline de RAM y tiempo: NO MEDIDO |
| C | Frontend y UI sobre la API propia | Sin cambios en esta pasada |
| D | Compatibilidad Toba/Guarani y pruebas diferenciales | No implementada (ver `docs/COMPATIBILITY.md`) |

## Gates

| Gate | Veredicto | Motivo |
|---|---|---|
| backend Java (`make verify-backend`) | NOT_RUN | Pesado, no corrido en esta pasada |
| frontend (`make verify-frontend`) | NOT_RUN | No corrido |
| e2e (`make verify-e2e`) | NOT_RUN | Requiere docker |
| backend-node (tests Vitest por modulo) | NOT_RUN | No se compila ni instala en esta pasada (regla del workflow) |
| verify-batch (`make verify-batch`, un build por SHA) | NOT_RUN | Sin corrida registrada para el SHA actual. Es el gate de integracion por defecto |
| RAM y tiempo de verificacion (baseline vs. optimizado) | NOT_RUN | Sin medicion. Objetivos -50% RAM y -50% tiempo: a demostrar, no garantizados |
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
- Sin tope fijo de subagentes ni de RAM. Limite real solo del proveedor (colas dinamicas) y del flock de carga pesada.

## Decisiones vigentes (2026-12-04)

- Runtime: TypeScript estricto, Node 26 LTS, Fastify v5, pg, Vitest. Bun/Rust/Go solo con benchmark que lo justifique.
- Base unica PostgreSQL 17, una instancia compartida con bases aisladas por run. SQL nativo, sin ORM.
- Java y PHP: fuera del runtime principal cuando haya equivalencia verificada; perfiles de compat y referencia.
- Inferencia ARK AI por env, sin modelos locales.
- Integracion: difundir cambios, un `verify-batch` por SHA, fixes por cluster, batch final.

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
