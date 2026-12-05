# Matriz de compatibilidad y estado

Corte: 2026-12-03. Referencia de código: `HEAD` = `941232e`, más cambios sin commitear presentes en el árbol de trabajo al escribir esto (no revisados aquí). Esta pasada **no ejecutó tests, build ni demo**: sólo leyó código, specs, logs y reportes existentes.

## Estado del gate de compatibilidad (corte 2026-12-04, HEAD `93d5b96`)

- Gate `compat` (`scripts/dev.sh compat`, filtro `*Compat*, *Toba*`): **FAIL**. Último run registrado: `20261204T041121Z-4064764-compat`, sha `e7ec001`, exit 1, "No tests matching pattern *Compat*, *Toba*". No se volvió a correr en `93d5b96`. El gate exige 0 tests = FAIL.
- Hoy no existe ningún test de compatibilidad Toba en `backend/src/test`. La compatibilidad con Toba está documentada en `docs/compatibility/matrix.yml` y depende del repo hermano `../siu-toba-modern`, no de este repo.
- Estados PASS en esta matriz: ninguno. `matrix.yml` no tiene filas PASS. Las filas PARTIAL y DETERMINISMO_OK tienen su evidencia en el repo hermano.
- Operaciones del repo `siu-modernization` con evidencia de test PASS en el run `20261204T044617Z-148172-backend` y e2e: ver `docs/EVIDENCE.md`, matriz por caso. Eso no es compatibilidad Toba: son las rutas propias `/api/demo/v1/...`.
- Guaraní API REST v1/v2 (`/rest/v1`, `/rest/v2`): NO IMPLEMENTADO / NO VERIFICADO en este repo.
- Fork PHP de Toba: no existe en este repo. La licencia de SIU-Toba y su leyenda de obligación están en `docs/LICENSES.md`.

## Leyenda

| Estado | Significado |
|---|---|
| IMPLEMENTADO | Hay código en el repo que sirve la operación. |
| VERIFICADO | Hay pruebas en el repo que la ejercitan y el último resultado registrado en `.artifacts/` es verde. Indica la fuente. Es un resultado histórico, no una corrida de hoy. |
| PENDIENTE | Definido en SPEC o CONTRACTS, sin implementación completa. |
| NO IMPLEMENTADO / NO VERIFICADO | Sin código ni prueba que lo respalde. |

Último resultado verde de backend: `.artifacts/gate8.log`, `Tests run: 179, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`, 2026-12-03 21:29 (-03). Ese log es posterior a `d70d7e5` y anterior a `941232e`.

Último resultado de E2E: **fallido**. Ver la sección 6 y `docs/EVIDENCE.md`.

## Matriz B2 por producto y versión

Estados según evidencia disponible en este repositorio; una prueba del adaptador sintético no demuestra interoperabilidad con una instalación oficial. `BLOCKED_EXTERNAL` identifica el insumo autorizado exacto que falta.

