# Evidencia por caso: G01 a G07, A01, W01 a W03, E01, AI01

Corte: 2026-12-03. Commits tomados de `git log` del repo (HEAD al momento de esta revisión: `e427d3d`; `941232e` y `d70d7e5` existen en el historial). Los resultados vienen de `.artifacts/` y de `backend/target/surefire-reports/`, no de corridas nuevas: esta pasada no ejecutó tests ni la demo. Cuando un campo dice "no ejecutado", es eso.

## Resumen ejecutivo reconciliado (2026-12-07)

El lote verde vigente es `b2-a3f703c` (SHA `a3f703c5a1601fd5765bb6fdc083c1cd57ffb9c6`; `.artifacts/b2-a3f703c/resumen.json`): tsc 0; vitest backend 968/968 en 130 archivos; vitest frontend 225/225 en 20; diferencial 202 casos (180 rutas base + 22 variantes), 0 diff, 0 gap, 0 sin_fixture; E2E 267/267; todos los exit 0. El HEAD actual `1baad9f94387b55a7608ab073c652ffacac5ebaf` difiere del lote solo en este archivo: la evidencia del lote es VIGENTE, pero los gates están STALE en el HEAD (sin re-corrida). Las secciones históricas se conservan íntegras; las cifras `940/940` de `d51c368` y `445` del diferencial en `6328a28` son HISTÓRICAS y no acreditan el estado actual. Los bloqueos para re-correr son el checkout compartido, `/` con 2,5 GB libres (menor que `MIN_GB=12`) y la ausencia de gitleaks, trufflehog, osv-scanner, CycloneDX CLI y `k6`.

## B2: lote final sobre SHA `aabc7ef` (2026-12-05)

Todo sobre el mismo SHA `aabc7efb257cbe7ebe8cb5e42fc1150dbde00594`. Evidencia en `.artifacts/b2-aabc7ef/` (no versionada).

| Gate | Comando | Resultado |
|---|---|---|
| tsc estricto | `make verify-batch RUN_ID=b2-aabc7ef` | exit 0 |
| Vitest backend-node | idem | 110 archivos, 823/823 |
| Vitest frontend | idem | 20 archivos, 225/225 |
| Diferencial vs oraculo Java | idem (Node sin `ARAUCANO_*`/`LOGIN_MAX_*`, DB fresca) | 180/180 pass |
| E2E Playwright | `playwright test --reporter=line,json,junit`, Node con `LOGIN_MAX_*=100000` y flags Araucano, DB limpia | 240/240, 0 skipped, 0 flaky, 0 unexpected (`e2e.json`, `e2e.xml`) |

Cambios que explican 240 (antes 231): 9 casos nuevos de regresion del enlace de salto (360/768/1440 x 3 proyectos).

- Enlace de salto: con foco ocupa su propia fila (`position: static`); a 360 px el arreglo anterior (a la derecha) seguia tapando la marca. La prueba fallaba 3/3 antes y pasa 9/9 despues.
- La prueba G01 de foco visible dependia de `focus()` programatico; ahora llega a "Siguiente" con Tab real (54/54 en 2 repeticiones). Fallaba igual con el CSS original.
- Migrador canonico: `flywayChecksum` validado 20/20 contra `flyway_schema_history` real del oraculo (test `tests/migrador/flyway-checksums.test.ts`).
- Hallazgo Toba: el 0/65 del harness `siu-toba-node/scripts/parity-cli.sh` era invalido, el oraculo PHP corria sin `TOBA_DIR` y respondia "No se encuentra la carpeta de Toba" con exit 0. Corregido; capturas validas en `siu-toba-node/.artifacts/parity-cli-b2-captura-toba-dir/`. El despacho CLI Node sigue SIN portar (ver `docs/qa/TOBA-CLI-AUDIT-B2.md`).
- Limitacion: `make doctor` marca disco 6 GB < 12 GB en `/run/media/linsaftw/SDD` (disco completo al 100% por datos ajenos a este repo).

## Corte 2026-12-04 (medido hoy, sin run ID de la pasada salvo donde se indica)

Fuente de verdad de esta pasada: `docs/STATUS.md` (matriz de gates) y los reportes de `docs/qa/`. Cada cifra abajo tiene exit o fuente.

| Medicion | Valor | Fuente / exit |
|---|---|---|
| tsc backend-node | 0 errores | `npx tsc --noEmit -p tsconfig.json`, exit 0 |
| Vitest backend-node | 797/797, 106 archivos, 0 skips | `vitest run --fileParallelism=false`, 2026-12-04 |
| Diferencial Node vs oraculo Java | 180 pass / 0 diff / 0 gap con comparacion PROFUNDA de cuerpos (el harness anterior comparaba solo claves de primer nivel: su 180/0 era mas debil; con la comparacion corregida salieron 7 diffs reales, ya arreglados) | `.artifacts/dif-final-20261204/diff/report.json` |
| Upgrade V601/V602 bajo V1100 | `SIN_PERDIDA`, exit 0, rollback U1501 OK | run `upg601-r20261204164142`; `docs/qa/UPGRADE-V601-2026-12-04.md` |
| Seguridad npm audit | 0 vulnerabilidades (backend-node prod, frontend) | exit 0; `docs/qa/SEGURIDAD-2026-12-04.md` |
| STRIDE | H-1 a H-6 con pruebas; ver `docs/qa/SEGURIDAD-2026-12-04.md` | `backend-node/tests/seguridad/*.test.ts` |
| E2E Node | 231 passed, 0 failed, 0 skipped | corrida contra Node propio; historial de fallos en `docs/qa/E2E-FALLOS-2026-12-04.md` |
| UI axe 360/768/1440 | 24/24 sin sesion + 111 casos axe con sesion (37 por viewport) dentro de los 231 E2E | `.artifacts/ui-axe-20261204/`; `docs/qa/UI-AXE-2026-12-04.md` |
| Benchmark Java vs Node | RAM y tiempo de verificacion medidos (una corrida): `mvn verify` 317,5 s vs tsc+vitest 63,9 s | `docs/benchmarks/RESULTADOS-2026-12-04.md` |

Lo que sigue sin medirse: G03 por HTTP contra el stack completo (solo hay G03 con PostgreSQL real a nivel de servicio) y paridad de comportamiento con Toba (CLI Node 0/65). Ver la tabla "cierre de ola 9" al final de esta pasada para el resto.

## Matriz de evidencia, corte 2026-12-04 (HEAD `93d5b96`, corrida previa; HISTORICA: las cifras vigentes estan en la tabla de arriba y en "cierre de ola 9")

Esta matriz reemplaza las cifras de las secciones por caso de más abajo, que son del corte 2026-12-03 (HEAD `941232e`, sha `e7ec001` en los gates). Las secciones por caso quedan como historial y se citan solo donde la matriz no las contradice.

Reglas de lectura:

- **Run-id**: carpeta `.artifacts/runs/<run-id>/`. Corrida de esta pasada: `make verify` en HEAD `93d5b96`, dirty al inicio = 0 para backend.
- **Veredicto** sale del gate (`.artifacts/gates/*.json`) o del reporte del run (surefire o junit). `PASS` = exit 0 y 0 fallos. `NOT_RUN` = el test existe pero ninguna corrida lo ejecutó. `GAP` = no hay test o falta un paso.
- Los conteos de backend son los de surefire (`Tests run` por clase en `backend.log`), no de `@Test` en el código.

Gates del corte (los cuatro son reproducibles con `scripts/dev.sh status`):

| Gate | Run-id | SHA | Veredicto | Números |
|---|---|---|---|---|
| backend | `20261204T044617Z-148172-backend` | `93d5b96` | PASS | 223 tests, 0 fallos, 0 errores, 0 skip. 36 clases surefire |
| frontend | `20261204T044617Z-148172-frontend` y `20261204T044950Z-191409-frontend` | `93d5b96` | PASS | 188 tests vitest, 14 archivos, 0 fallos |
| e2e | `20261204T044617Z-148172-e2e` | `93d5b96` | PASS | 129 casos, 123 pasan, 0 fallos, 6 skip por diseño |
| compat | `20261204T041121Z-4064764-compat` (sha `e7ec001`) | `e7ec001` | **FAIL** | 0 tests coinciden con `*Compat*, *Toba*`. No se volvió a correr en `93d5b96` |

