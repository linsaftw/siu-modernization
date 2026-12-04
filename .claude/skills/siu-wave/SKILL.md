---
name: siu-wave
description: Planificar y ejecutar una ola de trabajo sobre varios modulos de siu-modernization respetando ownership y el orden de migraciones. Usar cuando el usuario pida una ola, un lote o trabajo en paralelo.
---
# siu-wave

1. Leer `docs/swarm/*-requests.md` y `docs/CONTRACTS.md`. Cada unidad tiene un dueno (modulo).
2. Partir la ola en unidades con ownership disjunto. Lockfiles y `contracts/` son del coordinador: una unidad que los necesite pide cambio, no los edita.
3. Migraciones: rango por modulo (CLAUDE.md). Dos unidades no usan el mismo numero de `V`.
4. Cada unidad cierra con su gate: `make verify-backend` o `make verify-frontend`, y `make quick` antes de reportar.
5. Antes de integrar: `scripts/dev.sh changed` para confirmar que no hay archivos fuera de ownership.
6. Reporte por unidad: archivos, SHA, veredicto del gate, run-id, lo que quedo NOT_RUN. Sin push.