| Producto / versión | Operación | Esquema / contrato | Auth | Personalización | Evidencia | Estado |
|---|---|---|---|---|---|---|
| SIU-Toba 3.4.3 | ABI, CLI, rutas, hooks, persistencia | No hay contrato/fixture de esta versión incorporado | No verificada | No verificada | `docs/compatibility/matrix.yml`; `docs/inventory/toba-baseline.md`; no existe prueba Toba en `backend/src/test` | BLOCKED_EXTERNAL — solicitar acceso autorizado al código/licencia de Toba 3.4.3, contratos ABI/CLI y una copia anonimizada con configuración/extensiones para pruebas diferenciales. |
| SIU-Toba 3.5.2 | ABI, CLI, rutas, hooks, persistencia | No hay contrato/fixture de esta versión incorporado | No verificada | No verificada | `docs/compatibility/matrix.yml`; `docs/inventory/toba-baseline.md`; no existe prueba Toba en `backend/src/test` | BLOCKED_EXTERNAL — solicitar acceso autorizado al código/licencia de Toba 3.5.2, contratos ABI/CLI y una copia anonimizada con configuración/extensiones para pruebas diferenciales. |
| Guaraní REST v1 (39 operaciones) | Adaptador de compatibilidad; todas las rutas del spec tienen implementación sintética | Forma basada en `docs/inventory/specs/guarani_v1.json`; modelos no validados campo por campo | No verificada; auth no declarada por el spec no prueba auth de instalación | No probada | `docs/COMPATIBILITY.md` §2; `docs/inventory/contratos-api.md`; run compat `20261204T154444Z-2457696-compat` (20 tests PASS) | PARTIAL |
| Guaraní REST v2 (44 operaciones) | Adaptador de compatibilidad; incluye las 39 de v1 y 5 operaciones sólo v2 | Forma basada en `docs/inventory/specs/guarani_v2.json`; modelos no validados campo por campo | No verificada | No probada | `docs/COMPATIBILITY.md` §2; `docs/inventory/contratos-api.md`; run compat `20261204T154444Z-2457696-compat` (20 tests PASS) | PARTIAL |
| Araucano, layout exportado | Exportación sintética de archivos 0, 1, 2, 3 y 13 | Layout local/provisional; no equivale al layout oficial | No aplica/verificada | No probada | `docs/COMPATIBILITY.md` §3 | PARTIAL |
| Araucano oficial | Importación/exportación homologada | Especificación oficial y fixtures autorizados ausentes | No verificada | No verificada | `docs/COMPATIBILITY.md` §3 | BLOCKED_EXTERNAL — solicitar especificación/versionado oficial, ejemplos sintéticos autorizados y acceso a entorno de homologación/API/DB que corresponda. |
| Wichi | Agregados | No hay contrato del producto | No verificada | No verificada | `docs/COMPATIBILITY.md` §5: tablero W02 propio, sin comparación de capacidades | BLOCKED_EXTERNAL — solicitar contrato de integración/versionado, esquema de agregados y API o copia anonimizada de DB con autorización para validación. |
| Mapuche | Cargos | Sólo fuente sintética `FuenteOrigen.MAPUCHE` (`CARGO`) | No verificada | No verificada | `docs/COMPATIBILITY.md` §5 | BLOCKED_EXTERNAL — solicitar contrato/versionado de cargos, API o esquema DB y copia anonimizada autorizada para pruebas. |
| Pilagá | Movimientos financieros | Sólo fuente sintética `FuenteOrigen.PILAGA` (`MOVIMIENTO_FINANCIERO`) | No verificada | No verificada | `docs/COMPATIBILITY.md` §5 | BLOCKED_EXTERNAL — solicitar contrato/versionado, esquema/API de movimientos y fixtures o copia anonimizada autorizada; sin transacciones financieras reales. |
| Firma electrónica / HSM | Firma y validación de documentos | Sin contrato, perfil criptográfico ni interfaz HSM verificados | Credenciales/certificados no disponibles | No probada | `docs/UNIVERSIDADES_2027_B2_PLAN.md` §3.4 y §6; no se aporta evidencia de integración en `docs/COMPATIBILITY.md` | BLOCKED_EXTERNAL — solicitar contrato/API del proveedor, perfil de firma, certificados de prueba, licencia y HSM/sandbox autorizado. |
| SSO institucional (SAML/OIDC) | Inicio/cierre de sesión federado | Sin metadata ni contrato institucional | No implementado; sólo autenticación local de demo | No probada | `docs/COMPATIBILITY.md` §5: SSO OIDC/SAML no implementado | BLOCKED_EXTERNAL — solicitar metadata/contrato del IdP, protocolo y claims/scopes acordados, credenciales de prueba y entorno autorizado. |

La API Guaraní sintética no es un cliente hacia una instalación real. Ninguna fila `BLOCKED_EXTERNAL` debe interpretarse como compatibilidad probada ni habilita conexión a producción.

