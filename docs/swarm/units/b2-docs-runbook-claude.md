# docs-runbook-claude
STATUS: DONE

Plan 5 y 7. Archivos: docs/runbook/RUNBOOK.md (nuevo), CLAUDE.md (seccion 'Arquitectura'/'Gates' solamente), .claude/rules/*.md, README.md, docs/PROJECT_STATE.md. Documenta lo REAL: Node default, Java solo oraculo congelado, scripts/lib/seguro.sh (matar_pid_propio, soltar_db_propia), reglas Docker (un owner, un lock pesado, sin up/down por test, no prune global), comandos make doctor/install-demo/start/stop/test/verify-batch/bench/backup/restore/clean/evidence. Lee Makefile y scripts reales antes; marca como PENDIENTE lo que otra unidad aun no entrego. No inventes resultados.

Files changed: `docs/runbook/RUNBOOK.md`, `CLAUDE.md`, `.claude/rules/*.md`, `README.md`, `docs/PROJECT_STATE.md`, and this unit file.
Evidence: `rg -n 'doctor|install-demo|demo\\)|prod\\)|stop-demo|clean\\)|benchmark|restore|backup|evidence|verify-batch' scripts/dev.sh` listed implemented command handlers; `rg -n 'matar_pid_propio|soltar_db_propia' scripts/lib/seguro.sh` found both helper definitions.
Checks: `git diff --check -- CLAUDE.md README.md docs/PROJECT_STATE.md docs/runbook/RUNBOOK.md docs/swarm/units/b2-docs-runbook-claude.md .claude/rules/backend-node.md .claude/rules/backend.md .claude/rules/frontend.md .claude/rules/security-data.md .claude/rules/toba-compat.md` — exit 0.
Runtime gates: not run; retain existing partial/unverified states until fresh evidence is recorded.
Next: reconcile gate records only against new runs and their artifacts.
