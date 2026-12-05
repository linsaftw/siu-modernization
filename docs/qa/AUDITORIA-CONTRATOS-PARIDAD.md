# Auditoria de contratos y paridad de rutas (2026-12-05)

Alcance: solo lectura. Fuentes: `contracts/demo-v1.yaml`, `docs/inventory/specs/guarani_v1.json` y `guarani_v2.json` (contrato /rest v1/v2, Swagger 2.0), `docs/compatibility/guarani-rest-paths.md`, `docs/node/routes.tsv`, `backend-node/src/modules/compat/operaciones.ts`, `backend-node/src/modules/compat/handlers/v2/operaciones-reales.ts`, `backend/src/main/java/ar/linsaftw/demo/adaptadores/RutasGuarani.java` y controladores `*Controller.java` de `backend/src/main/java/ar/linsaftw/demo/`. No se corrio docker, vitest, tsc ni el diff contra oraculo.

## Resumen

- Guarani /rest v1+v2: 83 operaciones. Spec, Node y Java coinciden 1:1 (83/83, diff de conjuntos vacio). `routes.tsv` tiene las mismas 83 mas el catch-all `ANY /guarani/rest/**`.
- `contracts/demo-v1.yaml`: 8 rutas (todas presentes en Node, Java y `routes.tsv`). `routes.tsv` tiene 97 rutas demo: 89 sin entrada en el contrato.
- Huecos: 8 concretos (H1-H8) y 3 no verificados (V1-V3). Cada hueco tiene unidad propuesta.

## Paridad de ruta (existencia, metodo y path)

Columnas: spec = operacion presente en `docs/inventory/specs/guarani_vN.json`; Node = presente en `operaciones.ts`; Java = presente en `RutasGuarani.java`; routes.tsv = presente en `docs/node/routes.tsv` (entrada que consume `scripts/diff/diff-routes.ts`). Tests: ver seccion de cobertura por familia (los tests de Node enumeran `OPERACIONES_GUARANI` en `contrato-operaciones.db.test.ts`, `rutas.test.ts`, `handlers-v1/v2.test.ts`; los de Java, `GuaraniContratoCompatIntegracionTest` y familias `Guarani*ContratoIntegracionTest`). El estado semantico por operacion no se audita aqui (ver H2 y V2).