## 1. Compatibilidad con Guaraní y el framework Toba (fork)

Fuente de requisito: `docs/SPEC.md` §4.1 (compat-first).

| Elemento | Estado | Evidencia |
|---|---|---|
| Fork del framework SIU-Toba (PHP) | NO IMPLEMENTADO | No hay archivos `*.php` en el repo fuera de `upstream/`. |
| `upstream/` (clones de referencia: framework, rest, jwt-session, jwt-util, docker-php, js-app-launcher, template-proyecto-toba) | Referencia local, no versionada | `.gitignore` excluye `upstream/`. `git ls-files upstream` no devuelve nada. Se lee, no se modifica. |
| Harness diferencial baseline vs fork | NO IMPLEMENTADO | No hay scripts ni fixtures golden de Toba. |
| CLI Toba: replay de capturas | PARTIAL (sin afirmación de compatibilidad) | `docs/qa/TOBA-CLI-AUDIT-B2.md`: commit `b42a8b3` de `../siu-toba-node`, `packages/cli`; 39/60 comparaciones byte a byte de stdout+exit frente a PHP 3.5.2 con `TOBA_DIR=/app`. `src/replay.ts` reproduce argv de capturas; no reimplementa semántica. Los 21 restantes son BLOCKED_EXTERNAL. |
| Preservación de firmas, APIs públicas, plugins, rutas y hooks | NO IMPLEMENTADO / NO VERIFICADO | El replay del CLI no prueba estas superficies. |
| Licencia del framework (`licencia.txt`) | Inventariada | `docs/inventory/licencias-repos.md`. No aplicada a artefactos del repo porque no hay fork. |
| Baseline PHP 8.1 / 8.3 | NO VERIFICADO | `docs/inventory/toba-baseline.md` describe el baseline. No se levantó ninguna imagen. |

## 2. API REST Guaraní v1 y v2 (namespace legacy)

Fuentes: `docs/inventory/contratos-api.md` §1 y §2, y los specs `docs/inventory/specs/guarani_v1.json` (sha256 `49bf3ac2…0cc51`) y `guarani_v2.json` (sha256 `dd0aa483…d12793`).

Conteos verificados con `jq` sobre los specs en esta pasada: v1 tiene 35 paths y 39 operaciones (basePath `/guarani/rest/v1`). v2 tiene 40 paths y 44 operaciones (basePath `/guarani/rest/v2`). Las 39 de v1 están incluidas en v2. v2 agrega 5 operaciones, marcadas abajo como "solo v2".

Estado global:

- Adaptador compat `/guarani/rest/v1|v2` (paquete `adaptadores`, ADR 0014): **parcial**. Implementadas las 83 de 83 operaciones entre ambos specs, con forma sintetica y datos deterministas (run compat `20261204T154444Z-2457696-compat`, 20 tests PASS). Aun NO es compatibilidad real: no hay baseline Guarani contra el cual comparar, y la regla de cumplimiento de certificados es inventada. Matriz completa: `docs/compatibility/guarani-rest-paths.md`.
- Estos dos endpoints son publicos porque el spec no declara security. No es auth real de Guarani, que sigue **NO VERIFICADA**.
- Cliente o adaptador hacia Guaraní real: **no existe**. El único adaptador de origen es sintético (`interop/adaptadores/FuenteSinteticaAdapter`).
- Autenticación de la instalación (digest o basic, cabecera `Authorization`): **NO VERIFICADO** (contratos-api §3 y §8.5).
- Esquema de errores y significado de 403 y 422 en v2: **NO VERIFICADO** (contratos-api §5).
- Paginación `page` y `limit`: **NO IMPLEMENTADO** (contratos-api §4).
- Modelos de respuesta por endpoint: **PENDIENTE**. Los `definitions` no se extrajeron campo por campo.
- Operaciones de escritura (POST, PUT, DELETE): idempotencia y efectos secundarios **NO VERIFICADOS** (contratos-api §2).

