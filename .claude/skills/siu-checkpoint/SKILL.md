---
name: siu-checkpoint
description: Guardar un punto de control del estado de siu-modernization (SHA, dirty, gates por SHA) antes de un cambio grande o al cerrar una sesion. Usar cuando el usuario pida checkpoint o guardar estado.
---
# siu-checkpoint

1. `make checkpoint`: escribe `.artifacts/checkpoints/<UTC>.json` con rama, SHA, dirty y gates.
2. Actualizar `docs/STATUS.md` con: SHA, gates (veredicto y run-id), lo NOT_RUN y los blockers.
3. Si hay cambios que el usuario quiere guardar, commit local solo con su pedido. Sin push: el hook lo bloquea.
4. El checkpoint no reemplaza un gate: un SHA sin gate en verde figura como NONE o STALE.
