# Estado de gates (reconciliado el 2026-12-07)

**Post-commit B3:** punto funcional verificado `6614ae1ad6f1cef3eca5fc65e2052fe58993b66f`; HEAD final = `git rev-parse HEAD`. Ningún gate se corrió sobre ese SHA; todos los veredictos de abajo quedan **STALE** hasta un único `verify-batch` sobre el checkout limpio. `git diff --check` y `tsc --noEmit` (backend y frontend) sí dieron exit 0 en ese HEAD.

El dossier B2 sigue en `docs/release/DOSSIER-B2.md`. Corte reconciliado sobre `HEAD 1baad9f94387b55a7608ab073c652ffacac5ebaf`. El ultimo lote verde es `b2-a3f703c` (SHA `a3f703c5a1601fd5765bb6fdc083c1cd57ffb9c6`; `.artifacts/b2-a3f703c/resumen.json`: tsc 0, backend 968/968 en 130 archivos, frontend 225/225 en 20, diferencial 202/0/0/0, E2E 267/267, todos los exit 0). Ese HEAD difiere del lote solo en `docs/EVIDENCE.md`: la evidencia del lote es VIGENTE, pero ningun gate fue re-corrido en el HEAD y por eso todos quedan STALE en `1baad9f`. Los lotes `d51c368` (940/940) y `6328a28` (933/933, diferencial 445) son HISTORICOS: se conservan como registro, no como cifras vigentes. Salvo indicacion contraria, cada fila de la matriz describe el lote `b2-a3f703c`.

Vocabulario: `PASS` (exit 0 y conteo completo, con corrida registrada), `PARCIAL` (corrida real con fallos, alcance parcial o causa abierta), `NO_VERIFICADO` (no corrido o sin evidencia), `BLOCKED_EXTERNAL` (depende de un recurso externo al repo), `VIGENTE` (ultima corrida verde, con SHA y run-id), `STALE` (corrida valida en un SHA anterior; requiere re-corrida en el HEAD), `HISTORICO` (registro anterior que no acredita el estado actual).

## Matriz de gates