Tabla por operación (generada desde los specs; v1 y v2 comparten el mismo endpoint cuando aparece "v1, v2"):

| # | Versión | Método | Ruta | Estado | Nota |
|---|---|---|---|---|---|
| 1 | v1, v2 | DELETE | `/cursos/{id_curso}` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados |
| 2 | v1, v2 | DELETE | `/cursos/{id_curso}/comisiones/{id_comision}` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados |
| 3 | v1, v2 | GET | `/alumnos` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 4 | v1, v2 | GET | `/alumnos/{alumno}/certificados/{certificado}` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 5 | solo v2 | GET | `/alumnos-cambios-calidades` | IMPLEMENTADO SINTETICO / NO VERIFICADO | lectura; agregada en v2; forma del spec, datos sinteticos |
| 6 | solo v2 | GET | `/alumnos-no-regulares` | IMPLEMENTADO SINTETICO / NO VERIFICADO | lectura; agregada en v2; forma del spec, datos sinteticos |
| 7 | solo v2 | GET | `/alumnos-pasivos` | IMPLEMENTADO SINTETICO / NO VERIFICADO | lectura; agregada en v2; forma del spec, datos sinteticos |
| 8 | v1, v2 | GET | `/comisiones` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 9 | v1, v2 | GET | `/comisiones/{id_comision}` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 10 | v1, v2 | GET | `/comisiones/{id_comision}/docentes` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 11 | v1, v2 | GET | `/convocatorias` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 12 | v1, v2 | GET | `/convocatorias/{id_convocatoria}/aspirantes` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 13 | v1, v2 | GET | `/convocatorias/{id_convocatoria}/definicion` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 14 | v1, v2 | GET | `/cursos` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 15 | v1, v2 | GET | `/cursos/{id_curso}` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 16 | v1, v2 | GET | `/cursos/{id_curso}/alumnos` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 17 | v1, v2 | GET | `/docentes` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 18 | v1, v2 | GET | `/docentes/{id_docente}` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 19 | v1, v2 | GET | `/docentes/{id_docente}/comisiones` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 20 | v1, v2 | GET | `/docentes/{id_docente}/mesas` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 21 | v1, v2 | GET | `/info` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 22 | v1, v2 | GET | `/inscripciones` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 23 | v1, v2 | GET | `/inscripciones/{id_inscripcion}` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 24 | v1, v2 | GET | `/inscripciones-mesas` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 25 | solo v2 | GET | `/licencias-estudiantiles` | NO IMPLEMENTADO / NO VERIFICADO | lectura; agregada en v2 |
| 26 | v1, v2 | GET | `/oferta-cursos` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 27 | v1, v2 | GET | `/personas` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 28 | v1, v2 | GET | `/personas/{persona}/agenda` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 29 | v1, v2 | GET | `/personas/{persona}/datosanalitico` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 30 | v1, v2 | GET | `/personas/{persona}/datospersonales` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 31 | v1, v2 | GET | `/planes-versiones` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 32 | v1, v2 | GET | `/planes-versiones/{id_plan_version}/actividades` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 33 | v1, v2 | GET | `/preinscriptos` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 34 | v1, v2 | GET | `/preinscriptos/{id_preinscripcion}/agenda` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 35 | v1, v2 | GET | `/propuestas-formativas` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 36 | v1, v2 | GET | `/propuestas-formativas/{id_propuesta}` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 37 | v1, v2 | GET | `/status` | NO IMPLEMENTADO / NO VERIFICADO | lectura |
| 38 | v1, v2 | POST | `/cursos` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados |
| 39 | v1, v2 | POST | `/morosos` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados |
| 40 | v1, v2 | POST | `/notificaciones-pagos` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados |
| 41 | solo v2 | POST | `/reaperturas-convocatorias` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados; agregada en v2 |
| 42 | v1, v2 | PUT | `/convocatorias/{id_convocatoria}` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados |
| 43 | v1, v2 | PUT | `/cursos/{id_curso}` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados |
| 44 | v1, v2 | PUT | `/cursos/{id_curso}/comisiones/{id_comision}` | NO IMPLEMENTADO / NO VERIFICADO | escritura: idempotencia y efectos no documentados |