Causas de los 6 skip en e2e: `preinscripcion.g01.spec.ts` (`test.skip` si el proyecto no es `escritorio-1440`) y `inscripcion.g02.spec.ts` (mismo criterio). Son una corrida por base de datos, no fallos.

`make verify` del corte: `verify: PASS` (log en `.artifacts/swarm-docs-make-verify.out`, EXIT=0). Los números del gate `e2e` coinciden con 123 pasan + 6 skip del reporte junit.

### Matriz por caso

| ID | Fuente (SPEC §5 / mandato) | Caso | Tests reales (archivo verificado con `rg`) | Run-id | Veredicto | Límite / GAP |
|---|---|---|---|---|---|---|
| G01 | Preinscripción con borrador | Pasos, validación, autosave, reanudar | Backend: `preinscripcion/PreinscripcionApiIntegracionTest` (9), `preinscripcion/ReglasCamposTest` (11). Frontend: `frontend/src/features/alumno/__tests__/borrador.test.ts`, `preinscripcion.test.ts`. E2E: `e2e/preinscripcion.g01.spec.ts` (6 casos) | `...148172-backend`, `...148172-e2e` | Backend PASS. E2E PASS en escritorio-1440. 4 skip por diseño en 360 y 768 | Wizard de punta a punta solo se corre en escritorio. Autosave con caída de red: no hay test E2E |
| G02 | Autogestión e inscripción | Oferta, requisitos, historial, recibo, idempotencia, cancelación | Backend: `inscripcion/InscripcionIdempotenciaTest` (5), `InscripcionCancelacionTest` (9), `InscripcionApiTest` (7), `InscripcionAuditoriaTest` (2), `InscripcionLoginRealIntegracionTest` (5). E2E: `e2e/inscripcion.g02.spec.ts` (6 casos) | `...148172-backend`, `...148172-e2e` | Backend PASS. E2E PASS en escritorio-1440. 2 skip por diseño | La regla de cancelación "reversible" solo se prueba contra reglas de demo |
| G03 | Concurrencia y cupos | 100 concurrentes sobre el último cupo, 0 sobreventa, repetición segura | Backend: `inscripcion/InscripcionConcurrenciaTest` (3), con PostgreSQL 17 por Testcontainers. Carga: `benchmarks/k6/g03-last-seat.js` | `...148172-backend` | Prueba de integración PASS. **k6 NOT_RUN** | No hay números de p50/p95/p99 ni tasa de error. `docs/BENCHMARKS.md` marca las corridas previas como no válidas |
| G04 | Acceso: recuperación, rate limit, sesión | Token de un uso, expiración, rate limit, sin enumeración | Backend: `acceso/AccesoIntegracionTest` (12), `acceso/AccesoLimiteTasaTest` (3), `acceso/ReglasAccesoTest` (6). E2E: solo mock (`page.route`) | `...148172-backend` | Backend PASS. E2E NO prueba backend real | Bloqueo de cuenta sin prueba de extremo a extremo |
| G05 | UX móvil, teclado, axe | 360, 768, 1440; axe WCAG 2.2 AA; desborde | E2E: `alumno.journeys.spec.ts` (36), `docente-admin.a11y.spec.ts` (45), `docente-notas.flujo.spec.ts` (6), `shell.spec.ts` (9) | `...148172-e2e` | PASS (0 fallos en los 96 casos de estos 4 specs) | Revisión manual de teclado y lector de pantalla **NOT_RUN** (no se hizo). Solo axe automatizado |
| G06 | Notas y actas | BigDecimal, cierre, reapertura, correcciones, export, coma y punto | Backend: `notas/ValorNotaTest` (17), `notas/ExportadorCsvTest` (4), `notas/NotasActaComisionIntegracionTest` (1). Frontend: `features/docente/notas.test.ts`, `features/alumno/__tests__/notas.test.ts`. Backend **NO corre**: `notas/NotasFlujoIT` (9 `@Test`) | `...148172-backend` | Surefire PASS para las 22 unitarias. **NotasFlujoIT NOT_RUN** | Escala parametrizable por institución no verificada |
| G07 | Oferta y currícula | Materias, comisiones, correlativas, cupos, certificados | Backend: `catalogo/CurriculaIntegrationTest` (5), `OfertaIntegrationTest` (4), `CertificadoIntegrationTest` (3), `SeedDemoIntegrationTest` (2), `CatalogoDocenteComisionesIntegracionTest` (3) | `...148172-backend` | PASS (17 casos) | Sin E2E de oferta. Los rollback `U200` a `U203` están en `backend/db/rollback/`, sin prueba de ejecución |
| A01 | Araucano: catálogos y exportación por período | Recuentos, encoding, reejecución idempotente | Backend: `araucano/AraucanoIntegrationTest` (9), `AraucanoUnitTest` (9), `AraucanoAislamientoLoginRealIntegracionTest` (5). E2E: `e2e/araucano.spec.ts` (3 casos, 1 por viewport: "genera, valida y descarga sin error de encabezado") | `...148172-backend`, `...148172-e2e` | PASS | Formato **no oficial**: layout de archivos 0, 1, 2, 3 y 13 no público (`docs/inventory/contratos-api.md` §7) |
| W01 | Interoperabilidad: linaje, calidad, cuarentena, replay | Dedup, cuarentena, reproceso idempotente | Backend: `interop/InteropPostgresTest` (6), `interop/InteropApiTest` (5), `interop/ReglasCalidadTest` (7) | `...148172-backend` | PASS (18 casos) | Fuentes sintéticas. Sin adaptadores a sistemas reales |
| W02 | Tablero: filtros, supresión k=5, CSV con diccionario | Grupos bajo k no se publican; no cruce entre instituciones | Backend: `tablero/TableroUnitTest` (5), `TableroIntegracionTest` (9), `TableroAgregadosIntegracionTest` (8). E2E: `e2e/tablero.spec.ts` (18 casos, 6 tests por 3 viewports), incluye "grupo bajo k=5 aparece suprimido" | `...148172-backend`, `...148172-e2e` | PASS | k=5 sin verificación normativa (ver `docs/adr/0011-k-anonimato-tablero.md`). Supresión por celda sin complementaria |
| W03 | Simulador: restricciones, cupos, horas, incertidumbre | Escenarios y costos sin decisiones laborales | Backend: `simulador/SimuladorIntegracionTest` (3), `simulador/CalculadoraSimulacionTest` (9) | `...148172-backend` | PASS (12 casos) | Sin E2E. Sin separación medida entre horas contratadas, reportadas y cobertura en UI |
| E01 | Pagos y documentos (sandbox) | Idempotencia, conciliación, sin tarjetas reales | Backend: `pagos/PagosIntegracionTest` (13), `pagos/PagosSandboxLecturasIntegracionTest` (6), `pagos/PagosSinInstitucionIntegracionTest` (2), `pagos/dominio/FirmaWebhookSandboxTest` (4) | `...148172-backend` | PASS (25 casos) | Sandbox de fixture, sin pasarela real. Sin E2E |
| AI01 | Tickets: triage, reproducción, test rojo, parche, verde, PR borrador | Run idempotente, aprobación humana | Backend: `tickets/TicketPipelineIT` (8 `@Test`). Es el único test de tickets del repo | `...148172-backend` | **NOT_RUN** (sufijo `IT`, `pom.xml` sin failsafe; surefire no lo listó) | Sin ejecución verificada. Sin E2E. Ver `docs/adr/0012-pipeline-tickets-ia-controlada.md` |
| Transversal | ADR 0004 (tenancy), SPEC §4.2 | Aislamiento de datos entre instituciones | Backend: `soporte/RolesYTenantLoginRealIntegracionTest` (11) | `...148172-backend` | PASS | — |

Correcciones de esta matriz frente a las secciones de abajo (corte 2026-12-03):