| Gate (`docs/GOAL.md`) | Veredicto | Evidencia | Por que no es PASS |
|---|---|---|---|
| tsc backend-node | PASS (lote; STALE en HEAD) | `cd backend-node && npx tsc --noEmit -p tsconfig.json`, exit 0; `.artifacts/b2-a3f703c/tsc.log` | Sin re-corrida en `1baad9f` |
| Vitest backend-node | PASS (lote; STALE en HEAD) | 968/968, 130 archivos (lote `b2-a3f703c`, `.artifacts/b2-a3f703c/vitest-backend.log`) | Sobre `a3f703c`; 940/940 de `d51c368` es historico |
| Vitest frontend | PASS (lote; STALE en HEAD) | 225/225, 20 archivos (lote `b2-a3f703c`, `.artifacts/b2-a3f703c/vitest-frontend.log`) | Sin re-corrida en `1baad9f` |
| Diferencial API/DB | PASS (lote; STALE en HEAD) | 202 casos (180 rutas base + 22 variantes), 0 diff, 0 gap, 0 sin_fixture; `.artifacts/b2-a3f703c/diff/report.json` | El 445 historico estaba inflado por expansion de variantes; no es cifra vigente |
| Cobertura de rutas | PASS (STALE en HEAD) | `scripts/diff/cobertura-rutas.sh` exit 0: 147 fuente, 0 faltantes, inventario 180 (2026-12-05) | Sin re-corrida en `1baad9f`; el inventario del lote es 202 casos (180 + 22 variantes) |
| Rutas Guarani | PASS (STALE en HEAD) | `scripts/compat/generar-rutas-guarani.sh --check` exit 0 (2026-12-05) | Sin re-corrida en `1baad9f` |
| E2E Playwright | PASS (lote; STALE en HEAD) | 267/267, 0 omitidos, 0 flaky (`.artifacts/b2-a3f703c/e2e.json` y `e2e.xml`) | Sin re-corrida en `1baad9f`; lotes anteriores son historicos |
| Axe E2E | PARCIAL | 27 rutas-axe 360/768/1440 dentro de los 267; 0 serious/critical | Solo lo que cubre el lote |
| Upgrade / restore | PARCIAL | V601/V602 bajo V1100: `SIN_PERDIDA`, rollback U1501 OK (`docs/qa/UPGRADE-V601-2026-12-04.md`) | V204/V402 no cubiertos |
| G03 100 concurrentes sin sobreventa | PASS (tests) | Java `InscripcionConcurrenciaTest` (2026-12-03) y Node 5/5 (`docs/benchmarks/RESULTADOS-FINAL-2026-12-04.md`) | Benchmark HTTP k6 `benchmarks/k6/g03-last-seat.js` no ejecutado |
| UI axe 360 / 768 / 1440 (sesion) | PARCIAL | 24/24, 0 serious/critical (`docs/qa/UI-AXE-2026-12-04.md`) | Solo rutas sin sesion; autenticadas NO VERIFICADAS |
| Benchmark 10/100/500 VU | PARCIAL | Comparativa acotada: RAM -74% a -82%, p50 -19% a -35%; `docs/perf/COMPARATIVA-JAVA-NODE.md` | p95 sin ventaja; -50% tiempo de verificacion NO demostrado |
| SBOM | PASS (npm) | `scripts/release/sbom.sh` exit 0 (2026-12-05): backend-node 129, frontend 161 componentes | Sin SBOM Java (`mvn` ausente); no cruzado con OSV |
| Licencias | PASS | `scripts/release/licencias.mts --check` exit 0 (2026-12-05). Nota JSLint en `docs/release/LICENCIAS.md` | Componentes `UNKNOWN` sin revisar uno a uno |
| Secretos | PARCIAL | Conteos sin valores; ningun secreto real (2026-12-04) | gitleaks y trufflehog no instalados |
| STRIDE | PARCIAL (STALE en HEAD) | H-1 neutralizado en codigo (`backend-node/src/modules/tablero/csv.ts:8`, test sin `it.fails` en `tests/seguridad/amenazas-stride.test.ts:153`); H-2 mitigado con limite persistente; H-3 a H-7 cerrados (`docs/qa/SEGURIDAD-2026-12-04.md:108-112`) | Sin re-corrida en `1baad9f`; H-2 sin 429 end-to-end con PostgreSQL, H-3/H-4 son defensa estructural |
| Identidad / paridad Toba | PARCIAL | CLI: 60/60 con handler real en entorno completo (48 puros + 12 de entorno). REST: 26/26 contratos contrastados contra Toba real (corrida 20261205T131123) | Paridad semantica NO afirmada; los 12 de entorno dependen de `siu-par-app` y PG |
| Checkout limpio | NO_VERIFICADO | Arbol compartido con cambios sin commit de otros workflows | Requiere arbol limpio en el SHA final |
| Demo (`make demo`) | NO_VERIFICADO | Sin corrida en esta pasada | - |
| Digest Node 26 (ADR 0016) | PARCIAL | `node:26-bookworm-slim` sha256:c54438ba... fijado en `backend-node/Dockerfile` (node -v 26.14.0 registrado 2026-12-04) | No re-verificado hoy con `docker buildx imagetools inspect`. Host local: Node 24.16.0 |
| compat (`make compat`) | FAIL esperado | 0 tests `*Compat*`/`*Toba*` | `failIfNoSpecifiedTests=true` |
| baseline (`make baseline`) | FAIL esperado | `baseline.sh` escribe `SUMMARY.txt`, no JUnit | Sin reporte = FAIL |
| verify-batch (`make verify-batch`) | NO_VERIFICADO en el HEAD | Ultimo lote registrado `b2-a3f703c` (PASS en `a3f703c`); no hay corrida en `1baad9f` | Requiere checkout limpio, disco suficiente y un solo owner pesado |

## Herramientas

- Presentes: `mvn` y JDK 25 (`/usr/lib/jvm/zulu25-ca-amd64`); `java` por defecto apunta a JDK 21 (`zulu21`), por lo que el gate Java debe fijar `JAVA_HOME` explicito.
- Ausentes: gitleaks, trufflehog, osv-scanner, CycloneDX CLI y `k6`. Sin ellas no se pueden cerrar los gates de secretos, OSV, SBOM Java ni carga HTTP.

## Blockers

- Checkout compartido: 28 rutas modificadas sin commit en `1baad9f` (10 al iniciar la auditoria B3-D04); el gate "checkout limpio" (G5) depende de otros workflows y de integrar antes de re-correr.
- Disco: la raiz `/` tiene 2,5 GB libres (100% de uso), por debajo de `MIN_GB=12` de `scripts/dev.sh`; la unidad SDD tiene 172 GB libres. Sin espacio no arranca el lote pesado.
- REST Toba 3.5.2 real: 26/26 contratos PASS contra Node (siu-toba-modern, corrida 20261205T131123; solo 26 contratos, no todo el REST; la linea de error inesperado esta portada de la fuente sin captura).
- Diferencial y E2E: sin fallos en `b2-a3f703c`, pero prohibido re-correrlos en esta pasada; quedan STALE en `1baad9f`.
- Herramientas externas ausentes: gitleaks, trufflehog, osv-scanner, CycloneDX CLI y `k6`.
- `../siu-toba-modern/.artifacts` con 17 archivos root ilegibles (ver `docs/swarm/infra-requests.md`).
- B05: definicion de "reinicio" pendiente de confirmacion del usuario; C06: costo del proveedor no medido.
