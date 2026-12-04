# Dossier de entrega (borrador verificado)

Corte: HEAD `01d041e`. Los gates de esta pasada corrieron sobre `01d041e` con el arbol de trabajo **sucio** (otro workflow edito archivos de `backend/src/test/...`, `backend/.../pagos/` y `docs/BENCHMARKS.md` durante la corrida). Los veredictos valen para el codigo que estaba en disco al correr; no son un PASS limpio de SHA.

## 1. Veredictos de gates (corridas reales, esta pasada)

| Gate | Comando | Run | Resultado | Reporte |
|---|---|---|---|---|
| backend | `scripts/dev.sh verify` (paso backend) | `20261204T024833Z-3416342` | PASS, 193 tests, 0 fallos, 0 errores, 0 skipped, BUILD SUCCESS | `.artifacts/runs/20261204T024833Z-3416342/backend.log`, `surefire-reports/` |
| frontend | `RUN_ID=delivery-fe-01d041e scripts/dev.sh verify-frontend` | `delivery-fe-01d041e` | PASS, 13 archivos, 180 tests, 0 fallos | `.artifacts/runs/delivery-fe-01d041e/vitest.json` |
| e2e | `RUN_ID=delivery-e2e-01d041e scripts/dev.sh verify-e2e` | `delivery-e2e-01d041e` | PASS, 98 pasados, 4 skipped, 0 fallos (102 casos = 34 por viewport) | `.artifacts/runs/delivery-e2e-01d041e/e2e-junit.xml` |

Notas de honestidad:
- `scripts/dev.sh verify` (los tres gates en una sola invocacion) abortó al pasar a frontend con `run-id ya existe`: el RUN_ID se reutiliza entre gates. Por eso frontend y e2e se corrieron con `RUN_ID` propio. Es un bug de DX a registrar.
- El gate backend del paso anterior de la sesion aparecio con `dirty=2` y los demas con `dirty=9`: el veredicto no es de arbol limpio.
- Corridas previas registradas en `.artifacts/runs/` (20261204T024343Z, 20261204T024223Z, 20261204T024520Z) son de SHA `4453a5c` con `dirty=true`. Sirven como historial, no como evidencia de `01d041e`.
- Los 4 skipped de e2e no fueron identificados uno por uno en este dossier; queda abierto.

## 2. Matriz de casos (fuente -> caso -> test -> resultado)

Estado: **PASS** solo si hay reporte legible de esta pasada. **PASS-hist** = reporte de corrida anterior a `01d041e`, no repetido. **NOT_RUN** = sin corrida. **PARCIAL** = hay evidencia pero no cubre el caso completo.

