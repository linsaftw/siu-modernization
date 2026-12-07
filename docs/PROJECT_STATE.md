# Estado vivo del proyecto

**Corte B3 post-commit (2026-12-07):** punto funcional verificado `6614ae1ad6f1cef3eca5fc65e2052fe58993b66f`; HEAD final = `git rev-parse HEAD` (checkout limpio, pusheado a `origin/master` con exit 0). Hermanos: `siu-toba-node` `1bfea69d` (commiteado, sin remoto), `siu-toba-modern` `9a6f3626` (pusheado). Los lotes verdes citados abajo son **STALE** para este HEAD: no se re-corrió `verify-batch` después del commit. Detalle en `docs/engineering/DOSSIER-B3.md`.

Actualizado: 2026-12-07. HEAD del repo: `1baad9f94387b55a7608ab073c652ffacac5ebaf`. Ultimo lote verde: `b2-a3f703c` (SHA `a3f703c5a1601fd5765bb6fdc083c1cd57ffb9c6`, `.artifacts/b2-a3f703c/resumen.json`). El HEAD difiere del lote solo en `docs/EVIDENCE.md`. Hermanos: `siu-toba-node` 2f73002, `siu-toba-modern` 7216f341e.

Regla: lo que figura como `NO_VERIFICADO` o `PARCIAL` no esta probado. `VIGENTE` = ultima corrida verde con SHA y run-id; `STALE` = corrida en SHA anterior, requiere re-corrida en el HEAD; `HISTORICO` = registro anterior que no acredita el estado actual. Todas las cifras de este documento son del lote `b2-a3f703c` y estan STALE en `1baad9f` (sin re-corrida en esta pasada). Los lotes `d51c368` (940/940) y `6328a28` (933/933, diferencial 445) son historicos: sus numeros no son vigentes. Detalle por gate: `docs/STATUS.md`. Node es el runtime operativo por defecto; Java es oraculo de referencia.

## Fases

| Fase | Descripcion | Estado |
|---|---|---|
| A | Oraculo Java y tag `baseline-java-b1v1` | En curso. Oraculo vivo en http://127.0.0.1:18090 |
| B | Backend Node (objetivo Node 26 LTS; imagen fijada 26.14.0; host local 24.16.0) | tsc 0 errores; Vitest backend 968/968, 130 archivos (`b2-a3f703c`). Diferencial 202 casos (180 rutas base + 22 variantes), 0 diff, 0 gap, 0 sin_fixture (`b2-a3f703c`) |
| C | Frontend sobre la API propia | Vitest 225/225, 20 archivos (`b2-a3f703c`). E2E Playwright 267/267 (incluye rutas axe 360/768/1440). Axe autenticado: NO VERIFICADO en todas las rutas |
| D | Compatibilidad Toba/Guarani | Diferencial Node vs oraculo: 180 rutas base + 22 variantes (`b2-a3f703c`). CLI Toba: 60/60 con handler real en entorno completo (48 puros + 12 de entorno). REST Toba 3.5.2 real: 26/26 contratos PASS contra Node (siu-toba-modern, corrida 20261205T131123; solo 26 contratos, no todo el REST; la linea de error inesperado esta portada de la fuente sin captura). Paridad Toba NO afirmada |
| U | Upgrade Flyway y arquitectura ultraligera | Upgrade V601/V602 bajo V1100 `SIN_PERDIDA` (8ea2c0e). Perf acotada Java vs Node: RAM -74% a -82%, p50 -19% a -35%, p95 sin ventaja. Reduccion de tiempo de verificacion NO demostrada |

## Gates (matriz completa en `docs/STATUS.md`)

| Gate | Veredicto | Evidencia |
|---|---|---|
| tsc backend-node | PASS (STALE en HEAD) | `npx tsc --noEmit -p tsconfig.json`, exit 0; `.artifacts/b2-a3f703c/tsc.log` |
| Vitest backend / frontend | PASS (STALE en HEAD) | 968/968 (130 archivos) y 225/225 (20 archivos), lote `b2-a3f703c`; 940/940 de `d51c368` es historico |
| Diferencial API/DB | PASS (lote; STALE en HEAD) | 202 casos (180 + 22 variantes), 0 diff, 0 gap, 0 sin_fixture; `.artifacts/b2-a3f703c/diff/report.json`. El 445 historico estaba inflado |
| E2E Playwright | PASS (lote; STALE en HEAD) | 267/267, 0 omitidos, 0 flaky; `.artifacts/b2-a3f703c/e2e.json` |
| Cobertura de rutas | PASS | `scripts/diff/cobertura-rutas.sh` exit 0: 147 fuente, 0 faltantes, inventario 180 |
| Rutas Guarani | PASS | `scripts/compat/generar-rutas-guarani.sh --check` exit 0 |
| Licencias | PASS | `scripts/release/licencias.mts --check` exit 0 (2026-12-05) |
| SBOM CycloneDX | PASS (npm) | backend-node 129 componentes, frontend 161 (regenerado 2026-12-05). Sin SBOM Java |
| Upgrade V601/V602 | PARCIAL | `SIN_PERDIDA`. Solo V601/V602; V204/V402 no cubiertos |
| G03 100 concurrentes | PASS (Java y Node, tests de integracion) | Sin carga HTTP k6 medida |
| UI axe 360/768/1440 | PARCIAL | Solo rutas sin sesion (2026-12-04). Rutas autenticadas NO VERIFICADAS |
| Benchmark 10/100/500 VU | PARCIAL | Comparativa acotada en `docs/perf/COMPARATIVA-JAVA-NODE.md` |
| STRIDE | PARCIAL (STALE en HEAD) | H-1 corregido en `backend-node/src/modules/tablero/csv.ts:8` (neutraliza `= + - @ TAB CR`) con test sin `it.fails`; H-2 mitigado en codigo; H-3..H-7 cerrados (`docs/qa/SEGURIDAD-2026-12-04.md:108-112`) |
| compat / baseline (Toba) | Ver `docs/qa/TOBA-CLI-AUDIT-B2.md` | CLI 60/60 con handler real; REST 26/26 contratos (corrida 20261205T131123) |
| Digest Node 26 (ADR 0016) | PARCIAL | Digest registrado; no re-verificado con `docker buildx imagetools inspect` hoy |
| Checkout limpio y demo | NO_VERIFICADO | Arbol compartido con cambios sin commit |