| # | Metodo | Ruta | Ver | Spec (docs/inventory/specs) | Node (operaciones.ts) | Java (RutasGuarani.java) | docs/node/routes.tsv (diff-routes) |
|---|---|---|---|---|---|---|---|
| 1 | DELETE | `/guarani/rest/v1/cursos/{id_curso}` | v1 | si | si | si | si |
| 2 | DELETE | `/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}` | v1 | si | si | si | si |
| 3 | DELETE | `/guarani/rest/v2/cursos/{id_curso}` | v2 | si | si | si | si |
| 4 | DELETE | `/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}` | v2 | si | si | si | si |
| 5 | GET | `/guarani/rest/v1/alumnos` | v1 | si | si | si | si |
| 6 | GET | `/guarani/rest/v1/alumnos/{alumno}/certificados/{certificado}` | v1 | si | si | si | si |
| 7 | GET | `/guarani/rest/v1/comisiones` | v1 | si | si | si | si |
| 8 | GET | `/guarani/rest/v1/comisiones/{id_comision}` | v1 | si | si | si | si |
| 9 | GET | `/guarani/rest/v1/comisiones/{id_comision}/docentes` | v1 | si | si | si | si |
| 10 | GET | `/guarani/rest/v1/convocatorias` | v1 | si | si | si | si |
| 11 | GET | `/guarani/rest/v1/convocatorias/{id_convocatoria}/aspirantes` | v1 | si | si | si | si |
| 12 | GET | `/guarani/rest/v1/convocatorias/{id_convocatoria}/definicion` | v1 | si | si | si | si |
| 13 | GET | `/guarani/rest/v1/cursos` | v1 | si | si | si | si |
| 14 | GET | `/guarani/rest/v1/cursos/{id_curso}` | v1 | si | si | si | si |
| 15 | GET | `/guarani/rest/v1/cursos/{id_curso}/alumnos` | v1 | si | si | si | si |
| 16 | GET | `/guarani/rest/v1/docentes` | v1 | si | si | si | si |
| 17 | GET | `/guarani/rest/v1/docentes/{id_docente}` | v1 | si | si | si | si |
| 18 | GET | `/guarani/rest/v1/docentes/{id_docente}/comisiones` | v1 | si | si | si | si |
| 19 | GET | `/guarani/rest/v1/docentes/{id_docente}/mesas` | v1 | si | si | si | si |
| 20 | GET | `/guarani/rest/v1/info` | v1 | si | si | si | si |
| 21 | GET | `/guarani/rest/v1/inscripciones` | v1 | si | si | si | si |
| 22 | GET | `/guarani/rest/v1/inscripciones/{id_inscripcion}` | v1 | si | si | si | si |
| 23 | GET | `/guarani/rest/v1/inscripciones-mesas` | v1 | si | si | si | si |
| 24 | GET | `/guarani/rest/v1/oferta-cursos` | v1 | si | si | si | si |
| 25 | GET | `/guarani/rest/v1/personas` | v1 | si | si | si | si |
| 26 | GET | `/guarani/rest/v1/personas/{persona}/agenda` | v1 | si | si | si | si |
| 27 | GET | `/guarani/rest/v1/personas/{persona}/datosanalitico` | v1 | si | si | si | si |
| 28 | GET | `/guarani/rest/v1/personas/{persona}/datospersonales` | v1 | si | si | si | si |
| 29 | GET | `/guarani/rest/v1/planes-versiones` | v1 | si | si | si | si |
| 30 | GET | `/guarani/rest/v1/planes-versiones/{id_plan_version}/actividades` | v1 | si | si | si | si |
| 31 | GET | `/guarani/rest/v1/preinscriptos` | v1 | si | si | si | si |
| 32 | GET | `/guarani/rest/v1/preinscriptos/{id_preinscripcion}/agenda` | v1 | si | si | si | si |
| 33 | GET | `/guarani/rest/v1/propuestas-formativas` | v1 | si | si | si | si |
| 34 | GET | `/guarani/rest/v1/propuestas-formativas/{id_propuesta}` | v1 | si | si | si | si |
| 35 | GET | `/guarani/rest/v1/status` | v1 | si | si | si | si |
| 36 | GET | `/guarani/rest/v2/alumnos` | v2 | si | si | si | si |
| 37 | GET | `/guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}` | v2 | si | si | si | si |
| 38 | GET | `/guarani/rest/v2/alumnos-cambios-calidades` | v2 | si | si | si | si |
| 39 | GET | `/guarani/rest/v2/alumnos-no-regulares` | v2 | si | si | si | si |
| 40 | GET | `/guarani/rest/v2/alumnos-pasivos` | v2 | si | si | si | si |
| 41 | GET | `/guarani/rest/v2/comisiones` | v2 | si | si | si | si |
| 42 | GET | `/guarani/rest/v2/comisiones/{id_comision}` | v2 | si | si | si | si |
| 43 | GET | `/guarani/rest/v2/comisiones/{id_comision}/docentes` | v2 | si | si | si | si |
| 44 | GET | `/guarani/rest/v2/convocatorias` | v2 | si | si | si | si |
| 45 | GET | `/guarani/rest/v2/convocatorias/{id_convocatoria}/aspirantes` | v2 | si | si | si | si |
| 46 | GET | `/guarani/rest/v2/convocatorias/{id_convocatoria}/definicion` | v2 | si | si | si | si |
| 47 | GET | `/guarani/rest/v2/cursos` | v2 | si | si | si | si |
| 48 | GET | `/guarani/rest/v2/cursos/{id_curso}` | v2 | si | si | si | si |
| 49 | GET | `/guarani/rest/v2/cursos/{id_curso}/alumnos` | v2 | si | si | si | si |
| 50 | GET | `/guarani/rest/v2/docentes` | v2 | si | si | si | si |
| 51 | GET | `/guarani/rest/v2/docentes/{id_docente}` | v2 | si | si | si | si |
| 52 | GET | `/guarani/rest/v2/docentes/{id_docente}/comisiones` | v2 | si | si | si | si |
| 53 | GET | `/guarani/rest/v2/docentes/{id_docente}/mesas` | v2 | si | si | si | si |
| 54 | GET | `/guarani/rest/v2/info` | v2 | si | si | si | si |
| 55 | GET | `/guarani/rest/v2/inscripciones` | v2 | si | si | si | si |
| 56 | GET | `/guarani/rest/v2/inscripciones/{id_inscripcion}` | v2 | si | si | si | si |
| 57 | GET | `/guarani/rest/v2/inscripciones-mesas` | v2 | si | si | si | si |
| 58 | GET | `/guarani/rest/v2/licencias-estudiantiles` | v2 | si | si | si | si |
| 59 | GET | `/guarani/rest/v2/oferta-cursos` | v2 | si | si | si | si |
| 60 | GET | `/guarani/rest/v2/personas` | v2 | si | si | si | si |
| 61 | GET | `/guarani/rest/v2/personas/{persona}/agenda` | v2 | si | si | si | si |
| 62 | GET | `/guarani/rest/v2/personas/{persona}/datosanalitico` | v2 | si | si | si | si |
| 63 | GET | `/guarani/rest/v2/personas/{persona}/datospersonales` | v2 | si | si | si | si |
| 64 | GET | `/guarani/rest/v2/planes-versiones` | v2 | si | si | si | si |
| 65 | GET | `/guarani/rest/v2/planes-versiones/{id_plan_version}/actividades` | v2 | si | si | si | si |
| 66 | GET | `/guarani/rest/v2/preinscriptos` | v2 | si | si | si | si |
| 67 | GET | `/guarani/rest/v2/preinscriptos/{id_preinscripcion}/agenda` | v2 | si | si | si | si |
| 68 | GET | `/guarani/rest/v2/propuestas-formativas` | v2 | si | si | si | si |
| 69 | GET | `/guarani/rest/v2/propuestas-formativas/{id_propuesta}` | v2 | si | si | si | si |
| 70 | GET | `/guarani/rest/v2/status` | v2 | si | si | si | si |
| 71 | POST | `/guarani/rest/v1/cursos` | v1 | si | si | si | si |
| 72 | POST | `/guarani/rest/v1/morosos` | v1 | si | si | si | si |
| 73 | POST | `/guarani/rest/v1/notificaciones-pagos` | v1 | si | si | si | si |
| 74 | POST | `/guarani/rest/v2/cursos` | v2 | si | si | si | si |
| 75 | POST | `/guarani/rest/v2/morosos` | v2 | si | si | si | si |
| 76 | POST | `/guarani/rest/v2/notificaciones-pagos` | v2 | si | si | si | si |
| 77 | POST | `/guarani/rest/v2/reaperturas-convocatorias` | v2 | si | si | si | si |
| 78 | PUT | `/guarani/rest/v1/convocatorias/{id_convocatoria}` | v1 | si | si | si | si |
| 79 | PUT | `/guarani/rest/v1/cursos/{id_curso}` | v1 | si | si | si | si |
| 80 | PUT | `/guarani/rest/v1/cursos/{id_curso}/comisiones/{id_comision}` | v1 | si | si | si | si |
| 81 | PUT | `/guarani/rest/v2/convocatorias/{id_convocatoria}` | v2 | si | si | si | si |
| 82 | PUT | `/guarani/rest/v2/cursos/{id_curso}` | v2 | si | si | si | si |
| 83 | PUT | `/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}` | v2 | si | si | si | si |

