# Estado vivo del proyecto

El dossier B2 consolidado está en `docs/release/DOSSIER-B2.md`; conserva límites de evidencia, compatibilidad PARTIAL y bloqueos externos.

Actualizado: 2026-12-04. SHAs de las pruebas de hoy: `5a7de33` (seguridad, benchmark, UI axe), `8ea2c0e` (upgrade V601/V602). Ambos difieren; cada gate cita su propio SHA.

Regla: lo que figura como `NOT_RUN`, `NO_VERIFICADO` o `PARCIAL` no esta probado. Ningun gate se declara PASS sin corrida registrada y con exit real. Detalle por gate: `docs/STATUS.md` (matriz) y `docs/EVIDENCE.md`. Node es el runtime operativo por defecto; Java es oráculo de referencia, no afirmación de compatibilidad.

## Fases

| Fase | Descripcion | Estado |
|---|---|---|
| A | Consolidar backend Java (oraculo) y su tag baseline `baseline-java-b1v1` | En curso. Oraculo vivo en http://127.0.0.1:18090 |
| B | Backend Node (Node 26 LTS objetivo, Fastify v5, TypeScript estricto, pg) por modulo | Parcial. `tsc` 0 errores; Vitest backend-node 611/611. Diferencial 176 pass / 4 diff / 0 gap: no cerrado (4 diferencias abiertas). Runtime operativo por defecto |
| U | Upgrade Flyway y arquitectura ultraligera | Upgrade V601/V602 bajo V1100: `SIN_PERDIDA` con rollback U1501 (`docs/qa/UPGRADE-V601-2026-12-04.md`). V204/V402 no cubiertos en esta pasada. RAM y tiempo: NO MEDIDOS comparativamente |
| C | Frontend y UI sobre la API propia | Axe 360/768/1440: 24/24 sin sesion. Rutas autenticadas NO VERIFICADAS (`docs/qa/UI-AXE-2026-12-04.md`) |
| D | Compatibilidad Toba/Guarani y pruebas diferenciales | Diferencial Node vs oraculo Java operativo (176/4/0). Fork Toba: no existe en el repo. Paridad Toba NO afirmada |

## Gates (matriz completa en `docs/STATUS.md`)

| Gate | Veredicto | Motivo / evidencia |
|---|---|---|
| tsc backend-node | PASS | `npx tsc --noEmit -p tsconfig.json`, 0 errores, 2026-12-04 |
| Vitest backend-node | PASS | 611/611, 2026-12-04 |
| Vitest frontend | PASS (ultima corrida registrada) | 188 tests, 14 archivos, run `20261204T044950Z-191409-frontend`, SHA `93d5b96` |
| Diferencial API/DB | PARCIAL | 176 pass / 4 diff / 0 gap. Las 4 diferencias siguen abiertas |
| Upgrade V601/V602 | PARCIAL | `SIN_PERDIDA` exit 0, run `upg601-r20261204164142`. Solo V601/V602 |
| E2E Node | PARCIAL | 208 passed, 20 failed, 3 not run de 231. Causa principal: limitador de login (429) por logins por test. Gate 153/0 skips NO cumplido |
| G03 100 concurrentes | PASS (Node) | 5/5 tests PostgreSQL 17, sin sobreventa (`docs/benchmarks/RESULTADOS-FINAL-2026-12-04.md`) |
| UI axe 360/768/1440 | PARCIAL | 24/24 PASS, 0 serious/critical, solo rutas sin sesion |
| Benchmark 10/100/500 VU vs baseline | MEDIDO | 0 errores; Node +41% rps a 10 VU, -14% a 100, empate a 500. RAM -66%. Ver RESULTADOS-FINAL |
| SBOM / licencias / secretos | PASS (npm) | CycloneDX backend-node 61 / frontend 3, licencias MIT/BSD/ISC sin UNKNOWN, gitleaks 0 tras 6 falsos positivos justificados. Sin SBOM Java ni osv-scanner. Ver `docs/qa/SBOM-LICENCIAS-SECRETOS-2026-12-04.md` |
| STRIDE | PARCIAL | 19 casos; 18 pasan y 1 falla (H-1 gap TAB/CR en tablero). H-2..H-7 abiertos |
| Checkout limpio y demo | NO_VERIFICADO | Checkout compartido con cambios sin commit de otros workflows |
| Digest Node 26 en ADR 0016 | PARCIAL | Node 26.14.0 LTS y digest `node:26-bookworm-slim` registrados; verificacion en esta pasada no repetida con `docker buildx imagetools inspect` |
| compat (`make compat`) | FAIL esperado | 0 tests `*Compat*` / `*Toba*` |
| toba (`make baseline`) | FAIL esperado | Sin reporte JUnit |
| verify-batch (`make verify-batch`) | NO_VERIFICADO | Target nuevo, no ejecutado entero en esta pasada |

