# Estado de gates (2026-12-04)

El resumen presentable B2 está en `docs/release/DOSSIER-B2.md`; no cambia los veredictos individuales ni sus SHA.

Datos sinteticos. Cada veredicto cita fuente y exit. Vocabulario: `PASS` (exit 0 y conteo completo, con corrida registrada), `PARCIAL` (corrida real con fallos, alcance parcial o causa abierta), `NO_VERIFICADO` (no corrido o sin evidencia), `BLOCKED_EXTERNAL` (depende de un recurso externo al repo; ninguno quedo asi en esta pasada).

## Matriz de gates (contra el gate final, no cerrado)

| Gate (`docs/GOAL.md`) | Veredicto | Evidencia | Por que no es PASS |
|---|---|---|---|
| tsc backend-node | PASS | `cd backend-node && npx tsc --noEmit -p tsconfig.json`, exit 0, 0 errores (2026-12-04) | - |
| Vitest backend-node | PASS | 611/611 (2026-12-04) | Run ID no registrado en esta pasada |
| Vitest frontend | PASS | 188 tests, 14 archivos, 0 fallos. Run `20261204T044950Z-191409-frontend`, SHA `93d5b96` | SHA distinto al de hoy |
| Mapeo 300 backend / 205 frontend / 150 E2E, cero skips | PARCIAL | Conteos actuales: backend Java 223 (surefire), frontend 188, E2E 129 casos (123 pass, 6 skip por diseno). Node: backend 611, E2E 231 casos (ver fila E2E) | El mapeo de pruebas migradas no esta hecho; los totales no coinciden con 300/205/150 |
| Diferencial API/DB | PARCIAL | 176 pass / 4 diff / 0 gap (2026-12-04, `scripts/diff/diff-routes.sh`) | 4 diferencias abiertas |
| Upgrade / restore | PARCIAL | V601/V602 bajo V1100: `SIN_PERDIDA`, exit 0, run `upg601-r20261204164142`, SHA `8ea2c0e`. Rollback U1501 exit OK. Detalle: `docs/qa/UPGRADE-V601-2026-12-04.md` | Solo V601/V602. V204/V402 no cubiertos |
| G03 100 concurrentes sin sobreventa | PARCIAL | Test de integracion Java `InscripcionConcurrenciaTest` (100 hilos, PostgreSQL 17): PASS (2026-12-03). Benchmark HTTP k6 `benchmarks/k6/g03-last-seat.js`: NO EJECUTADO | Sin carga HTTP medida; no hay test Node equivalente con 100 concurrentes registrado |
| UI axe 360 / 768 / 1440 | PARCIAL | `ui-axe-20261204`: 24/24 passed, exit 0, 0 serious/critical. `.artifacts/ui-axe-20261204/` | Solo rutas sin sesion (login). inscripcion, notas, pagos, tablero, planning, knowledge y factory NO VERIFICADOS (sin backend ni sesion) |
| Benchmark 10/100/500 VU vs baseline | NO_VERIFICADO | Solo `tsc` medido (4 706 ms). Ver `docs/benchmarks/RESULTADOS-2026-12-04.md` | Sin stack Java y Node a la vez. Objetivos -50% RAM y -50% tiempo: no afirmados |
| SBOM | PARCIAL | `scripts/security/scan.sh all` exit 0: SBOM backend-node 168 componentes, frontend 161. `npm audit` 0 en backend-node (prod) y frontend | CycloneDX CLI no instalado; SBOM Java sin `mvn`; no cruzado con OSV |
| Licencias | PARCIAL | `docs/LICENSES.md` regenerado. Sin GPL/AGPL/SSPL en backend-node. MPL-2.0 solo en build/test (frontend) | Componentes `UNKNOWN` sin revisar uno a uno |
| Secretos | PARCIAL | Conteos sin valores: `db-url-con-clave` 6 archivos (revisados, valores enmascarados), `generic-asignacion` 17 (falsos positivos). Ningun secreto real encontrado | gitleaks y trufflehog no instalados; solo patrones propios de `scan.sh` |
| STRIDE | PARCIAL | `backend-node/tests/seguridad/amenazas-stride.test.ts`: 19 casos; 18 pasan, 1 falla (H-1: gap TAB/CR en tablero) | H-1 abierto; H-2..H-7 abiertos. Segunda pasada con `it.fails` NO VERIFICADA |
| Checkout limpio | NO_VERIFICADO | Arbol compartido: cambios sin commit de otros workflows (`docs/qa/SEGURIDAD-2026-12-04.md`) | Requiere arbol limpio en el SHA final |
| Demo | NO_VERIFICADO | Sin corrida de `make demo` en esta pasada | - |
| E2E Node (153 casos, 0 skips) | PARCIAL | Segunda corrida: 208 passed, 20 failed, 3 did not run de 231 casos (3 viewports). Log en scratchpad | Causa principal: login 429 (limitador 30/IP/15 min, `acc_limite_tasa`). Fallos no-login abiertos: `alumno.journeys:86`, `planning-bcd:33`, `docente-admin.a11y:41` (desborde movil 360 en acta). Detalle: `docs/qa/E2E-FALLOS-2026-12-04.md` |
| Axe E2E | NO_VERIFICADO | `docs/qa/E2E-AXE-2026-12-04.md` (sin resultados) | - |
| Digest Node 26 (ADR 0016) | PARCIAL | Node 26.14.0 LTS y `node:26-bookworm-slim` sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c registrados en `docs/adr/0016-backend-node-typescript.md` | No re-verificado con `docker buildx imagetools inspect` en esta pasada |
| Identidad / paridad Toba | NO_VERIFICADO | El fork de Toba y el harness de paridad Toba no existen en el repo | No se afirma paridad |
| compat (`make compat`) | FAIL esperado | 0 tests `*Compat*`/`*Toba*` | `failIfNoSpecifiedTests=true` |
| toba (`make baseline`) | FAIL esperado | `baseline.sh` escribe `SUMMARY.txt`, no JUnit | Sin reporte = FAIL |
| verify-batch (`make verify-batch`) | NO_VERIFICADO | Target nuevo; paso a paso verificado por `make -n` | Lote completo no ejecutado en esta pasada |

## Herramientas no instaladas

gitleaks, trufflehog, osv-scanner, cyclonedx, `mvn`. No instaladas en `work/tools/` en esta pasada.

## DX (`scripts/`, `.claude/`, `Makefile`)

| Pieza | Estado | Evidencia |
|---|---|---|
| `scripts/dev.sh` (status --json, changed, reportes, veredicto) | Implementado | `make status-json` OK |
| Makefile delegando en dev.sh; `verify-batch` (lote con flock y RUN_ID) | Implementado | `make -n verify-batch` (ver CLAUDE.md) |
| Hooks `guard.sh` y `session-start.sh` | Implementado | `test-guard`, `test-hooks` PASS (2026-12-03) |
| `CLAUDE.md`, `.claude/rules`, `agents`, `skills` | Implementado | Rutas verificadas contra el arbol |
| ADR 0006 (bash + jq, sin bats) | Aceptada | `docs/adr/0006-dx-bash-jq.md` |

## Blockers

- Diferencial: 4 diferencias abiertas.
- E2E: 20 fallos (login 429 y 3 casos no-login).
- Benchmark comparativo y carga 100 concurrentes HTTP: sin ejecutar.
- Checkout compartido: sin arbol limpio para cerrar el gate final.
- Herramientas de seguridad faltantes (gitleaks, osv-scanner, cyclonedx).