## Demo v1: `contracts/demo-v1.yaml` (`/api/demo/v1`)

| # | Metodo | Ruta | Node | Java | routes.tsv | Test (funcional / contrato) |
|---|---|---|---|---|---|---|
| D1 | GET | `/inscripcion/ofertas` | `inscripcion/index.ts:73` | InscripcionController | si | `backend-node/tests/inscripcion/contrato.db.test.ts` (lee el YAML) / `InscripcionContratoTest.java` (lee el YAML) |
| D2 | POST | `/inscripcion/solicitudes` | `inscripcion/index.ts:84` | InscripcionController | si | idem D1 |
| D3 | GET | `/inscripcion/solicitudes/{id}/recibos` | `inscripcion/index.ts:125` | InscripcionController | si | `recibo-numero.db.test.ts` / `InscripcionNumeroReciboTest.java`; contrato: idem D1 |
| D4 | GET | `/notas/comisiones/{comisionId}/acta` | `notas/index.ts:70` | NotasController | si | `notas/comision.db.test.ts`, `notas/flujo.db.test.ts` / `NotasFlujoIntegracionTest.java`; contrato: ninguno (H4) |
| D5 | GET | `/catalogo/docentes/me/comisiones` | `catalogo/index.ts:117` | si (`@GetMapping` en `backend/src/main/java/ar/linsaftw/demo/catalogo`) | si | `catalogo/docente-comisiones.db.test.ts`; contrato: ninguno (H4) |
| D6 | GET | `/tablero/agregados` | `tablero/index.ts:109` | TableroController | si | `tablero/agregados.db.test.ts` / `TableroAgregadosIntegracionTest.java`; contrato: ninguno (H4) |
| D7 | GET | `/pagos/sandbox/operaciones` | `pagos/index.ts:250` | PagosController | si | `pagos/sandboxLecturas.db.test.ts` / `PagosSandboxLecturasIntegracionTest.java`; contrato: ninguno (H4) |
| D8 | GET | `/pagos/sandbox/asientos` | `pagos/index.ts:268` | PagosController | si | idem D7 |

