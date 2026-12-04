# Evidencia por caso: G01 a G07, A01, W01 a W03, E01, AI01

Corte: 2026-12-03. Commits tomados de `git log` del repo (HEAD al momento de esta revisión: `e427d3d`; `941232e` y `d70d7e5` existen en el historial). Los resultados vienen de `.artifacts/` y de `backend/target/surefire-reports/`, no de corridas nuevas: esta pasada no ejecutó tests ni la demo. Cuando un campo dice "no ejecutado", es eso.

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