Total: 44 filas. 39 aparecen en v1 y 5 sólo en v2 (`alumnos-cambios-calidades`, `alumnos-no-regulares`, `alumnos-pasivos`, `licencias-estudiantiles`, `reaperturas-convocatorias`). Ninguna operación v1 falta en v2.

## 3. Exportaciones Araucano (archivos 0, 1, 2, 3 y 13)

| Elemento | Estado | Evidencia |
|---|---|---|
| Layout oficial de los archivos 0, 1, 2, 3 y 13 (separador, columnas, encoding, fechas, nulos) | NO IMPLEMENTADO / NO VERIFICADO | No publicado. Falta manual vigente o muestra autorizada (contratos-api §7). |
| Catálogos de instituciones y títulos (GET y PUT en `/api/demo/v1/araucano/instituciones` y `/titulos`) | IMPLEMENTADO | `araucano/AraucanoController`. |
| Exportación por período (`POST /periodos/{anio}/exportaciones`, GET de estado y contenido) | IMPLEMENTADO sobre datos sintéticos | `AraucanoIntegrationTest` (7) y `AraucanoUnitTest` (9). No es el formato oficial. |
| Fuente sintética por año (`POST` y `DELETE /fuente-sintetica/{anio}`) | IMPLEMENTADO | `AraucanoFuenteSintetica`. |
| Validación de recuentos, encoding y errores accionables contra archivo oficial | NO VERIFICADO | Sin archivo oficial de referencia. |

## 4. Operaciones de la demo (`/api/demo/v1`)

Cada fila es un endpoint de código. La cuenta de pruebas es la cantidad de métodos `@Test`, `@ParameterizedTest` o `@Property` en el módulo, no la cantidad ejecutada. El resultado ejecutado es el de la sección 0 (gate8).

