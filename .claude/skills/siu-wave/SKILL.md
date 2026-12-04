---
name: siu-wave
description: Planificar y ejecutar una ola de trabajo sobre varios modulos de siu-modernization respetando ownership, DAG y el orden de migraciones. Usar cuando el usuario pida una ola, un lote o trabajo en paralelo.
---
# siu-wave

1. Leer `docs/swarm/*-requests.md`, `docs/CONTRACTS.md` y `docs/GOAL.md`. Cada unidad tiene un dueno (modulo).
2. Partir la ola en unidades con ownership disjunto y un DAG explicito (dependencias entre unidades). Sin tope fijo de agentes: lanzar tantos como unidades independientes existan (3, 5, 10, 20 o 50 no son limites).
3. Congelar contratos antes de lanzar: `contracts/` y `docs/CONTRACTS.md` son del coordinador. Una unidad que los necesite pide cambio, no los edita. QA escribe tests en paralelo contra el contrato congelado.
4. Cola dinamica: si el proveedor limita concurrencia, encolar lo pendiente y lanzar en cuanto se libere un slot. Ningun trabajo pendiente se descarta.
5. Worktrees por unidad cuando dos unidades tocan el mismo modulo. Revisar `git worktree list` antes de crear uno.
6. Migraciones: rango por modulo (CLAUDE.md). Dos unidades no usan el mismo numero de `V`.
7. Implementar sin compilar ni testear por unidad. Integrar todas las unidades por DAG, sin gate individual.
8. Un `make verify-batch` por SHA integrado (un heavy owner, flock global). Fallas agrupadas por cluster; corregir por cluster y repetir el batch final sobre el SHA nuevo.
9. Antes de integrar: `scripts/dev.sh changed` para confirmar que no hay archivos fuera de ownership.
10. Reporte por unidad: archivos, SHA, veredicto del batch, run-id, medicion de RAM/tiempo si aplica, y lo que quedo NOT_RUN. Sin push.
