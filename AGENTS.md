# siu-modernization — instrucciones de agente

- Guía compartida: `../../AGENTS.md`. Mandato B3 íntegro: `docs/engineering/SIU_B3_MANDATO.md`.
- Rol: producto principal (Node 26/Fastify/TypeScript + React/Vite; Java congelado como oráculo). Se edita aquí; `../../legacy/` es inmutable.
- Leer primero: `CLAUDE.md`, `docs/PROJECT_STATE.md`, `docs/STATUS.md`, `docs/CONTRACTS.md`, `.claude/rules/` y `docs/OWNERSHIP.yml`.
- Ownership: un dueño por archivo, contrato o migración; lo ajeno se pide por `docs/swarm/*-requests.md`. Las rutas Toba reales están en `../siu-toba-node/packages/`.
- Comandos: `make status` al iniciar, `make quick` al editar; gates por lote (`make verify-batch [RUN_ID=...]`), uno por SHA y un solo owner pesado.
- Prohibido: `git push`, `reset --hard`, `clean`, `prune`; suites/build/Docker por edición; secretos reales. Toda cifra cita SHA y run-id.