| Módulo | Operación | Método y ruta | Estado | Pruebas del módulo |
|---|---|---|---|---|
| acceso (G04) | Login, sesión, logout | `POST /acceso/sesiones`, `GET /acceso/sesion`, `DELETE /acceso/sesiones` | IMPLEMENTADO; VERIFICADO en gate8 | 21 (`AccesoIntegracionTest` 12, `AccesoLimiteTasaTest` 3, `ReglasAccesoTest` 6) |
| acceso | Token CSRF | `GET /acceso/csrf` | IMPLEMENTADO | idem |
| acceso | Recuperación y confirmación con token | `POST /acceso/recuperaciones`, `POST /acceso/recuperaciones/confirmaciones` | IMPLEMENTADO | idem |
| acceso | Usuarios y resumen de análisis | `GET /acceso/usuarios`, `GET /acceso/usuarios/{id}`, `GET /acceso/analisis/resumen` | IMPLEMENTADO | idem |
| preinscripcion (G01) | Borradores: crear, listar, leer | `POST` y `GET /preinscripcion/borradores`, `GET /{id}` | IMPLEMENTADO | 20 (`PreinscripcionApiIntegracionTest` 9, `ReglasCamposTest` 11) |
| preinscripcion | Guardar paso, enviar, confirmación | `PUT /{id}/pasos/{paso}`, `POST /{id}/enviar`, `GET /{id}/confirmacion` | IMPLEMENTADO | idem |
| inscripcion (G02) | Ofertas, solicitudes, recibos | `GET /inscripcion/ofertas`, `POST` y `GET /inscripcion/solicitudes`, `GET /solicitudes/{id}/recibos` | IMPLEMENTADO; VERIFICADO en gate8 | 26 (`InscripcionApiTest` 7, `InscripcionCancelacionTest` 9, `InscripcionConcurrenciaTest` 3, `InscripcionIdempotenciaTest` 5, `InscripcionAuditoriaTest` 2) |
| inscripcion (G02) | Cancelación y reactivación | `POST /solicitudes/{id}/cancelacion`, `POST /solicitudes/{id}/reactivacion` | IMPLEMENTADO | idem |
| inscripcion (G03) | Lista de espera | `GET /inscripcion/lista-espera`, `DELETE /lista-espera/{id}` | IMPLEMENTADO | idem |
| catalogo (G07) | Carreras, planes, materias, correlativas, evaluación de cursada | `POST` y `GET /catalogo/carreras`, `/carreras/{id}/planes`, `/planes/{id}/materias`, `/planes/{id}/correlativas`, `POST /planes/{id}/evaluacion-cursada` | IMPLEMENTADO | 14 (`CurriculaIntegrationTest` 5, `OfertaIntegrationTest` 4, `CertificadoIntegrationTest` 3, `SeedDemoIntegrationTest` 2) |
| catalogo | Periodos, turnos, comisiones, cupo (reserva y liberación) | `GET /catalogo/turnos`, `POST` y `GET /catalogo/periodos`, `POST /materias/{m}/periodos/{p}/comisiones`, `GET /periodos/{p}/comisiones`, `GET /comisiones/{id}`, `POST /comisiones/{id}/cupo/reservas`, `POST /comisiones/{id}/cupo/liberaciones` | IMPLEMENTADO | idem |
| catalogo | Certificados y verificación | `POST /catalogo/certificados`, `GET /catalogo/certificados/{codigo}/verificacion` | IMPLEMENTADO | idem |
| notas (G06) | Escalas y actas | `POST` y `GET /notas/escalas`, `POST /notas/actas`, `GET /notas/actas/{id}` | IMPLEMENTADO | 20 (`ValorNotaTest` 7, `NotasFlujoIntegracionTest` 9, `ExportadorCsvTest` 4) |
| notas | Calificar, cerrar, reabrir, corregir, historial | `PUT /actas/{id}/calificaciones/{inscripcionId}`, `POST /actas/{id}/cierre`, `POST /actas/{id}/reapertura`, `POST /actas/{id}/calificaciones/{inscripcionId}/correcciones`, `GET /actas/{id}/historial` | IMPLEMENTADO | idem |
| notas | Exportación CSV | `GET /notas/actas/{id}/exportacion` (text/csv) | IMPLEMENTADO | idem |
| araucano (A01) | Catálogos, exportación, fuente sintética | ver sección 3 | IMPLEMENTADO sobre datos sintéticos | 16 |
| interop (W01) | Fuentes, lotes sintéticos, lotes, quarantine, replay, linaje, agregados | `GET /interop/fuentes`, `POST /interop/lotes/sinteticos`, `POST /interop/lotes`, `GET /interop/lotes/{id}`, `GET /interop/lotes/{id}/quarantine`, `POST /interop/lotes/{id}/replay`, `GET /interop/entidades/{id}/linaje`, `GET /interop/agregados` | IMPLEMENTADO | 18 (`InteropApiTest` 5, `InteropPostgresTest` 6, `ReglasCalidadTest` 7) |
| tablero (W02) | Diccionario, indicadores, CSV | `GET /tablero/diccionario`, `GET /tablero/{indicador}`, `GET /tablero/{indicador}/export.csv` | IMPLEMENTADO | 13 (`TableroIntegracionTest` 8, `TableroUnitTest` 5) |
| simulador (W03) | Escenarios, docentes, comisiones, restricciones, resultado, corridas | `POST` y `GET /simulador/escenarios`, `GET /simulador/escenarios/{id}`, `POST /escenarios/{id}/docentes`, `POST /escenarios/{id}/comisiones`, `PUT /escenarios/{id}/comisiones/{c}/docente`, `POST /escenarios/{id}/restricciones`, `GET /escenarios/{id}/resultado`, `POST` y `GET /escenarios/{id}/corridas` | IMPLEMENTADO | 12 (`CalculadoraSimulacionTest` 9, `SimuladorIntegracionTest` 3) |
| pagos (E01) | Orden sandbox, documento, conciliación, webhook sandbox | `POST /pagos/ordenes` (exige `Idempotency-Key`), `GET /pagos/ordenes/{id}`, `GET /pagos/ordenes/{id}/documento`, `GET /pagos/conciliacion`, `POST /pagos/webhooks/sandbox` | IMPLEMENTADO (sólo sandbox) | 17 (`PagosIntegracionTest` 13, `FirmaWebhookSandboxTest` 4) |
| tickets (AI01) | Runs: crear, leer, avanzar etapa, ejecutar, decidir | `POST /tickets/runs`, `GET /tickets/runs/{id}`, `POST /tickets/runs/{id}/stages/next`, `POST /tickets/runs/{id}/stages/run`, `POST /tickets/runs/{id}/decision` | IMPLEMENTADO sobre tickets sintéticos | 7 (`TicketPipelineIntegracionTest`) |
| transversal | Actuator (health) | `/actuator` | IMPLEMENTADO | `ActuatorExposureIT` (2) |