Resultado: las 8 rutas del contrato existen en Node, Java y routes.tsv. Solo D1-D3 tienen prueba que lee el contrato (contrato-vs-respuesta). D4-D8 solo tienen pruebas funcionales.

## Huecos concretos y unidades propuestas

| ID | Hueco (evidencia) | Unidad propuesta (archivo, criterio) |
|---|---|---|
| H1 | `docs/compatibility/guarani-rest-paths.md` dice en la cabecera "Alcance real: solo GET /status y GET /info estan IMPLEMENTADOS", pero la tabla marca las 83 como IMPLEMENTADO. Ambas afirmaciones son inexactas: el codigo tiene handlers para las 83 (v1 y v2), y en v2 hay 36 `parcial` y 2 `gap` (ver H2). El generador `scripts/compat/generar-rutas-guarani.sh` solo lee specs. | `scripts/compat/generar-rutas-guarani.sh`: tomar el estado de `handlers/v2/operaciones-reales.ts` (`estado`) y de v1 (`RUTAS_GAP_501`), regenerar la matriz y corregir la cabecera. Criterio: `--check` pasa y ninguna fila dice IMPLEMENTADO si su estado es `parcial` o `gap`. |
| H2 | v2 `POST /guarani/rest/v2/notificaciones-pagos` y `POST /guarani/rest/v2/morosos` estan en `estado: 'gap'` (`operaciones-reales.ts`, DEFINICIONES): validan y responden 501 al exito. Son 2 de 44 v2 y no aparecen como gap en la matriz (H1). | `backend-node/src/modules/compat/handlers/v2/operaciones-reales.ts`: persistencia idempotente o dejar explicito el 501 en la matriz (H1). Criterio: ningun 2xx sin efecto; `contrato-operaciones.db.test.ts` cubre ambos casos. |
| H3 | 36 operaciones v2 en `parcial` (`operaciones-reales.ts`) sin criterio de paridad con el oraculo Java registrado en el repo. | Correr `scripts/diff/diff-routes.sh <RUN_ID>` contra el oraculo y archivar el report en `.artifacts/`; la unidad debe cerrar las diferencias de status/cuerpo de las 36 `parcial`. Criterio: `exit=0` en el diff v2. ESTADO: CERRADO. Run `b2-par-h3-3` (`.artifacts/b2-par-h3-3/diff/report.json`): pass 36, diff 0, gap 0, sin_fixture 0, exit 0. Divergencia hallada y no cubierta por el caso: POST notificaciones-pagos con `transaccion` no entero (string) -> Java responde Spring default 400 `{timestamp,status,error,path}` application/json; Node responde problem+json `transaccion debe ser entero` (no corregido; el diferencial usa cuerpo valido). Fixtures: `scripts/diff/fixtures/bodies.json` (7 mutaciones nuevas, 1 de ellas real). CIERRE H3-COERCION: run `b2-par-coer-2` (`.artifacts/b2-par-coer-2/diff/report.json`, filtro `notificaciones-pagos`): pass 8256, diff 0, gap 0, sin_fixture 0, exit 0. Node aplica `enteroComoJackson` (`backend-node/src/modules/compat/handlers/entero-jackson.ts`) en v1 y v2. Regla verificada por diferencial: string entero se coerce, decimal se trunca (5.0 y 5.7 aceptados), string decimal `"1.5"` y booleano/objeto/fuera de int32 -> Spring default 400. |$
| H4 | `contracts/demo-v1.yaml` solo describe 8 rutas. D4-D8 (acta, me/comisiones, tablero agregados, pagos sandbox x2) no tienen prueba que lea el YAML. De las 97 rutas demo de `routes.tsv`, 89 no tienen contrato. | Agregar `backend-node/tests/<modulo>/contrato.db.test.ts` (patron de `tests/inscripcion/contrato.db.test.ts`) para D4-D8, y `contracts/demo-v1.yaml` con los paths de cada una. Criterio: el test valida codigo de estado y claves requeridas del esquema. Owner del YAML: coordinador OpenAPI (ver docs/CONTRACTS.md). |
| H5 | `scripts/diff/cobertura-rutas.sh` (usa `contracts/demo-v1.yaml` vs `routes.tsv` vs `*Mapping` Java) solo verifica existencia de metodo+ruta, no esquema. | `scripts/diff/cobertura-rutas.sh`: agregar comparacion de codigos de respuesta del YAML contra los declarados en `routes.tsv` (columna `errores_conocidos`). Criterio: exit 1 si un codigo declarado no existe en el contrato. |
| H6 | La fuente del contrato /rest v1/v2 son JSON Swagger 2.0 en `docs/inventory/specs/`, no en `contracts/` (que solo tiene `demo-v1.yaml` y `knowledge-v1.yaml`). No hay gate de contrato /rest unico. Solo `backend-node/tests/compat/contrato-specs.test.ts` y `GuaraniContratoCompatIntegracionTest.java` leen las specs. | `docs/CONTRACTS.md`: declarar las specs como fuente de verdad /rest (sin cambiar los JSON). Unidad en `scripts/compat/generar-rutas-guarani.sh --check` para fallar si `RutasGuarani.java` u `operaciones.ts` divergen de las specs. Criterio: `--check` exit 0 hoy y exit 1 ante una ruta quitada. |
| H7 | `routes.tsv` tiene la fila `ANY /guarani/rest/**` (id 100, catch-all). `rutas.test.ts` y `GuaraniRestoCompatIntegracionTest.java` cubren rutas desconocidas, pero no verifique que cubran metodo no permitido (405) para las 83 operaciones. | `backend-node/tests/compat/rutas.test.ts`: caso 405 con `Allow` para cada par ruta/metodo distinto del declarado. Criterio: el test recorre `OPERACIONES_GUARANI` y falla si un metodo no declarado responde 2xx. |
| H8 | Cobertura de tests Guarani por operacion no esta medida: los tests enumeran la tabla, pero no hay evidencia de un caso por cada una de las 83 operaciones (p. ej. `PUT/DELETE /cursos/...` solo aparecen en la tabla). | Generar un informe de cobertura por operacion (ids de `operaciones.ts`) desde los tests existentes con `scripts/diff/cobertura-rutas.sh`-estilo (solo lectura). Criterio: lista de ids sin caso explicito; cada uno se cierra con un test de `contrato-operaciones.db.test.ts`. |