- G01: `alumnoApi.ts` ya no llama a `/api/demo/v1/alumno`. Usa `/api/demo/v1/preinscripcion/borradores` y `/api/demo/v1/inscripcion/*` (verificado con `rg`). El comentario de `e2e/alumno.journeys.spec.ts` línea 5 todavía menciona `/alumno` y está desactualizado.
- E2E: el reporte de `docente-admin` con 38 fallos del corte anterior ya no existe en el run `148172`: 0 fallos en todos los specs.
- Conteos corregidos a surefire: `AraucanoIntegrationTest` 9 (no 7), `InteropPostgresTest` 6, `InteropApiTest` 5, `TableroIntegracionTest` 9, `TableroAgregadosIntegracionTest` 8, `ValorNotaTest` 17.
- `e2e/araucano.spec.ts` es nuevo en el corte y no figuraba antes.

### Correcciones de esta pasada (leídas contra los reportes reales)

- **`e2e/junit.xml` no existe en el repo.** `.artifacts/e2e/junit.xml` tiene 102 bytes, `tests="0"`, 2026-12-03 22:20. No registra casos. Las cifras "96 casos", "0 fallos" y "48 errores" de este documento y de `README.md` no salen de ese archivo y se retiran.
- **El reporte E2E válido es `.artifacts/e2e/docente-admin-junit.xml`** (2026-12-03 21:52): 96 casos, 38 fallos y 1 error, por spec y viewport: `alumno.journeys` 12 por viewport con 1 fallo cada uno (3 en total, no 0); `docente-admin.a11y` 15 por viewport con 14, 7 y 8 fallos (29 en total, no "42 errores"); `docente-notas.flujo` 2 por viewport con 2 fallos (6); `shell` 3 por viewport con 1 error en escritorio-1440.
- **`.artifacts/e2e/sesion/` no está vacío**: contiene `admin.json` y `docente.json`. El fallo `Error reading storage state` de las corridas anteriores ya no es el único motivo; hay que revisar la corrida con esos archivos antes de afirmar la causa.
- **Benchmarks**: sí existen corridas en `.artifacts/benchmarks/` (`20261204T010214Z`, `20261204T010808Z`). Ninguna produjo un resultado válido. Ver `docs/BENCHMARKS.md`. La afirmación "no hay resultados versionados" describe el estado de aceptación, no la ausencia de archivos.
- **`*IT.java` no se ejecuta en `mvn verify`**: `backend/pom.xml` no configura failsafe y surefire solo toma `*Test`. `NotasFlujoIT` (9 `@Test`) y `TicketPipelineIT` (8 `@Test`) no tienen reporte en `surefire-reports`, así que los 179 tests de `gate8.log` no los incluyen. Su resultado es NOT_RUN. (La cifra "7" de AI01 era incorrecta: hay 8.)
- **`ValorNotaTest`**: el reporte tiene 17 casos (incluye parametrizados); la cifra "7" de G06 no coincide.
- `scripts/benchmark.sh` no usa `flock`: `make benchmark` no respeta el lock de `scripts/dev.sh`.
- `docs/sources.yml`: js-app-launcher pasa a MIT declarado en `package.json` y `bower.json`, sin archivo LICENSE en la raíz.

## Cómo leer cada bloque

- **Fuente:** de dónde sale el caso. Para los síntomas, la fuente declarada en SPEC §5 son hilos públicos del foro SIU y dos hilos de Reddit. **No se leyeron en esta pasada.** El síntoma es una hipótesis tomada del criterio de aceptación de SPEC §5.
- **Síntoma:** lo que el caso debe evitar. Es hipótesis, salvo que se diga otra cosa.
- **Reproducción:** cómo se vería el caso en la demo o en los tests. No se ejecutó.
- **Test:** clases de prueba en `backend/src/test/java/ar/linsaftw/demo/` o specs en `e2e/` y `frontend/src/`. La cantidad es de anotaciones `@Test`, no de ejecuciones.
- **Commit:** commits que introducen o corrigen el caso.
- **Resultado:** lo registrado en `.artifacts/`.
- **Limitación:** lo que no está cubierto.

Referencia de resultados:

- `gate8.log`: `mvn verify` del backend. `Tests run: 179, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`, 2026-12-03 21:29 (-03). Es anterior a `941232e`.
- `e2e/junit.xml`: 96 casos = 4 specs x 3 viewports (`movil-360`, `tablet-768`, `escritorio-1440`). Por spec, sumando viewports: `alumno.journeys` 36 casos, 0 fallos. `shell` 9 casos, 0 fallos. `docente-admin.a11y` 45 casos, 42 errores. `docente-notas.flujo` 6 casos, 6 errores. Errores de `docente-admin` y `docente-notas`: `Error reading storage state from .../e2e/sesion/docente.json` (muestreado; no se revisaron los 48 uno por uno).
- `e2e/docente-admin-junit.xml`: 96 casos, 38 fallos y 1 error. Mensajes: `expect(page).toHaveURL` (19), `expect(locator).toBeVisible` (14), `toContainText` (3), desborde horizontal (2), `net::ERR_NETWORK_CHANGED` (1).
- `.artifacts/e2e/test-results/.last-run.json`: `"status": "failed"`.
- `.artifacts/fails.txt`: lista de fallos históricos de backend, sin fecha. Los casos correlacionados se detallan en la sección "Historial de fallos" de este documento.

---

## G01 Preinscripción con borrador

- **Fuente:** SPEC §5, G01. Hilos foro SIU citados en SPEC §5 (no leídos).
- **Síntoma (hipótesis):** pérdida de campos al caer la red, doble envío, no se puede reanudar tras login.
- **Reproducción:** UI `/preinscripcion` con `make demo` (no ejecutado). Estados de error: `e2e/alumno.journeys.spec.ts`, test "G01 error 503 de carreras".
- **Test:** backend `PreinscripcionApiIntegracionTest` (9), `ReglasCamposTest` (11). Frontend `alumno/__tests__/borrador.test.ts`, `preinscripcion.test.ts`. E2E `alumno.journeys` (axe y desborde, por viewport).
- **Commit:** `f60d896` (feat borrador con pasos y autosave), `e5839e2` (flujos de alumno).
- **Resultado:** backend incluido en `gate8` (verde). E2E `alumno.journeys`: 12 casos por viewport, 0 fallos en `junit.xml`.
- **Limitación:** el frontend llama a `/api/demo/v1/alumno/...` (`frontend/src/features/alumno/api/alumnoApi.ts`). **El backend no tiene ningún controlador bajo `/api/demo/v1/alumno`.** La preinscripción real del backend está en `/api/demo/v1/preinscripcion/borradores`. Los tests de alumno que llegan a la API usan `page.route` (mocks), así que no prueban el backend real. Un flujo real contra el backend fallaría en esas llamadas. No verificado contra un stack levantado.

## G02 Autogestión e inscripción

- **Fuente:** SPEC §5, G02.
- **Síntoma (hipótesis):** repetir la solicitud crea dos inscripciones; cancelar no es reversible según reglas; recibo no durable.
- **Reproducción:** `POST /api/demo/v1/inscripcion/solicitudes` dos veces con el mismo `Idempotency-Key` y mismo cuerpo (debe devolver el mismo resultado). Luego `POST .../cancelacion` y `POST .../reactivacion`. No ejecutado.
- **Test:** `InscripcionIdempotenciaTest` (5: misma clave y mismo cuerpo devuelve el mismo resultado sin duplicar; misma clave en otro alumno es independiente; una inscripción activa no se duplica con otra clave; oferta de otra institución no se alcanza). `InscripcionCancelacionTest` (9), `InscripcionApiTest` (7), `InscripcionAuditoriaTest` (2). E2E `alumno.journeys` G02 (axe y desborde).
- **Commit:** `7853a9f` (inscripción idempotente, cupos con bloqueo), `bb34e0e` (esquema V400-V401 con auditoría append-only), `7f458c3` (pedido de dependencias, contrato y puertos, sólo documentación), `8c6d548`, `936675e`, `84badcd` (correcciones de SQL de lista de espera y solicitud, ver historial).
- **Resultado:** cubierto por `gate8`. E2E G02 en `junit.xml`: 0 fallos.
- **Limitación:** no hay OpenAPI validado (`contracts/` vacío). La cancelación "reversible según reglas" depende de reglas que sólo se verifican en `InscripcionCancelacionTest`; no se compararon con reglas institucionales reales. Ver limitación de `/api/demo/v1/alumno` en G01.