| Caso | Fuente | Tests (anotaciones) | Estado | Gap principal |
|---|---|---|---|---|
| G01 Preinscripcion con borrador | SPEC §5 | `PreinscripcionApiIntegracionTest`, `ReglasCamposTest`; E2E `preinscripcion.g01.spec.ts` (wizard hasta recibo) | PARCIAL | El frontend de alumno llama a `/api/demo/v1/alumno/...`, sin controlador en backend; el E2E usa mocks para esas llamadas |
| G02 Inscripcion idempotente | SPEC §5 | `InscripcionIdempotenciaTest`, `InscripcionCancelacionTest`, `InscripcionApiTest` | PASS (backend 193) | Sin OpenAPI validado (`contracts/` vacio) |
| G03 Concurrencia, ultimo cupo | SPEC §5, §7 | `InscripcionConcurrenciaTest` (3) | PARCIAL | k6 `g03-last-seat.js` no ejecutado; sin resultados p50/p95 |
| G04 Acceso, recuperacion, rate limit | SPEC §5 | `AccesoIntegracionTest`, `AccesoLimiteTasaTest`, `ReglasAccesoTest` | PASS (backend 193) | Sin prueba E2E de bloqueo de cuenta; UI de recuperacion usa ruta alumno inexistente |
| G05 UX movil, a11y | SPEC §5 | E2E `alumno.journeys`, `shell`, `docente-admin.a11y`, `docente-notas.flujo` (axe 4.14.1) | PASS E2E (98), con observacion visual abajo | Sin revision manual de teclado/lector de pantalla |
| G06 Notas y actas | SPEC §5 | `ValorNotaTest` (17 casos), `NotasFlujoIT`, `ExportadorCsvTest` | PARCIAL | `NotasFlujoIT` no corre en `mvn verify` (ver §5) |
| G07 Oferta y curricula | SPEC §5 | `CurriculaIntegrationTest`, `OfertaIntegrationTest`, `CertificadoIntegrationTest`, `SeedDemoIntegrationTest` | PASS (backend 193) | Rollbacks U200-U203 fuera de la carpeta Flyway, sin prueba de ejecucion |
| A01 Araucano | SPEC §5, contratos-api §6 | `AraucanoIntegrationTest`, `AraucanoUnitTest` | PASS (backend 193) | Formato no oficial: layouts 0,1,2,3,13 no son publicos |
| W01 Interop, cuarentena | SPEC §5 | `InteropPostgresTest`, `InteropApiTest`, `ReglasCalidadTest` | PASS (backend 193) | Fuentes sinteticas, sin adaptadores reales |
| W02 Tablero, supresion k=5 | SPEC §5 | `TableroIntegracionTest`, `TableroUnitTest` | PASS (backend 193) | Umbral no comparado con institucion real |
| W03 Simulador docente | SPEC §5 | `CalculadoraSimulacionTest`, `SimuladorIntegracionTest` | PASS (backend 193) | No verificado que no emita decisiones laborales |
| E01 Pagos sandbox extranjero | SPEC §5 | `PagosIntegracionTest` (13), `PagosSandboxLecturasIntegracionTest` (6), `FirmaWebhookSandboxTest` (4), `PagosSinInstitucionIntegracionTest` (sin commit, arbol sucio) | PASS (backend 193) | Sandbox, sin pasarela real |
| AI01 Pipeline IA de tickets | SPEC §5 | `TicketPipelineIT` (8 `@Test`) | NOT_RUN | `*IT` no se ejecuta en `mvn verify`; sin reporte |

## 3. Pantallas reales (E2E de esta pasada)

Capturas en `.artifacts/screens/e2e/` (60 PNG, generadas por `capturar()` en `e2e/support.ts`). Revisadas a mano (no todas):

- `escritorio-1440--inicio.png`: pagina de inicio con lista de 11 pantallas y pie "Datos sinteticos. No es un sistema oficial". Legible; estilo sobrio, sin imagen ni marca SIU.
- `escritorio-1440--g01-recibo.png`: recibo de preinscripcion `PRE-2026-97X86WVN`, carrera "Licenciatura Demo en Datos Educativos", estado "Recibida". Datos sinteticos, sin defectos visibles.
- `escritorio-1440--admin-tablero.png`: tablero con aviso de supresion k=5 y filtros INST-DEMO, 2027-1. Sin datos cargados en la captura.
- `movil-360--alumno-inscripcion.png`: **defecto visible**. Muestra el banner "Tu sesion vencio. Volve a ingresar para seguir." en una pantalla de alumno sin sesion, y los bloques quedan en "Cargando carreras..." y "Cargando tus inscripciones...". Un visitante anonimo ve un error de sesion. Queda como hallazgo abierto, no corregido aqui (no se edita codigo fuente).

## 4. Inventario de paridad

- Compatibilidad drop-in Toba/Guarani: NO IMPLEMENTADA (`docs/COMPATIBILITY.md`). No hay fork de Toba ni harness diferencial en el repo.
- Paquete `adaptadores` (REST `/rest/v1|v2`): no existe en `backend/src/main/java/ar/linsaftw/demo/`.
- Gate `compat`: FAIL esperado (`failIfNoSpecifiedTests=true`, no hay tests `*Compat*`/`*Toba*`).
- Toba: cobertura de simbolos 0,056% (dato del brief; no re-medido aqui).

## 5. Gaps abiertos

1. `*IT.java` no se ejecuta en `mvn verify` (`backend/pom.xml` sin failsafe; surefire solo `*Test`). `NotasFlujoIT` (9) y `TicketPipelineIT` (8) quedan NOT_RUN.
2. Frontend de alumno llama a `/api/demo/v1/alumno/...`; el backend no tiene ese controlador. Los E2E de alumno usan `page.route` (mocks).
3. Defecto visual: banner de sesion vencida en pantalla anonima de inscripcion (movil-360).
4. 4 tests skipped en E2E sin identificar.
5. Pipeline IA de tickets: sin reporte; `TicketPipelineIT` no corre.
6. Gate DX: `scripts/dev.sh verify` reutiliza el RUN_ID entre gates y aborta.
7. Benchmarks: k6 G03 sin resultados; `scripts/benchmark.sh` no respeta `flock`.
8. Contratos API: `contracts/` sin OpenAPI validado.
9. Migraciones rollback U200-U203 fuera de la carpeta Flyway, sin prueba.
10. Formatos Araucano y fuentes de interop son sinteticos; no hay validacion contra archivos oficiales.