Decision H4 (2026-12-05, coordinador): el oraculo Java (`NotasExceptionHandler`) responde ProblemDetail RFC 9457 con `codigo` en acta 403/404, sin `mensaje`; Node hace lo mismo, asi que la paridad se cumple y Node no cambia.
`contracts/demo-v1.yaml` declara ahora `ProblemaNotas` (application/problem+json) en GET `/notas/comisiones/{comisionId}/acta` 403 y 404, igual que catalogo y pagos.
El test `tests/contratos/demo-v1-respuestas.test.ts` queda verde con esa forma; el resto de H4 (D5-D8) sigue abierto.

## No verificado (no ejecutado por restriccion de la tarea)

- V1: que el catch-all `ANY /guarani/rest/**` (routes.tsv, id 100) responda 404/405 en runtime. No se corrio el servidor.
- V2: estado semantico de las 83 operaciones Java frente a Node (solo se verifico existencia de ruta).
- V3: que el oraculo Java y Node respondan igual en las 8 rutas demo y las 83 Guarani. Requiere `SIU_QA_ORACLE`, `SIU_QA_NODE` y credenciales; no se ejecuto.

## Fuera de alcance

- `contracts/knowledge-v1.yaml` (8 rutas) no fue auditado contra Node/Java.

## Cobertura por familia Guarani (Java)