## G03 Concurrencia y cupos (último cupo)

- **Fuente:** SPEC §5, G03; SPEC §7 (100 concurrentes, 0 sobreventas).
- **Síntoma (hipótesis):** sobreventa del último cupo con peticiones concurrentes.
- **Reproducción:** `make benchmark` (k6 `benchmarks/k6/g03-last-seat.js`) contra un stack levantado. **No ejecutado. No hay resultados versionados.** Test de integración con PostgreSQL real: `InscripcionConcurrenciaTest` (`cienPeticionesSobreUltimoCupoNuncaSobrevenden`, `cienHilosConLaMismaClaveDevuelvenUnaSolaSolicitud`, `liberarCupoPromueveAlPrimeroDeLaListaSinTocarElContador`).
- **Test:** `InscripcionConcurrenciaTest` (3). El bloqueo es `SELECT ... FOR UPDATE` sobre la oferta en `InscripcionService` e `InscripcionRepository`. El endpoint `POST /catalogo/comisiones/{id}/cupo/reservas` no se revisó en esta pasada.
- **Commit:** `7853a9f` (cupos con bloqueo en PostgreSQL), `e7969ec` (infra: benchmark G03), `8c6d548` (fix de SQL de lista de espera). Historial de fallo en `fails.txt`: `BadSqlGrammarException` en `inscripcion_lista_esperaWHERE`, corregido por `8c6d548`.
- **Resultado:** `gate8` incluye `InscripcionConcurrenciaTest`. Resultado de k6: **no existe**.
- **Limitación:** los resultados de 100 concurrentes, p50 o p95 y tasa de errores **no fueron medidos**. El script k6 está en el árbol de trabajo con cambios sin commitear (`benchmarks/k6/g03-last-seat.js` figura modificado en `git status`). No hay `docs/BENCHMARKS.md`.

## G04 Acceso: recuperación, rate limit y sesiones

- **Fuente:** SPEC §5, G04.
- **Síntoma (hipótesis):** enumeración de usuarios por recuperación, tokens reutilizables, fuerza bruta sin límite, sesiones vencidas que siguen válidas.
- **Reproducción:** `POST /api/demo/v1/acceso/recuperaciones` con usuario existente e inexistente (respuesta idéntica), luego `POST .../recuperaciones/confirmaciones` dos veces con el mismo token (la segunda debe fallar). Los límites de login por IP y por usuario son `DEMO_ACCESO_LOGIN_POR_IP` (30) y `DEMO_ACCESO_LOGIN_POR_USUARIO` (20) en `docker-compose.yml`. No ejecutado.
- **Test:** `AccesoIntegracionTest` (12: `credencialesIncorrectasYUsuarioInexistenteDanRespuestaIdentica`, `mutacionSinTokenCsrfEsRechazada`, `recuperacionNoEnumeraYTokenEsDeUnSoloUso`, `tokenVencidoEsRechazado`, `reseteoCierraSesionesPreviasDelUsuario`, `logoutInvalidaLaSesionEnServidor`, `auditoriaEsDeSoloInsercion`, `usuarioSinclaveDeDemoNoSePersisteEnClaro`, entre otras). `AccesoLimiteTasaTest` (3). `ReglasAccesoTest` (6). E2E `alumno.journeys`: "G04 rate limit 429" con mock.
- **Commit:** `f65e764` (cuentas, recuperación con token de un solo uso, sesión), `caccd38` (403 explícito; las pruebas envían token CSRF), `84badcd` (sesiones vencidas por `ConcurrentSessionFilter`), `d70d7e5` (sesión vencida responde 401 y no 200).
- **Resultado:** cubierto por `gate8`. `fails.txt` registraba `expected 202 but was 401` en `AccesoIntegracionTest` y `AccesoLimiteTasaTest`, y `expected 403 but was 401`. Los commits `caccd38` y `d70d7e5` apuntan a esas causas. **La correlación es probable, no verificada con una corrida previa y posterior.**
- **Limitación:** la UI de recuperación del alumno usa `/api/demo/v1/alumno/acceso/recuperacion` (mismo problema que G01). El límite de tasa se prueba en unidad e integración, no contra tráfico real. Sin pruebas de bloqueo de cuenta verificadas de extremo a extremo.

## G05 UX móvil, teclado y accesibilidad

- **Fuente:** SPEC §5, G05 (360, 768, 1440; axe; Playwright; WCAG 2.2 AA).
- **Síntoma (hipótesis):** violaciones axe, desborde horizontal, foco perdido, errores sin anunciar.
- **Reproducción:** `make verify` no corre E2E. Se corre con Playwright sobre el stack o el servidor de desarrollo (no ejecutado en esta pasada).
- **Test:** `e2e/alumno.journeys.spec.ts`, `e2e/docente-admin.a11y.spec.ts`, `e2e/docente-notas.flujo.spec.ts`, `e2e/shell.spec.ts`, con axe (`@axe-core/playwright` 4.14.1). Commits de UI: `e5839e2`, `a93f9b7`, `f42338f`, `941232e`, `6aaa714`.
- **Commit:** `a93f9b7` (pantallas docente y admin), `f42338f` (specs Playwright con axe para docente y admin), `941232e` (shell, rutas, login, specs E2E). `941232e` es posterior a los reportes de `.artifacts/e2e`.
- **Resultado:**
  - `e2e/junit.xml`: alumno (12 por viewport) y shell (3 por viewport) pasan. `docente-admin.a11y` tiene 14 errores por viewport (42 en total), y `docente-notas.flujo` 2 por viewport (6). Causa visible: sesión de docente no encontrada (`e2e/sesion/docente.json`).
  - `e2e/docente-admin-junit.xml`: 38 fallos y 1 error en 96 casos. Fallos de URL (`toHaveURL`), visibilidad y texto. Uno con `net::ERR_NETWORK_CHANGED`.
  - **No hay corrida verde registrada de G05 para docente ni admin.**
- **Limitación:** `.artifacts/e2e/sesion/` está vacío, y `e2e/sesion/` no existe en el árbol revisado. `e2e/support.ts` define `DIR_SESION` como `e2e/sesion`, y `global-setup.ts` lo usa. Por qué el archivo de sesión no se generó en la corrida registrada: **no confirmado**. La revisión manual de teclado y lector de pantalla no se hizo.

## G06 Notas y actas

- **Fuente:** SPEC §5, G06.
- **Síntoma (hipótesis):** redondeo en notas, pérdida de precisión con coma o punto decimal, correcciones sin auditoría, cierre o reapertura sin control.
- **Reproducción:** `PUT /api/demo/v1/notas/actas/{id}/calificaciones/{inscripcionId}` con `7,5` y con `7.5`; `POST .../cierre`, `POST .../reapertura`, `POST .../correcciones`, `GET .../historial`, `GET .../exportacion`. No ejecutado.
- **Test:** `ValorNotaTest` (7), `NotasFlujoIT` (9), `ExportadorCsvTest` (4). Frontend: `docente/notas.test.ts`, `alumno/__tests__/notas.test.ts`, `admin/logica.test.ts`.
- **Commit:** `19df7b6` (escala con BigDecimal, actas con cierre y reapertura, correcciones).
- **Resultado:** cubierto por `gate8`. Frontend tests: no ejecutados en esta pasada.
- **Limitación:** no revisé si la escala es parametrizable por institución (el SPEC lo pide). No hay reglas de institución reales.

## G07 Oferta y currícula