## 6. SBOM, escaneos y licencias

Herramientas usadas (ya presentes en `docs/sbom/`):
- CycloneDX 1.6: `backend-bom.cdx.json` (cyclonedx-maven-plugin 2.9.1, 102 componentes, generado 2026-12-04T01:00Z); `frontend-bom.cdx.json` (cyclonedx-npm 4.2.1, npm 11.13.0, 117 componentes, 2026-12-04T00:59Z).
- Trivy: `trivy-sbom-backend.json`, `trivy-sbom-frontend.json`, `trivy-config.json` (escaneo 2026-12-04T01:07Z): 0 vulnerabilidades en ambos SBOM; config con Dockerfiles `backend/Dockerfile` y `deploy/frontend.Dockerfile`.
- npm audit: `frontend-npm-audit.json`: 0 vulnerabilidades (info/low/moderate/high/critical = 0).
- Gitleaks: `gitleaks-history.json` (1 hallazgo `generic-api-key` en `backend/src/test/java/ar/linsaftw/demo/acceso/AccesoIntegracionTest.java`, commit `f65e764`) y `gitleaks-worktree.json` (48 hallazgos: 37 generic-api-key, 4 jwt, 4 private-key, 2 curl-auth-user, 1 square-access-token; incluye `.artifacts/gate8.log`, `backend/target/surefire-reports/*.xml` y copias bajo `.claude/worktrees/`). **Estos hallazgos no estan clasificados.** Son probablemente valores de prueba, pero no se verifico. El escaneo es anterior a `01d041e` y debe repetirse; no declarar "sin secretos".

Licencias (conteo por SBOM):
- Backend (Maven): Apache-2.0 82, BSD-3-Clause 9, EPL-2.0 6, BSD-2-Clause 2, GPL-2.0-with-classpath-exception 2, LGPL-2.1-only 2, CC0-1.0 2, MIT 3. Revisar las dos entradas LGPL/GPL-CPE y EPL-2.0 antes de distribuir.
- Frontend (npm): MIT 75, Apache-2.0 26, MPL-2.0 14, BSD-3-Clause 1, ISC 1.
- Fuentes de referencia de clase B sin licencia en `docs/sources.yml`: uso solo de lectura.

## 7. README: comandos

- `make doctor`: verifica entorno (disco, JDK 25, docker).
- `make verify`: backend + frontend + e2e (ver defecto de RUN_ID en §5.6; usar gates separados con `RUN_ID` propio).
- `make demo`: levanta el stack demo (`make demo-down` para bajarlo, sin volumenes).
- Requisitos: JDK 25, Docker con Compose, Node para frontend, Playwright para E2E, al menos 12 GB libres (`MIN_GB`).

## Reproducibilidad desde checkout limpio

Prueba (2026-12-04): `git clone --local` del repo a `/run/media/linsaftw/SDD/work/siu-clean-check4` (directorio vacio, sin `.env`, `.artifacts`, `node_modules`). `.env` propio con `COMPOSE_PROJECT_NAME=siu-check4`, `DEMO_WEB_PORT=8491`, `DEMO_APP_PORT=9491`, `DEMO_DB_PORT=56491`, `DEMO_DB_VOLUME=siu-check4-db`.

SHA medido: `2e59ae3c6637` (commit local de la ola L; el clon tiene `dirty=0`). Los gates se midieron sobre ese SHA. Este commit de documentacion no cambia el codigo probado.

