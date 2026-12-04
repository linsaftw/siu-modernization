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

Prueba: `git clone --local` del repo a un directorio nuevo (sin `.env`, sin `.artifacts`, sin `node_modules`), `.env` propio con `COMPOSE_PROJECT_NAME=siu-check3`, `DEMO_WEB_PORT=8391`, `DEMO_APP_PORT=9391`, `DEMO_DB_PORT=56391`, `DEMO_DB_VOLUME=siu-check3-db`. Luego `make doctor`, `make bootstrap`, `make verify`, `make demo`, login real y `make demo-down` (sin `-v`). Fecha 2026-12-04.

SHA medido: `483593d6537f`, clon `dirty=0`. El clon solo contiene HEAD: no incluye los cambios sin commit del arbol de trabajo (accesibilidad, teclado, `docs/ACCESIBILIDAD.md`). No se hizo commit en esta pasada.

| Paso | Comando | Exit | Tiempo | Veredicto real |
|---|---|---|---|---|
| Entorno | `make doctor` | 0 | menos de 1 s | ok git, jq, flock, rg, docker, node, npm, jdk25, daemon; disco 59G >= 12G |
| Bootstrap | `make bootstrap` | 0 | 2 s | `.env` desde `.env.example`; `npm ci` del frontend |
| Verify | `make verify` | 2 | 245 s | FAIL en agregado. Backend PASS 223 tests, 0 fallos (165 s). Frontend PASS 188 tests (8 s). E2E FAIL: 129 tests, 2 fallos (67 s) |
| Verify E2E (repeticion) | `make verify-e2e` | 2 | 71 s | Mismo resultado: 121 pasan, 2 fallan |
| Demo | `make demo` | 0 | 29 s | stack arriba, seed aplicado |
| Salud | `GET :9391/actuator/health` | 200 | | `UP` |
| Web | `GET :8391/` | 200 | | |
| Login admin.a | `POST /api/demo/v1/acceso/sesiones` (CSRF previo) | 200 | | `ADMIN`, institucionId 1 |
| Login analista.a | idem | 200 | | `ANALISTA`; `GET /acceso/sesion` 200 |
| Login alumno.a | idem | 200 | | `ALUMNO`; `GET /acceso/sesion` 200 |
| Inscripcion alumno.a | `POST /api/demo/v1/inscripcion/solicitudes` en `OFE-2027-BD1` con `Idempotency-Key` | 201 | | `CONFIRMADA`, solicitudId devuelto |
| Replay | mismo cuerpo y misma clave | 201 | | respuesta del mismo registro (cabecera `Idempotent-Replayed` no inspeccionada) |
| Demo down | `make demo-down` | 0 | | contenedores removidos; volumen `siu-check3-db` conservado |

Defecto del verify en clon limpio: el E2E falla con `login admin.a HTTP 429` y `login analista.a HTTP 429` en `e2e/tablero.spec.ts` (tests 128 y 129, escritorio-1440). Reproducido en dos corridas (verify y verify-e2e). Causa: el limitador de login del backend (`acceso/LimitadorTasa`, 20 logins por usuario cada 15 min, en PostgreSQL) se agota porque el suite de E2E hace logins por worker y por proyecto. No se debilito el limitador. Accion pendiente: reducir logins del suite (reusar sesion por usuario en `e2e/support.ts` o `loginCookies`), con dueño del paquete e2e.

Gate de compatibilidad: `make compat` sigue FAIL (exit 1, tests=0) en el arbol de trabajo: no existen tests `*Compat*`/`*Toba*` (ver `docs/STATUS.md`). No es parte de `make verify`.

Verificacion GitHub: `gh` logueado como `linsaftw` (cuenta de usuario, `type: User`). `LinsaFTW` no es organizacion (404). No existen repos `siu-*` en la cuenta. Creacion de repos privados PENDIENTE de autorizacion del titular.


Defecto hallado: en HEAD `new_run_id` usa `RUN_ID` del entorno para cada gate; `make verify` deja el mismo id a los tres gates y el segundo falla con `run-id ... ya existe`. Corregido en el arbol de trabajo (`RUN_BASE` en `scripts/dev.sh`), todavia sin commit. El clon 1 queda FAIL en el agregado hasta committear ese archivo.

Defecto menor: `make demo` imprime `web http://localhost:8088 | api http://localhost:8080` con los puertos por defecto aunque `.env` cambie `DEMO_*_PORT`, porque el `echo` del Makefile lee el entorno del shell y no `.env`.

Aislamiento: el compose tiene `name: siu-demo` y volumen `siu-demo-db` fijos. Si otro stack demo corre en el mismo host, `make demo` en otro checkout lo reemplaza. Para un clon en paralelo, poner en su `.env` `COMPOSE_PROJECT_NAME`, `DEMO_APP_PORT`, `DEMO_WEB_PORT` y `DEMO_DB_VOLUME` propios.

Pendiente: `GET /api/demo/v1/tablero/agregados` sin parametros responde 400 (esperado por diseno, no se verifico la respuesta con parametros). Un commit local no se hizo: el arbol de trabajo tiene cambios ajenos y la pauta pide commit solo a pedido.

## 8. Guion de presentacion (5 minutos)

1. Problema: sistema de gestion universitaria de demo, datos sinteticos, marca "Campus Abierto Demo".
2. Preinscripcion G01: wizard hasta recibo `PRE-...` (captura `escritorio-1440--g01-recibo.png`). Aclarar que el alumno usa mocks en E2E.
3. Inscripcion G02/G03: idempotencia y cupos con bloqueo de fila (tests `InscripcionIdempotenciaTest`, `InscripcionConcurrenciaTest`). No mostrar p95: no medido.
4. Tablero W02: supresion k=5 visible en pantalla (`escritorio-1440--admin-tablero.png`).
5. Evidencia: 193 backend, 180 frontend, 98 E2E pasados con 4 skipped, mas gaps de §5 con honestidad. Compatibilidad Toba: no implementada.