- **Fuente:** SPEC §5, G07.
- **Síntoma (hipótesis):** correlatividades mal calculadas, cupos inconsistentes, certificados no verificables.
- **Reproducción:** `GET /api/demo/v1/catalogo/carreras`, `GET /api/demo/v1/catalogo/planes/{id}/correlativas`, `POST /api/demo/v1/catalogo/planes/{id}/evaluacion-cursada`, `GET /api/demo/v1/catalogo/certificados/{codigo}/verificacion`. No ejecutado.
- **Test:** `CurriculaIntegrationTest` (5), `OfertaIntegrationTest` (4), `CertificadoIntegrationTest` (3), `SeedDemoIntegrationTest` (2). Fixture `fixtures/catalogo/seed-2027.json`.
- **Commit:** `dd92523` (migraciones V200 a V203 y rollbacks U200 a U203), `aadda05` (dominio, servicios y API), `00f3726` (tests con Testcontainers PostgreSQL 17 y fixture semilla).
- **Resultado:** cubierto por `gate8`.
- **Limitación:** las migraciones `U200` a `U203` están en `backend/db/rollback/`, fuera de la carpeta de Flyway (`backend/src/main/resources/db/rollback/`). Su ejecución no está probada.

## A01 Araucano: catálogos y exportación por período

- **Fuente:** SPEC §5, A01; `docs/inventory/contratos-api.md` §6 (archivos 0, 1, 2, 3 y 13).
- **Síntoma (hipótesis):** recuentos que no cuadran entre período y exportación, encoding roto, reejecución que duplica.
- **Reproducción:** `POST /api/demo/v1/araucano/periodos/{anio}/exportaciones`, luego `GET .../exportaciones/{id}/contenido`. Repetir la exportación con el mismo período. No ejecutado.
- **Test:** `AraucanoIntegrationTest` (7, PostgreSQL 17 con un periodo propio por prueba), `AraucanoUnitTest` (9).
- **Commit:** `ace0349` (catálogos A01, fuente sintética, exportación por período).
- **Resultado:** cubierto por `gate8`.
- **Limitación:** el formato **no es el oficial**. El layout de los archivos 0, 1, 2, 3 y 13 no es público (contratos-api §7). La validación contra un archivo oficial no existe. No se publican datos nominales, y todo el contenido es sintético.

## W01 Interoperabilidad: fuentes sintéticas, linaje, calidad y cuarentena

- **Fuente:** SPEC §5, W01.
- **Síntoma (hipótesis):** duplicados entre fuentes, registros que se pierden sin cuarentena, reprocesos no idempotentes.
- **Reproducción:** `POST /api/demo/v1/interop/lotes/sinteticos`, `GET .../lotes/{id}/quarantine`, `POST .../lotes/{id}/replay`, `GET .../entidades/{id}/linaje`, `GET .../agregados`. No ejecutado.
- **Test:** `InteropPostgresTest` (6: `sinteticoTodosLosRegistrosTerminanEnUnEstado`, `mismoContenidoEsIdempotente`, `conflictoDeduplicacionYDuplicadoExactoQuedanEnCuarentenaOLinaje`, `reprocesoDeCuarentenaEsIdempotenteSinCambioDeReglas`, `loteConTipoNoAdmitidoOLineaRepetidaSeRechaza`, `ingestasConcurrentesDelMismoLoteCreanUnaSolaVez`), `InteropApiTest` (5), `ReglasCalidadTest` (7).
- **Commit:** `4592d95` (fuentes sintéticas, linaje, calidad, dedup, cuarentena).
- **Resultado:** cubierto por `gate8`.
- **Limitación:** las fuentes Guaraní, Araucano, Mapuche, Pilagá y Kolla son **sintéticas**. No hay adaptadores hacia sistemas reales (`FuenteSinteticaAdapter`). Las reglas de dedup son las del demo, no las de una institución.

## W02 Tablero de gestión (agregados y supresión)

- **Fuente:** SPEC §5, W02.
- **Síntoma (hipótesis):** grupos de menos de 5 personas visibles; CSV sin diccionario; filtros que cruzan instituciones.
- **Reproducción:** `GET /api/demo/v1/tablero/{indicador}`, `GET /api/demo/v1/tablero/{indicador}/export.csv`, `GET /api/demo/v1/tablero/diccionario`. No ejecutado.
- **Test:** `TableroIntegracionTest` (8, incluye `institucionesNoSeCruzan`), `TableroUnitTest` (5, supresión).
- **Commit:** `59d0a99` (agregados con supresión k=5 y CSV o API con diccionario), `eb739ee` (PostgreSQL 17 y unitarias de supresión), `63e3917` (`institucionesNoSeCruzan` compara contra grupos publicables).
- **Resultado:** cubierto por `gate8`. Historial en `fails.txt`: `expected 76L but was 73L` y `syntax error at or near "="` en `TableroIntegracionTest`. La corrección más cercana es `63e3917`. **No verificado** qué commit resolvió el error de SQL.
- **Limitación:** no se comparó con Wichi. El umbral k es configurable en `TableroProperties`, con piso 5 según su Javadoc. No revisé si la configuración cambia por institución.

## W03 Simulador de carga docente

- **Fuente:** SPEC §5, W03.
- **Síntoma (hipótesis):** horas contratadas mezcladas con actividad reportada; decisiones laborales emitidas por el simulador; resultados sin incertidumbre.
- **Reproducción:** `POST /api/demo/v1/simulador/escenarios`, `POST .../docentes`, `POST .../comisiones`, `POST .../restricciones`, `POST .../corridas`, `GET .../resultado`. No ejecutado.
- **Test:** `CalculadoraSimulacionTest` (9), `SimuladorIntegracionTest` (3, PostgreSQL 17).
- **Commit:** `2741835` (esquema V900 y rollback), `2d63467` (cálculo y API), `95801a5` (pruebas de cálculo e integración), `535c126` (corrige URLs y autenticación en `SimuladorIntegracionTest`).
- **Resultado:** cubierto por `gate8`. Historial en `fails.txt`: `Response status expected:<201> but was:<405>` en `SimuladorIntegracionTest`. Corresponde al área de `535c126`. **Causa exacta no verificada.**
- **Limitación:** no revisé en detalle cómo se modela la incertidumbre ni los costos (aparecen en `CalculadoraSimulacion` y `ModeloSimulacion`). Que el simulador no emita decisiones laborales es un requisito de SPEC; no se verificó con pruebas específicas.

## E01 Pagos: sandbox de pago extranjero

- **Fuente:** SPEC §5, E01.
- **Síntoma (hipótesis):** doble cobro por reintento, webhook sin firma, conciliación que no cuadra.
- **Reproducción:** `POST /api/demo/v1/pagos/ordenes` con `Idempotency-Key` (8 a 64 caracteres) dos veces. Reutilizar la clave con otro cuerpo debe dar 422 `IDEMPOTENCY_KEY_REUSED`. `POST /api/demo/v1/pagos/webhooks/sandbox` con firma. `GET /api/demo/v1/pagos/conciliacion`. No ejecutado.
- **Test:** `PagosIntegracionTest` (13, PostgreSQL 17, sin H2), `FirmaWebhookSandboxTest` (4).
- **Commit:** `9ebde2b` (sandbox E01 con fixture, idempotencia y conciliación), `c1a8ca3` (ancho de columna `naturaleza`, ACREEDORA tiene 9 caracteres), `fdfd673` (cadena de captura redundante), `cb3517d` (un solo bean `Clock` compartido).
- **Resultado:** cubierto por `gate8`.
- **Limitación:** es un **sandbox**. No hay pasarela real, no hay cobros reales, no hay tarjetas. El nombre "SQ" del puerto no corresponde a una integración conectada.

## AI01 Tickets y QA (pipeline sintético)

- **Fuente:** SPEC §5, AI01.
- **Síntoma (hipótesis):** un parche se aplica sin test rojo previo; un ticket se cierra sin aprobación humana; se ejecutan acciones externas.
- **Reproducción:** `POST /api/demo/v1/tickets/runs` con un ticket sintético, luego `POST .../stages/next` o `.../stages/run` hasta `PR_DRAFTED`, y `POST .../decision`. Las etapas son TRIAGE, REPRODUCE, RED_TEST, PATCH, GREEN_TEST y PR_DRAFT (`Stage.java`). No ejecutado.
- **Test:** `TicketPipelineIT` (7): `fullPipelineReachesDraftWithRedThenGreenEvidence`, `createIsIdempotentForSameKeyAndRejectsDifferentPayload`, `nonReproducibleSymptomFailsAtReproduceAndStopsRun`, `concurrentAdvanceWithExpectedStatusRunsTriageOnce`, `humanDecisionIsOnlyAllowedOnDraftAndApprovalIsTerminal`, `publicTicketIsTriagedWithoutExternalActionsAndCanBeRejected`, entre otras.
- **Commit:** `1831a04` (pipeline AI01 de tickets sintéticos con migración V1100).
- **Resultado:** cubierto por `gate8`.
- **Limitación:** es un pipeline **sintético**. En `TicketPipelineService` la etapa PATCH devuelve `diff_applied_to_source_tree=false` y usa un catálogo de chequeos (`fixed`). La etapa PR_DRAFT responde `pr_sent=false` y genera texto de borrador. No abre PRs, no toca tickets externos ni hace deploy. Un parche real sobre código no está implementado.