| Paso | Comando | Exit | Tiempo | Veredicto real |
|---|---|---|---|---|
| Entorno | `make doctor` | 0 | 0 s | ok git, jq, flock, rg, docker, node, npm, jdk25, daemon, heavy.lock libre, sha 2e59ae3c6637 dirty=0. Aviso: `frontend/node_modules` falta hasta bootstrap |
| Bootstrap | `make bootstrap` | 0 | 4 s | `.env` ya existia (propio); `npm ci` del frontend ok |
| Verify | `make verify` | 0 | 248 s | `verify: PASS`. Backend PASS 239 tests, 0 fallos. Frontend PASS 193 tests, 0 fallos (15 archivos). E2E PASS 147 tests, 0 fallos (141 passed en Playwright, 6 skipped en preinscripcion.g01 e inscripcion.g02) |
| Compat | `scripts/dev.sh compat` | 1 | 3 s | `compat: FAIL` (tests=0). Esperado: no existen tests `*Compat*`/`*Toba*` |
| Demo | `make demo` | 0 | 28 s | proyecto siu-check4, web :8491, api :9491, db :56491 no publicado, seed aplicado (applied=1) |
| Salud | `GET :9491/actuator/health` | 200 | | `UP` |
| Web | `GET :8491/` | 200 | | |
| Login admin.a | `POST /api/demo/v1/acceso/sesiones` (CSRF previo) | 200 | | `ADMIN`, institucionId 1; `GET /acceso/sesion` 200 |
| Login analista.a | idem | 200 | | `ANALISTA`, institucionId 1; `GET /acceso/sesion` 200 |
| Login alumno.a | idem | 200 | | `ALUMNO`, institucionId 1; `GET /acceso/sesion` 200 |
| Inscripcion alumno.a | `POST /api/demo/v1/inscripcion/solicitudes` con `ofertaId=OFE-2027-BD1` y `Idempotency-Key` | 201 | | `CONFIRMADA`, solicitudId `abf00cc9-7397-4129-a972-62453ea435c6` |
| Replay | mismo cuerpo y misma clave | 201 | | misma solicitudId; cabecera `Idempotent-Replayed: true` |
| Demo down | `make demo-down` | 0 | 0 s | contenedores y red removidos; volumen `siu-check4-db` conservado (sin `-v`) |

Verify previo en el checkout de trabajo (SHA 483593d6537f + cambios sin commit): PASS en los tres gates (239, 193, 147), `make verify: PASS`. Ese run se hizo antes de commitear los cambios de la ola L.

Defectos de la pasada anterior: el clon de prueba anterior (`siu-check3`) fallaba en E2E con `HTTP 429` por el limitador de login, y `make verify` dejaba el mismo `RUN_ID` a los tres gates. En esta pasada ninguno se reprodujo: E2E pasa en el clon limpio y los gates usan run-id propio (`RUN_BASE` en `scripts/dev.sh`, commit 2e59ae3). No se debilito el limitador.

Defecto menor pendiente: `make demo` imprime `web http://localhost:8088 | api http://localhost:8080` con los puertos por defecto cuando `.env` cambia `DEMO_*_PORT`, porque el `echo` del Makefile lee el entorno del shell y no `.env`. Ademas, `make verify` sobrescribe `COMPOSE_PROJECT_NAME` y los puertos con valores propios del run (`export_run_env` en `scripts/dev.sh`): el stack de gates no es el de `.env`.

Aislamiento: el compose usa `name: siu-demo` y volumen `siu-demo-db` por defecto. Para un clon en paralelo, poner en su `.env` `COMPOSE_PROJECT_NAME`, `DEMO_APP_PORT`, `DEMO_WEB_PORT` y `DEMO_DB_VOLUME` propios.

Gate de compatibilidad: `make compat` sigue FAIL (exit 1, tests=0) en el checkout de trabajo y en el clon. No es parte de `make verify`.

Verificacion GitHub: `gh` logueado como `linsaftw` (cuenta de usuario, `type: User`). `LinsaFTW` no es organizacion (404). No existen repos `siu-*` en la cuenta. Creacion de repos privados PENDIENTE de autorizacion del titular.

### Pasada check6 (SHA 234c312, clon limpio)

Clon: `git clone --local` a `/run/media/linsaftw/SDD/work/siu-clean-check6` (directorio nuevo; sin `.env` versionado, solo `.env.example`). `.env` propio: `COMPOSE_PROJECT_NAME=siu-check6`, `DEMO_WEB_PORT=8691`, `DEMO_APP_PORT=9691`, `DEMO_DB_PORT=56691`, `DEMO_DB_VOLUME=siu-check6-db`. SHA `234c31240566`, `dirty=0` en el clon antes de empezar.