Pendiente en `/api/demo/v1`:

- `contracts/demo-v1.yaml` (OpenAPI): **NO IMPLEMENTADO**. La carpeta `contracts/` está vacía. No hay validador OpenAPI en `pom.xml`.
- Contrato de errores uniforme entre módulos: **PARCIAL**. Cada módulo tiene su manejador de excepciones. No hay un esquema común verificado por pruebas de contrato.

## 5. Puertos e integraciones (SPEC §4.2)

| Puerto | Estado | Detalle |
|---|---|---|
| Guaraní Gestión / Autogestión / Preinscripción | NO IMPLEMENTADO (real) | Sólo fuente sintética `GUARANI` en `interop` (`FuenteOrigen`). |
| Araucano (import y export) | Parcial, sintético | Ver sección 3. |
| Wichi (agregados) | NO IMPLEMENTADO como puerto | El tablero W02 es propio. No hay comparación de capacidades con Wichi. |
| Mapuche (cargos) | Sintético | `FuenteOrigen.MAPUCHE` (CARGO). Sin adaptador real. |
| Pilagá (finanzas) | Sintético | `FuenteOrigen.PILAGA` (MOVIMIENTO_FINANCIERO). Sin adaptador real. |
| Kolla (encuestas) | Sintético | `FuenteOrigen.KOLLA` (ENCUESTA_RESPUESTA). Sin adaptador real. |
| SUDOCU / Araí (documentos e identidad) | NO IMPLEMENTADO | Sin código. |
| SQ (pagos) | Sandbox propio | `pagos` simula una pasarela extranjera con fixture. No hay conexión con SQ. |
| SSO institucional OIDC o SAML | NO IMPLEMENTADO | Autenticación local de demo con roles alumno, docente, administrador y analista. |
| Sesión HTTP-only, SameSite y CSRF | IMPLEMENTADO y VERIFICADO en gate8 | `AccesoIntegracionTest`, `mutacionSinTokenCsrfEsRechazada`. |

## 6. Gates de SPEC §7 y DoD §8