---

## Matriz fuente -> caso -> test -> resultado

Leída de `backend/target/surefire-reports/TEST-*.xml` (179 casos en 28 suites, 0 fallos, 0 errores, 0 omitidos; coincide con `gate8.log`) y de `.artifacts/e2e/docente-admin-junit.xml`. Cifras de clases: `tests` del XML.

| Fuente | Caso | Test (reporte real) | Backend | E2E (`docente-admin-junit.xml`) | Resultado |
|---|---|---|---|---|---|
| SPEC §5 G01 | Preinscripción con borrador | `PreinscripcionApiIntegracionTest` 9, `ReglasCamposTest` 11 | pass | `alumno.journeys` 12 x 3, 1 fallo por viewport | Backend verde. E2E con fallos. Llamadas de alumno a `/alumno/...` sin controlador (ver G01) |
| SPEC §5 G02 | Autogestión e inscripción | `InscripcionIdempotenciaTest` 5, `InscripcionCancelacionTest` 9, `InscripcionApiTest` 7, `InscripcionAuditoriaTest` 2 | pass | incluido en `alumno.journeys` | Backend verde |
| SPEC §5 G03 | Último cupo, 100 concurrentes | `InscripcionConcurrenciaTest` 3 | pass (100 hilos, PostgreSQL) | no aplica | Integración verde. Benchmark HTTP **NOT_RUN válido** (ver BENCHMARKS) |
| SPEC §5 G04 | Acceso, recuperación, rate limit | `AccesoIntegracionTest` 12, `AccesoLimiteTasaTest` 3, `ReglasAccesoTest` 6 | pass | mocks en `alumno.journeys` | Backend verde. El 429 del login de k6 (`010808Z`) confirma el límite en vivo |
| SPEC §5 G05 | UX móvil, axe, 360/768/1440 | specs Playwright | no aplica | `docente-admin.a11y` 29 fallos; `docente-notas.flujo` 6; `shell` 1 error | **FAIL**. No hay corrida verde de docente ni admin |
| SPEC §5 G06 | Notas y actas | `ValorNotaTest` 17, `ExportadorCsvTest` 4, `NotasFlujoIT` 9 (no ejecutado) | pass (sin `NotasFlujoIT`) | no revisado | Parcial: el flujo de integración no corre en `mvn verify` |
| SPEC §5 G07 | Oferta y currícula | `CurriculaIntegrationTest` 5, `OfertaIntegrationTest` 4, `CertificadoIntegrationTest` 3, `SeedDemoIntegrationTest` 2 | pass | no aplica | Backend verde |
| SPEC §5 A01 | Araucano | `AraucanoIntegrationTest` 7, `AraucanoUnitTest` 9 | pass | no aplica | Backend verde. Exportación sintética (ADR 0010) |
| SPEC §5 W01 | Interoperabilidad | `InteropPostgresTest` 6, `InteropApiTest` 5, `ReglasCalidadTest` 7 | pass | no aplica | Backend verde |
| SPEC §5 W02 | Tablero y supresión | `TableroIntegracionTest` 8, `TableroUnitTest` 5 | pass | no aplica | Backend verde |
| SPEC §5 W03 | Simulador docente | `CalculadoraSimulacionTest` 9, `SimuladorIntegracionTest` 3 | pass | no aplica | Backend verde |
| SPEC §5 E01 | Pagos, sandbox extranjero | `PagosIntegracionTest` 13, `FirmaWebhookSandboxTest` 4 | pass | no aplica | Backend verde. Sandbox sin dinero real |
| SPEC §5 AI01 | Tickets y QA | `TicketPipelineIT` 8 (no ejecutado) | sin reporte | no aplica | NOT_RUN |
| Infra | Arranque de aplicación | `BackendApplicationTests` 1 | pass | no aplica | Verde |

Totales: suites con reporte = 28; casos = 179; NOT_RUN = `NotasFlujoIT`, `TicketPipelineIT`, benchmarks HTTP de G03 y lecturas; FAIL = G05 (E2E).

## Historial de fallos (`.artifacts/fails.txt`)

Reporte sin fecha. Cada entrada se correlaciona con el commit que toca ese punto. La correlación es probable, no verificada con una corrida antes y después.

| Suite | Error registrado | Commit posible | Estado |
|---|---|---|---|
| `inscripcion.InscripcionConcurrenciaTest` | `BadSqlGrammarException`: `inscripcion_lista_esperaWHERE` (falta espacio) | `8c6d548` | Corrección directa en el mensaje de error. |
| `acceso.AccesoIntegracionTest`, `AccesoLimiteTasaTest` | `expected 202 but was 401`, `expected 403 but was 401` | `caccd38`, `d70d7e5` | Probable. |
| `simulador.SimuladorIntegracionTest` | `expected 201 but was 405` | `535c126` | Probable. |
| `tablero.TableroIntegracionTest` | `expected 76 but was 73`, `syntax error at or near "="` | `63e3917` (o `59d0a99`) | No verificado. |

## Qué no está cubierto por ningún caso

- **OpenAPI de `/api/demo/v1`** (`contracts/demo-v1.yaml`): no existe.
- **API REST Guaraní v1 y v2**: no existe ningún adaptador ni prueba. Ver `docs/COMPATIBILITY.md` §2.
- **Fork Toba y diferencial contra baseline**: no existe.
- **Benchmarks con resultados** (k6 G03 y resto): no hay resultados versionados.
- **Seguridad** (SECURITY.md, SAST, secret scan, SBOM de backend): no hay.
- **Backup, restauración y rollback de migraciones**: no hay pruebas.

## 2026-12-04 (cierre de ola 9, SHA de codigo 60e4e15)

Todo con datos sinteticos, una corrida por item salvo indicacion.

| Gate | Comando | Resultado |
|---|---|---|
| Diferencial Java vs Node | `scripts/diff/diff-routes.sh cmp-fin-b` (oraculo reiniciado, limitador limpio) | exit 0; 180 pass, 0 diff, 0 gap, 0 sin_fixture; report sha256 53c9f776b2f3205a |
| tsc estricto | `npx tsc --noEmit -p tsconfig.json` (backend-node) | 0 errores, 7,1 s |
| Vitest backend-node | `vitest run --fileParallelism=false` | 726/726, 93 archivos, 0 skips (rg skip/todo = 0), 56,8 s |
| Vitest en checkout limpio | `git clone --local` en work/clean-checkout, `npm ci` (1,8 s), tsc, vitest | 726/726 |
| Demo en checkout limpio | build `tsc -p tsconfig.build.json`, DB clonada, login alumno + GET /catalogo/carreras | login 200, carreras 200 con datos |
| E2E Playwright | 3 viewports (360/768/1440) contra Node propio | 231 passed, 0 failed, 0 skipped |
| axe WCAG 2.2 AA con sesion | 111 casos axe (37 por viewport) incl. admin, docente, B01-06, C01-06, D01 | pasan dentro de los 231 |
| G03 100 concurrentes | `vitest run tests/inscripcion/g03.db.test.ts concurrencia.db.test.ts` | 5/5, sin sobreventa |
| Upgrade/rollback Node V1500/V1510 | `scripts/db/upgrade-v1500-test.sh` | SIN_PERDIDA: 55 tablas previas con conteos identicos tras aplicar y tras U1510/U1500; reaplicar OK; semilla 3 filas |
| Tiempo de verificacion | `mvn verify` (JDK 25) vs tsc+vitest | 317,5 s (302 tests) vs 63,9 s (726 tests): -80% (ver benchmarks) |
| Toba Node | tsc + vitest en ../siu-toba-node | 0 errores; 85/85. Paridad CLI Node vs baseline PHP: 0/65 (sin paridad de comportamiento) |