## Pendientes honestos

- B05: la definicion de "reinicio" espera al usuario. No hay criterio cerrado.
- Tiempo de verificacion: -50% NO demostrado (no hay medicion comparable). RAM: medida acotada, no garantizada.
- Latencia p95: sin ventaja Node frente a Java (`docs/perf/COMPARATIVA-JAVA-NODE.md`).
- Validador OpenAPI/YAML pedido en `docs/swarm/deps-requests.md` (2026-12-05): pendiente del coordinador.
- C06: costo estimado del proveedor de inferencia (ARK AI) no medido.
- REST Toba 3.5.2 real: 26/26 contratos PASS contra Node (siu-toba-modern, corrida 20261205T131123; solo 26 contratos, no todo el REST; la linea de error inesperado esta portada de la fuente sin captura).
- CLI Toba: los 12 handlers de entorno leen `siu-par-app` y PG (`127.0.0.1:55437`); sin ese entorno caen a replay. El replay compara capturas, no reimplementa la semantica Toba.
- Herramientas: `mvn` y JDK 25 estan presentes (`/usr/lib/jvm/zulu25-ca-amd64`; `java` por defecto es 21). Faltan gitleaks, trufflehog, osv-scanner, CycloneDX CLI y `k6`.
- Disco: `/` (raiz, donde esta el home) con 2,5 GB libres (100% de uso), por debajo de `MIN_GB=12` de `scripts/dev.sh`; la unidad SDD tiene 172 GB libres. `../siu-toba-modern/.artifacts` ocupa 3,0 GB con 17 archivos root ilegibles: peticion en `docs/swarm/infra-requests.md`.

## Bloqueos externos y prerequisitos

- Checkout limpio: 28 rutas modificadas sin commit en `1baad9f` (10 al iniciar B3-D04). G5 y cualquier re-corrida dependen de otros workflows que integran en el mismo arbol; no se puede simular con un checkout sucio.
- Disco: hace falta liberar espacio en `/` hasta superar `MIN_GB=12` antes de lanzar un `verify-batch`; la guarda de `scripts/dev.sh` bloquea el lote.
- Herramientas de terceros: sin gitleaks, trufflehog, osv-scanner, CycloneDX CLI ni `k6` quedan sin cerrar secretos, OSV, SBOM Java y carga HTTP.
- Fuente autorizada: REST Toba cubre solo 26 contratos y la linea "Error Inesperado" esta portada sin captura; paridad semantica NO afirmada. Los 12 handlers CLI de entorno requieren `SIU_PAR_APP` y PostgreSQL.
- Usuario/proveedor: B05 espera la definicion de "reinicio"; C06 espera el costo del proveedor de inferencia; el validador OpenAPI sigue pedido en `docs/swarm/deps-requests.md`.

## Decisiones vigentes

- Runtime: TypeScript estricto, Node 26 LTS (objetivo), Fastify v5, pg, Vitest. Bun/Rust/Go solo con benchmark que lo justifique.
- Base unica PostgreSQL 17, instancia compartida con bases aisladas por run. SQL nativo, sin ORM.
- Java y PHP: fuera del runtime principal cuando haya equivalencia verificada; perfiles de compat y referencia.
- Inferencia ARK AI por env, sin modelos locales.
- Integracion: un `make verify-batch` por RUN_ID (un flock, `.artifacts/<RUN_ID>/resumen.json`).

## Comandos

- `make help`, `make status`, `make quick`, `make doctor`
- `make verify-batch [RUN_ID=<id>] [E2E=1]`: tsc, Vitest backend-node y frontend, diferencial; E2E con `E2E=1`
- `make verify-batch-sha [ARGS=--sha SHA]`
- `make verify-backend`, `make verify-frontend`, `make verify-e2e`, `make compat`, `make baseline`
- `make sbom` no existe: el SBOM y las licencias se regeneran con `scripts/release/sbom.sh` (SBOM via `scripts/security/sbom-node.sh`, luego `scripts/release/licencias.mts --check`)
- Operacion y limites de Docker/backup/restore: `docs/runbook/RUNBOOK.md`.

## Referencias

- Matriz de gates: `docs/STATUS.md`. Evidencia por lote: `docs/EVIDENCE.md`
- CLI Toba: `docs/qa/TOBA-CLI-AUDIT-B2.md`; paridad en `../siu-toba-node/docs/PARIDAD-CLI-NORMALIZACION.md`
- Perf: `docs/perf/COMPARATIVA-JAVA-NODE.md`
- Licencias y SBOM: `docs/release/LICENCIAS.md`
- Decisiones: `docs/adr/` (ADR 0016 Node 26)
- Reglas para agentes: `CLAUDE.md`, `.claude/rules/`
