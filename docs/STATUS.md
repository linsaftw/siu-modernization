# Estado de gates (2026-12-05)

El dossier B2 sigue en `docs/release/DOSSIER-B2.md`. Esta matriz usa el lote mas reciente con evidencia (`d51c368`, `docs/EVIDENCE.md`) y las corridas de hoy, que citan su propio SHA.

Vocabulario: `PASS` (exit 0 y conteo completo, con corrida registrada), `PARCIAL` (corrida real con fallos, alcance parcial o causa abierta), `NO_VERIFICADO` (no corrido o sin evidencia), `BLOCKED_EXTERNAL` (depende de un recurso externo al repo).

## Matriz de gates

| Gate (`docs/GOAL.md`) | Veredicto | Evidencia | Por que no es PASS |
|---|---|---|---|
| tsc backend-node | PASS | `cd backend-node && npx tsc --noEmit -p tsconfig.json`, exit 0 (2026-12-05) | - |
| Vitest backend-node | PASS (lote) | 940/940, 129 archivos (lote d51c368) | Sobre d51c368, no sobre HEAD |
| Vitest frontend | PASS (lote) | 225/225, 20 archivos (lote d51c368) | Idem |
| Diferencial API/DB | PASS (lote) | 202 casos (180 rutas base + 22 variantes), 0 diff, 0 gap, 0 sin_fixture (d51c368) | El recuento 445/269/348/8256 de corridas previas estaba inflado por expansion de variantes y no se cita |
| Cobertura de rutas | PASS | `scripts/diff/cobertura-rutas.sh` exit 0: 147 fuente, 0 faltantes, inventario 180 (2026-12-05) | - |
| Rutas Guarani | PASS | `scripts/compat/generar-rutas-guarani.sh --check` exit 0 (2026-12-05) | - |
| E2E Playwright | PASS (lote) | 267/267, 0 omitidos, 0 flaky (d51c368) | Lote anterior 2026-12-04 (208/20/3) ya no es el vigente |
| Axe E2E | PARCIAL | 27 rutas-axe 360/768/1440 dentro de los 267; 0 serious/critical | Solo lo que cubre el lote |
| Upgrade / restore | PARCIAL | V601/V602 bajo V1100: `SIN_PERDIDA`, rollback U1501 OK (`docs/qa/UPGRADE-V601-2026-12-04.md`) | V204/V402 no cubiertos |
| G03 100 concurrentes sin sobreventa | PASS (tests) | Java `InscripcionConcurrenciaTest` (2026-12-03) y Node 5/5 (`docs/benchmarks/RESULTADOS-FINAL-2026-12-04.md`) | Benchmark HTTP k6 `benchmarks/k6/g03-last-seat.js` no ejecutado |
| UI axe 360 / 768 / 1440 (sesion) | PARCIAL | 24/24, 0 serious/critical (`docs/qa/UI-AXE-2026-12-04.md`) | Solo rutas sin sesion; autenticadas NO VERIFICADAS |
| Benchmark 10/100/500 VU | PARCIAL | Comparativa acotada: RAM -74% a -82%, p50 -19% a -35%; `docs/perf/COMPARATIVA-JAVA-NODE.md` | p95 sin ventaja; -50% tiempo de verificacion NO demostrado |
| SBOM | PASS (npm) | `scripts/release/sbom.sh` exit 0 (2026-12-05): backend-node 129, frontend 161 componentes | Sin SBOM Java (`mvn` ausente); no cruzado con OSV |
| Licencias | PASS | `scripts/release/licencias.mts --check` exit 0 (2026-12-05). Nota JSLint en `docs/release/LICENCIAS.md` | Componentes `UNKNOWN` sin revisar uno a uno |
| Secretos | PARCIAL | Conteos sin valores; ningun secreto real (2026-12-04) | gitleaks y trufflehog no instalados |
| STRIDE | PARCIAL | 19 casos; 18 pasan, 1 falla (H-1 gap TAB/CR en tablero) | H-1 abierto; H-2..H-7 abiertos |
| Identidad / paridad Toba | PARCIAL | CLI: 60/60 con handler real en entorno completo (48 puros + 12 de entorno). REST: 26/26 contratos contrastados contra Toba real (corrida 20261205T131123) | Paridad semantica NO afirmada; los 12 de entorno dependen de `siu-par-app` y PG |
| Checkout limpio | NO_VERIFICADO | Arbol compartido con cambios sin commit de otros workflows | Requiere arbol limpio en el SHA final |
| Demo (`make demo`) | NO_VERIFICADO | Sin corrida en esta pasada | - |
| Digest Node 26 (ADR 0016) | PARCIAL | `node:26-bookworm-slim` sha256:c54438ba... fijado en `backend-node/Dockerfile` (node -v 26.14.0 registrado 2026-12-04) | No re-verificado hoy con `docker buildx imagetools inspect`. Host local: Node 24.16.0 |
| compat (`make compat`) | FAIL esperado | 0 tests `*Compat*`/`*Toba*` | `failIfNoSpecifiedTests=true` |
| baseline (`make baseline`) | FAIL esperado | `baseline.sh` escribe `SUMMARY.txt`, no JUnit | Sin reporte = FAIL |
| verify-batch (`make verify-batch`) | NO_VERIFICADO en el SHA final | Lote d51c368 existe; el SHA final se corre una sola vez | Pendiente de cierre |

## Herramientas no instaladas

gitleaks, trufflehog, osv-scanner, CycloneDX CLI, `mvn`. No instaladas en `/run/media/linsaftw/SDD/work/tools/`.

## Blockers

- Checkout compartido: el gate "checkout limpio" depende de otros workflows.
- REST Toba 3.5.2 real: 26/26 contratos PASS contra Node (siu-toba-modern, corrida 20261205T131123; solo 26 contratos, no todo el REST; la linea de error inesperado esta portada de la fuente sin captura).
- Diferencial y E2E: ninguno abierto en el lote d51c368; repetir en el SHA final.
- Herramientas de seguridad faltantes (gitleaks, osv-scanner, CycloneDX CLI).
- Disco: `../siu-toba-modern/.artifacts` con 17 archivos root ilegibles (ver `docs/swarm/infra-requests.md`).