Limites conocidos: el E2E no es idempotente (G01/G02 dejan estado en alumnos; limpiar `alumno.%` o usar usuarios nuevos antes de repetir); el mapeo backend sigue con filas pendientes en C (56) y FALTANTE en A (2).

## Lote final (SHA 88ccad8f170d, 2026-12-04)
- `make verify-batch RUN_ID=final3-88ccad8`: tsc exit 0; Vitest backend-node exit 0 (106 archivos, 797 tests); Vitest frontend exit 0 (225); diferencial exit 0, 180 pass / 0 diff / 0 gap (report.json sha256 53c9f776b2f3205a...). Veredicto PASS. Resumen: `.artifacts/final3-88ccad8/resumen.json`.
- E2E Playwright (360/768/1440) contra Node: 231/231, 0 skips, 1.4 min. Requiere LOGIN_MAX_IP/USUARIO altos y ARAUCANO_* en el Node bajo prueba y `limpiar-alumnos-e2e.sh` antes.
- Corridas fallidas previas por entorno (no codigo): final-6e4925a (PG "too many clients" al paralelizar Vitest; corregido con --maxWorkers=4 en Makefile); final2-88ccad8 (3 diffs de cursos por estado persistido en DB de Node; se reinicio limpio); E2E sin banderas (15 fallos por 429).
- Duracion del lote completo: 48 s en la corrida fallida (tsc+vitest+diferencial). Sin baseline Java comparable, el -50% de tiempo sigue sin demostrar.

## Checkout limpio (SHA 27717f3cb27d, 2026-12-04)
`scripts/demo/instalar-limpio.sh`: clona HEAD a un directorio nuevo, `npm ci` + tsc + build, DB vacia en PG 17, 22 migraciones Java + 2 Node en orden (74 tablas), siembra sintetica (`scripts/demo/sembrar.mjs`), arranca `dist/main.js`, GET /csrf, login real alumno.a = 200, GET /catalogo/carreras = 200. VEREDICTO=PASS. Alcance: backend Node; no levanta el frontend ni Docker compose.

## Upgrade/restore (SHA faecfa7bd5ee, 2026-12-04)
- `upg601-20261204231919`: SIN_PERDIDA. preflight pre/post exit 0, backup+restore pre/post exit 0; todas las tablas de negocio con hash igual tras upgrade, restore y rollback. Unica diferencia esperada: `flyway_schema_history` 18->20 filas al aplicar V601/V602 y 20->18 tras rollback.
- `scripts/db/upgrade-v1500-test.sh`: SIN_PERDIDA (55 tablas previas, 55->57->55, semilla compat 3, reaplicar OK).
- Nota: una corrida intermedia dio REVISAR solo porque el shim de psql (`pgshim`, dentro del contenedor) no alcanzaba 127.0.0.1:55432; con el shim `--network host` pasa. No es un fallo de migracion.

## axe 360/768/1440
Cubierto por el E2E 231/231 sobre 88ccad8f170d (proyectos movil-360, tablet-768, escritorio-1440; incluye `ui-axe-20261204.spec.ts`, `tablero.spec.ts` axe y `docente-admin.a11y.spec.ts`). Entre 88ccad8 y HEAD no cambia `backend-node/src` ni `frontend/src` (solo docs y scripts). Detalle por pagina: `docs/qa/E2E-AXE-2026-12-04.md`.

## Lote final definitivo (SHA 565dd341cf89, 2026-12-04)
- `make verify-batch RUN_ID=final5-565dd34`: tsc 0; Vitest backend-node 0 (107 archivos, 799 tests); Vitest frontend 0 (20 archivos, 225); diferencial 0 con 180 pass / 0 diff / 0 gap (report.json sha256 53c9f776b2f3205a...). Veredicto PASS. E2E 231/231 sobre 88ccad8 (sin cambios de src entre ambos).
- Demo frontend: `.artifacts/demo-20261204/inicio-1440.png` (leido): "Campus Abierto Demo", aviso de datos sinteticos, 12 pantallas enlazadas, navegacion. Nit: el contenido esta sangrado respecto del encabezado.
- Entorno de Node segun gate (causa de 4 corridas fallidas previas: final-6e4925a, final2, final4, E2E sin banderas):
  - Diferencial: Node por defecto, SIN `ARAUCANO_*` ni `LOGIN_MAX_*` (el oraculo Java los tiene desactivados); DB limpia (`nodo.sh down` + `up`), Java reiniciado y `delete from acc_limite_tasa`.
  - E2E: Node CON `LOGIN_MAX_IP/USUARIO` altos y `ARAUCANO_SINTETICO_HABILITADO=true`, `ARAUCANO_EXPORT_PERMITIR_LAYOUT_PROVISIONAL=true`, y `scripts/e2e/limpiar-alumnos-e2e.sh` antes.
  - Vitest en lote: `--maxWorkers=4` (PG compartido con 100 conexiones).

## B2: pruebas operativas (SHA siguiente a 502f071)
- Instalacion limpia SIN JDK: PATH con shims java/javac/mvn/php que abortan con exit 99 y registran la invocacion; `scripts/demo/instalar-limpio.sh` -> rc=0, 74 tablas, login 200, VEREDICTO=PASS, y el log de invocaciones no existe (ningun JDK/PHP invocado).
- Backup/restore reales (`scripts/db/backup.sh`/`restore.sh`): dump de dif_pers restaurado a base nueva: 75 tablas = origen; acc_usuario 8/8, inscripcion_solicitud 3/3, araucano_fuente_registro 145/145; 20 filas de flyway_schema_history. Guardas: base existente rechazada, nombre ajeno (siu_diff_java) rechazado, dump manipulado -> "checksum NO coincide".
- `GET /api/demo/v1/health/ready`: 200 con DB y migraciones (total 20, ultima 1100); 503 sin pool (test `tests/platform/ready.test.ts`).
- Benchmark smoke (scripts/bench/smoke.mjs, 3 ventanas de 1 s, ruta ready, Node unico): VU10 p50 1.78/p95 3.52 ms RSS 114 MB; VU100 16.6/34.2 ms RSS 117 MB; VU500 98.5/175.8 ms RSS 154 MB; 0 errores. Fixture sintetica, carga local, sin comparacion con baseline.

## B2: lote final sobre SHA f94dc9b (HEAD completo: f94dc9b04858ce1e95a212322d6d88a608fe3832)
tsc 0; vitest backend 828 pass / 0 fail / 7 it.todo (C04 x5, D04 x2 son huecos reales, no pasan como PASS); vitest frontend 225/225; diferencial 180/180 (0 diff, 0 gap); E2E 240/240 (0 skipped, 0 flaky; JSON/JUnit). Artefactos: .artifacts/b2-f94dc9b/ (resumen.json, e2e.json, e2e.xml, vitest-*.json, diff/).
Otras pruebas del mismo SHA: upgrade historico V601->24 migraciones con rollback real (OK), backup/restore (75 tablas, checksum), instalacion limpia sin JDK (shims), health/ready 200, bench 10/100/500 VU.
Limitaciones: CLI Toba 39/60 por replay de capturas (21 BLOCKED_EXTERNAL, PARTIAL); C04 memoria opt-in no implementada; D04 definicion en conflicto; V602 borra demo sintetica por diseno; no se verifico compatibilidad institucional real.