## Worktrees

- Trabajo compartido: `/run/media/linsaftw/SDD/GitHub/LinsaFTW/siu-modernization`. Revisar `git worktree list` antes de editar archivos compartidos.

## Blockers

- Diferencial: 4 diferencias abiertas.
- E2E: limitador de login (30/IP/15 min, tabla `acc_limite_tasa`) por logins por test. Arreglo: storageState desde global-setup.
- Benchmark comparativo: requiere stack Java y Node levantados a la vez con DB propia.
- Herramientas faltantes: gitleaks, osv-scanner, cyclonedx; `mvn` ausente para SBOM Java.
- Checkout compartido: el gate "checkout limpio" depende de otros workflows.

## Decisiones vigentes (2026-12-04)

- Runtime: TypeScript estricto, Node 26.14.0 LTS, Fastify v5, pg, Vitest. Bun/Rust/Go solo con benchmark que lo justifique.
- Base unica PostgreSQL 17, una instancia compartida con bases aisladas por run. SQL nativo, sin ORM.
- Java y PHP: fuera del runtime principal cuando haya equivalencia verificada; perfiles de compat y referencia.
- Inferencia ARK AI por env, sin modelos locales.
- Integracion: un `make verify-batch` por RUN_ID (un flock, `.artifacts/<RUN_ID>/resumen.json`).

## Proximo paso

1. Diferencial: cerrar las 4 diferencias y volver a correr `scripts/diff/diff-routes.sh` (requiere `SIU_QA_ORACLE`, `SIU_QA_NODE`, `SIU_QA_CREDENCIALES`).
2. E2E: reescribir logins por test a storageState y volver a correr hasta 153 casos, 0 skips.
3. Ejecutar `make verify-batch RUN_ID=<id>` completo en un slot de carga pesada y registrar `resumen.json`.
4. Instalar gitleaks, osv-scanner y cyclonedx en `/run/media/linsaftw/SDD/work/tools/` y repetir `scripts/security/scan.sh all`.

## Comandos

- `make help`, `make status`, `make quick`, `make doctor`
- `make verify-batch [RUN_ID=<id>] [E2E=1]`: tsc, Vitest backend-node y frontend, diferencial; e2e con E2E=1
- `make verify-batch-sha [ARGS=--sha SHA]`: el lote por SHA de antes
- `make verify-backend|verify-frontend|verify-e2e|compat|baseline`
- Operación y límites de Docker/backup/restore: [docs/runbook/RUNBOOK.md](runbook/RUNBOOK.md).

## Trabajo documental B2

- Alcance: runbook y reglas operativas; archivos modificados sin alterar estado de gates.
- Evidencia de esta edición: `git diff --check` (ver resumen de unidad); no se ejecutaron gates ni pruebas de runtime.
- Pendiente: reconciliar los resultados de gates solo con corridas nuevas y asociar sus artefactos; el checkout compartido sigue sujeto a otros workflows.
- Pesado solo con flock (`/run/media/linsaftw/SDD/work/siu-heavy.lock`).

## Referencias

- Matriz de gates: `docs/STATUS.md`
- Evidencia por caso: `docs/EVIDENCE.md`
- Pruebas de hoy: `docs/qa/` (SEGURIDAD, UPGRADE-V601, E2E-FALLOS, UI-AXE, E2E-AXE)
- Benchmarks: `docs/benchmarks/RESULTADOS-2026-12-04.md`
- Requisitos y objetivo: `docs/GOAL.md`
- Amenazas: `docs/STRIDE.md`
- Decisiones: `docs/adr/` (ADR 0016 Node 26 LTS)
- Reglas para agentes: `CLAUDE.md`, `.claude/rules/`