| Paso | Comando | Exit | Resultado real |
|---|---|---|---|
| Entorno | `make doctor` | 0 | ok git, jq, flock, rg, docker, node, npm, jdk25, daemon, disco 58G, heavy.lock libre; aviso `frontend/node_modules` hasta bootstrap |
| Bootstrap | `make bootstrap` | 0 | `npm ci` del frontend ok (`bootstrap frontend exit=0`) |
| Demo | `make demo` | 0 | proyecto siu-check6; seed `applied=1 already_present=0`; web :8691, api :9691, db 127.0.0.1:56691 no publicado. El echo de puertos ya muestra los valores de `.env` (el defecto anotado arriba no se reprodujo) |
| Login admin.a | `POST /api/demo/v1/acceso/sesiones` (CSRF previo) | 200 | `ADMIN`, institucionId 1; `GET /acceso/sesion` 200 |
| Login analista.a | idem | 200 | `ANALISTA`, institucionId 1; `GET /acceso/sesion` 200 |
| Login alumno.a | idem | 200 | `ALUMNO`, institucionId 1; `GET /acceso/sesion` 200 |
| Agregados | `GET /api/demo/v1/tablero/agregados?periodo=2027-1` (analista.a) | 200 | 3 grupos, 1 suprimido (k-anonimato). Sin `periodo` responde 400 (obligatorio) |
| Inscripcion | `POST /api/demo/v1/inscripcion/solicitudes` `{"ofertaId":"OFE-2027-BD1"}` con `Idempotency-Key` (alumno.a) | 201 | `CONFIRMADA`; solicitudId `183ff620-ef13-4ea7-aeeb-67de7a914696` |
| Replay | mismo cuerpo y misma clave | 201 | misma solicitudId; cabecera `Idempotent-Replayed: true` |
| Guarani sin cookie | `GET /guarani/rest/v1/status` / `info` / `alumnos` | 200 / 200 / 501 | |
| Guarani con analista.a | idem | 200 / 200 / 501 | |
| Demo down | `make demo-down` | 0 | contenedores y red removidos; volumen `siu-check6-db` conservado (sin `-v`) |

Limpieza: se borro el clon `siu-clean-check6` y los jars de cookies temporales. El volumen `siu-check6-db` queda creado en Docker (no se borra con la regla de `make demo-down`). `make verify` NO se corrio en esta pasada (NOT_RUN); los numeros 253/193/147 quedan sin re-medir aqui.

## 8. Guion de presentacion (5 minutos)

1. Problema: sistema de gestion universitaria de demo, datos sinteticos, marca "Campus Abierto Demo".
2. Preinscripcion G01: wizard hasta recibo `PRE-...` (captura `escritorio-1440--g01-recibo.png`). Aclarar que el alumno usa mocks en E2E.
3. Inscripcion G02/G03: idempotencia y cupos con bloqueo de fila (tests `InscripcionIdempotenciaTest`, `InscripcionConcurrenciaTest`). No mostrar p95: no medido.
4. Tablero W02: supresion k=5 visible en pantalla (`escritorio-1440--admin-tablero.png`).
5. Evidencia: 193 backend, 180 frontend, 98 E2E pasados con 4 skipped, mas gaps de §5 con honestidad. Compatibilidad Toba: no implementada.

## Pasada check7 (2026-12-04, sha 6cd00c0)

- `make verify` PASS con arbol limpio: backend 300, frontend 205, e2e 150 (run base 20261204T154604Z-2468378). `scripts/dev.sh compat` PASS 20 tests (run 20261204T155033Z-2510064-compat).
- `make demo` desde volumen limpio (`DEMO_DB_VOLUME=siu-demo-limpio-db`): web 200, `/guarani/rest/v2/status` 200, `/guarani/rest/v2/personas` 401 sin credenciales y 200 con HTTP Basic sintetico, `alumnos-pasivos` 200, actuator health UP.
- Hallazgo: con un volumen `siu-demo-db` de una corrida anterior (migraciones posteriores ya aplicadas) la app NO arranca: Flyway rechaza 204, 402, 601 y 602 como "resolved migration not applied" (fuera de orden). En un checkout limpio no ocurre. Actualizar una demo existente requiere volumen nuevo (o `-outOfOrder`, no habilitado). No se borro el volumen viejo.
- Guarani: 83 de 83 operaciones con datos sinteticos y forma conforme al spec publico. No es compatibilidad real: no hay baseline Guarani.