| Gate | Estado | Evidencia |
|---|---|---|
| Build backend reproducible (Maven Wrapper, Java 25) | VERIFICADO en gate8 | `.artifacts/gate8.log`, `BUILD SUCCESS`. |
| Build frontend (`npm ci`, `build`, `test`) | NO VERIFICADO en esta pasada | Sin log de corrida registrado para el HEAD actual. |
| Imágenes base fijadas por tag y digest | IMPLEMENTADO | `docker-compose.yml` (postgres 17.12), `backend/Dockerfile` (temurin 25), `deploy/frontend.Dockerfile` (node 24, nginx-unprivileged). Testcontainers usa `postgres:17` sin digest. Las imágenes propias (`siu-demo-*:local`) se construyen localmente, sin tag versionado. |
| CI en GitHub Actions | IMPLEMENTADO, sin corrida verificada aquí | `.github/workflows/ci.yml`. |
| Unit y property (jqwik) | Parcial | JUnit 5 sí. jqwik no está en `pom.xml`. Cobertura no medida. |
| Tests de frontend (Vitest) | Parcial | 5 archivos de test: `docente/notas.test.ts`, `admin/logica.test.ts`, `alumno/__tests__/{preinscripcion,borrador,notas}.test.ts`. No se ejecutaron. |
| Diferencial contra baseline Toba | NO IMPLEMENTADO | Sin harness. |
| Contratos OpenAPI y validación | NO IMPLEMENTADO | Ver sección 4. |
| E2E Playwright y axe (G01 a G07, A01, W01 a W03, E01) | Specs existen; **última corrida fallida** | `.artifacts/e2e/junit.xml`: 96 casos, 48 errores. `.artifacts/e2e/docente-admin-junit.xml`: 96 casos, 38 fallos, 1 error. `.artifacts/e2e/test-results/.last-run.json`: `"status": "failed"`. |
| Viewports 360, 768 y 1440 | Configurados en E2E | Los reportes tienen `movil-360`, `tablet-768` y `escritorio-1440`. Los resultados son los fallidos de arriba. |
| Modelo de amenazas STRIDE | Documento existe | `docs/inventory/amenazas-stride.md`. No se revisó su completitud en esta pasada. |
| `SECURITY.md`, SAST o CodeQL, secret scan | NO IMPLEMENTADO | Sin archivos ni workflows. |
| SBOM | Parcial, sin versionar | `docs/sbom/frontend-bom.cdx.json` y `frontend-npm-audit.json` existen y no están en git. No se revisaron. Sin SBOM de backend. |
| Seed idempotente | IMPLEMENTADO | `scripts/seed-demo.sh`; CI lo corre dos veces. Pruebas: `SeedDemoIntegrationTest` (catálogo). |
| Reset de demo con confirmación | IMPLEMENTADO | `make reset-demo CONFIRM=yes`. |
| Backup y restauración comprobados | NO VERIFICADO | Sin scripts ni pruebas. |
| Migraciones con rollback `U` | Presente para las 16 migraciones; ejecución NO VERIFICADA | Los `U` están en dos carpetas: `backend/src/main/resources/db/rollback/` (U100, U300, U400, U401, U500, U800, U900, U1000, U1001, U1100) y `backend/db/rollback/` (U200 a U203, U600, U700). |
| Benchmark G03 (último cupo, 100 concurrentes) | Script versionado; **sin resultados** | `benchmarks/k6/g03-last-seat.js`, `scripts/benchmark.sh`. No se ejecutó. No hay `docs/BENCHMARKS.md`. |
| Simulación de upgrade y rollback blue-green | NO IMPLEMENTADO | Sin evidencia. |
| Concurrencia G03 en pruebas de integración | Implementado; VERIFICADO en gate8 | `InscripcionConcurrenciaTest` (cien peticiones sobre el último cupo). |

## 7. Qué no se hizo en esta pasada

- No se ejecutó `make verify`, `make demo`, `mvn`, `npm` ni Playwright.
- No se levantó ningún contenedor. Hay contenedores de otros procesos en la máquina y no se tocaron.
- No se contactó ningún servicio externo.
- No se leyeron los hilos públicos citados en SPEC §5 (foro SIU y Reddit). Los síntomas de `docs/EVIDENCE.md` son hipótesis tomadas de los criterios de aceptación de SPEC.