`GuaraniAlumnos`, `GuaraniPersonas`, `GuaraniCursos`, `GuaraniConvocatorias`, `GuaraniInscripciones`, `GuaraniPropuestas`, `GuaraniCertificados`, `GuaraniStatusInfo`, `GuaraniSeguridad` y `GuaraniResto` tienen test de integracion en `backend/src/test/java/ar/linsaftw/demo/adaptadores/`. Node: `backend-node/tests/compat/` (20 archivos, ver H8 para la cobertura por operacion).

## Tabla por ruta Guarani (83 operaciones)


## Estado de H5, H6, H8 (2026-12-05)

- H5 IMPLEMENTADO, gate en FAIL real: `scripts/diff/cobertura-rutas.sh` compara `errores_conocidos` (routes.tsv, col. 10) contra las `responses` del YAML por operacion; exit 1 con `codigos_faltan=35` (8 operaciones con contrato). No se tocó `contracts/` (coordinador). Test sintetico positivo/negativo: `scripts/diff/cobertura-rutas.test.sh` PASS. Ninguna celda de `errores_conocidos` estaba vacia: no se completo nada.
- H5 GATE EN PASS (2026-12-05): `codigos_faltan` 35 -> 0, exit 0. Se declararon 10 codigos en `contracts/demo-v1.yaml` (401 en 7 operaciones; 403, 401 y 503 en POST `/inscripcion/solicitudes`; 400 en recibos) y se quitaron 25 de `errores_conocidos` (`docs/node/routes.tsv`) por no ser alcanzables en el handler: 400/404/409/422/503 de `pagos/sandbox/*`, 400/409 de acta, 400/404/409 de `catalogo/docentes/me/comisiones`, 404 de `tablero/agregados`, 409/422/503 de `inscripcion/ofertas` y recibos, 403 de ofertas y recibos (sin `rol_no_alumno` en codigo). Verificado: `cobertura-rutas.test.sh` exit 0, `tsc --noEmit` exit 0, `vitest run tests/contratos` 10/10. Pendiente: validacion OpenAPI completa (no hay parser YAML real ni redocly instalado; el test de contratos usa un parser minimo).
- H6 CERRADO: `docs/CONTRACTS.md` seccion "Specs fuente de verdad"; `generar-rutas-guarani.sh --check` verifica specs declaradas (existencia y presencia de demo-v1 + guarani v1/v2) y la matriz/Java generados. Exit 0 hoy; falla con spec inexistente (probado).
- H8 PARCIAL: `scripts/compat/cobertura-operaciones.sh` genera `docs/compatibility/cobertura-operaciones.md`: 83 ops, 56 con test dedicado, 27 sin caso explicito (heuristica textual). No se cerraron las 27: no hay trivial verificado sin DB ni fixtures; pendiente.