## B2: lote final sobre SHA a03d1b5 (a03d1b5737dc7bdf715a692d91028e7151e05e35) - DONE_INTERNAL
tsc 0; vitest backend 835/835 (0 todo; C04 y D04 ya con tests reales); frontend 225/225; diferencial 180/180 (0 diff, 0 gap); E2E 240/240 (0 skipped, 0 flaky; JSON/JUnit). Artefactos: .artifacts/b2-a03d1b5/. Upgrade historico (25 migraciones, rollback real) y backup/restore verificados en este arbol.
### Inventario BLOCKED_EXTERNAL / limitaciones
- Compatibilidad institucional Toba/Guarani real: sin instalacion, DB ni codigo/licencias autorizados no se afirma drop-in. Peticion exacta: instalacion Toba 3.5.2 con proyecto/instancia y DB sintetica autorizada.
- CLI Toba: 48/60 respaldados por captura PHP (replay, PARTIAL; 44 byte a byte exactos, 4 difieren solo en la linea TIEMPO); 12 BLOCKED_EXTERNAL: c17, c25, c26, c27, c48, c51, c52, c53, c54, c55, c56, c57 (config/instancia/proyecto inexistente, descarga de wiki, phpDocumentor, extension wsf, arbol del checkout).
- D04: el plan y docs/factory/README.md lo definen distinto (abortos/reintentos vs seguridad); ambos aspectos tienen tests; decision de definicion pendiente del responsable.
- V602 borra datos de demo sintetica por diseno. Sin baseline Java comparable el -50% de tiempo/RAM no esta demostrado. Disco SDD con 6 GB libres (<12 GB de make doctor).

## Rendimiento: Node (dist-bm, PID 3453126, :18370) vs oraculo Java (siu-diff-java-2, :18090) (2026-12-05)

Medido con `scripts/bench/carga.mjs` (20 s por nivel, 2 rutas catalogo, sesion sintetica) y `scripts/bench/mem.sh`, 3 rondas, bajo `flock heavy.lock`. Errores: 0 en las 18 corridas.
Composicion de memoria: Node RSS 210.6 / 211.9 / 216.0 MiB (PSS 157.7 / 158.9 / 163.1 MiB por ronda, `smaps_rollup`); Java contenedor 735.4 / 830.1 / 835.7 MiB (`docker stats`, incluye heap JVM y cache; no es PSS).

| VU | Destino | rps (media 3 rondas) | p50 ms (media) | p95 ms (media) | p99 ms (media) |
|---|---|---|---|---|---|
| 10 | Java | 2568.9 | 2.99 | 12.4 | 20.2 |
| 10 | Node | 2907.4 | 3.03 | 6.2 | 11.9 |
| 100 | Java | 3948.4 | 23.6 | 42.8 | 64.7 |
| 100 | Node | 2930.2 | 31.3 | 64.9 | 94.9 |
| 500 | Java | 2684.4 | 176.3 | 303.2 | 434.3 |
| 500 | Node | 2844.5 | 156.5 | 445.1 | 574.1 |

Veredicto honesto: la RAM de Node (~212 MiB RSS) frente a Java (~836 MiB en contenedor) queda ~75 % menor, pero no es comparacion PSS contra PSS; la cifra es indicativa. El tiempo de verificacion (-50 %) NO se mide aqui: este bench mide latencia de endpoints de catalogo, no duracion de `verify-batch`. Por tanto -50 % RAM no queda demostrado como PSS, y -50 % tiempo queda sin medir. Node no es uniformemente mas rapido: a 100 VU Java tiene mas rps y menor p95.

## PARIDAD-100: lote sobre SHA 6328a28 (6328a286f8705b556035394fb9d26e50569f9c84), 2026-12-05
Evidencia: `.artifacts/b2-6328a28/` (resumen.json veredicto PASS, e2e.json, e2e.xml, logs por paso).
| Paso | Resultado |
|---|---|
| tsc estricto | exit 0 |
| vitest backend | 127 archivos, 933/933 |
| vitest frontend | 20 archivos, 225/225 |
| diferencial vs oraculo Java (RUN_ID b2-6328a28) | CORREGIDO: el contador 445 estaba inflado por un bug de expansion de variantes (2^k por ruta, corregido en scripts/diff/lib/casos.ts); total real 193 casos (180 rutas base + 13 variantes), 0 diff, 0 gap, 0 sin_fixture. La cobertura de rutas sigue siendo 180, no se amplio |
| E2E Playwright | 267/267, 0 inesperados, 0 omitidos, 0 flaky (incluye 27 rutas-axe 360/768/1440, 0 serious/critical) |
Alcance: este lote NO prueba todavia paridad 100%. Siguen abiertos: matriz B/C/D fusionada con auditorias (B05 a confirmar), H5/H6/H8, coercion numerica de `transaccion`, CLI Toba con handler real 14/60 (captura PHP 60/60), Toba 3.5.2 drop-in real, -50% tiempo/RAM sin demostrar.

### Nota sobre contadores del diferencial (2026-12-05)
El generador de casos de `scripts/diff/diff-routes.ts` multiplicaba cada variante `VERBO plantilla#nombre` (2^k copias por ruta). Corregido en `scripts/diff/lib/casos.ts` con test `scripts/diff/lib/casos.test.ts` (run de verificacion `b2-par-coer-3`: notificaciones-pagos 8256 -> 21 casos, 0 diff). Los recuentos de corridas anteriores con variantes (`b2-6328a28` 445, `b2-par-inv-2` 269, `b2-par-inv-3` 348, `b2-par-coer-2` 8256) NO son cifras de cobertura y no deben citarse. Vale de ellas el resultado 0 diff, porque cada caso se comparaba de verdad contra el oraculo. Cobertura real: 180 rutas base + variantes. Un lote nuevo sobre el SHA final dara el recuento correcto.

### PARIDAD-100: lote sobre SHA d51c368 (2026-12-05)
Evidencia: `.artifacts/b2-d51c368/` (resumen.json PASS).
- tsc exit 0; vitest backend 129 archivos / 940 tests; vitest frontend 20 / 225.
- Diferencial vs oraculo Java: 202 casos (180 rutas base + 22 variantes), 0 diff, 0 gap, 0 sin_fixture. Cifra corregida tras arreglar la expansion exponencial de variantes.
- E2E Playwright: 267/267, 0 omitidos, 0 flaky (incluye rutas-axe 360/768/1440).
- Migraciones: 30 canonicas, upgrade historico OK.
Pendiente (no PASS): [ACTUALIZADO 2026-12-05: REST Toba real 26/26 y CLI 60/60 con entorno completo, ver secciones posteriores] -50% tiempo sin demostrar, B05 sin definicion del usuario.

Nota: comparativa acotada Java vs Node de 2026-12-05 (RAM -74% a -82%; latencia p50 -19% a -35%; verificacion no comparable): ver docs/perf/COMPARATIVA-JAVA-NODE.md.

### PARIDAD-100: lote FINAL sobre SHA a3f703c (2026-12-05)
Evidencia: `.artifacts/b2-a3f703c/` (run-id `b2-a3f703c`, resumen.json PASS; e2e.json/e2e.xml). Veredicto del lote: PASS y VIGENTE. En el HEAD `1baad9f94387b55a7608ab073c652ffacac5ebaf` queda STALE: no hubo re-corrida y solo cambió este archivo respecto del lote.
- tsc exit 0; vitest backend 130 archivos / 968 tests; vitest frontend 20 / 225.
- Diferencial vs oraculo Java (Node sin ARAUCANO_*/LOGIN_MAX_*): 202 casos (180 rutas base + 22 variantes), 0 diff, 0 gap, 0 sin_fixture.
- E2E Playwright: 267/267, 0 omitidos, 0 flaky (incluye rutas-axe 360/768/1440).
- Repos hermanos: siu-toba-node 2f73002 (CLI 60/60 con entorno completo; 48 handlers puros + 12 de entorno), siu-toba-modern 7216f341e (REST Toba 3.5.2 real 26/26, corrida 20261205T131123).
- Rendimiento: docs/perf/COMPARATIVA-JAVA-NODE.md (RAM -74% a -82% RSS; latencia p50 -19% a -35%, p95 sin ventaja; verificacion no comparable).
No PASS / abiertos: B05 (definicion de "reinicio" pendiente del usuario); -50% de tiempo de verificacion no demostrado; REST Toba solo 26 contratos; 12 comandos CLI requieren entorno (SIU_PAR_APP + PG; c26 invoca phpDocumentor real); linea 'Error Inesperado' del REST portada de la fuente sin captura; validador OpenAPI pedido (docs/swarm/deps-requests.md); C06 costo estimado, no medido del proveedor; .artifacts de siu-toba-modern con 17 archivos root (docs/swarm/infra-requests.md); host con Node 24.16, objetivo 26 sin verificar.
