# Matriz de requisitos y tests

Rutas comprobadas con `rg --files backend-node/tests frontend/src e2e`. Inventario de archivos de test, no resultado de ejecución; no implica PASS ni compatibilidad. `SIN_TEST` indica que el inventario no muestra un test identificable para el requisito.

| Requisito | Flujo (SPEC) | Archivo(s) de test verificado(s) | Estado de evidencia |
|---|---|---|---|
| G01 | Preinscripción con borrador y confirmación | `backend-node/tests/preinscripcion/api.db.test.ts`, `backend-node/tests/preinscripcion/reglas.test.ts`, `frontend/src/features/alumno/__tests__/preinscripcion.test.ts`, `e2e/preinscripcion.g01.spec.ts` | Inventario; ejecución no verificada |
| G02 | Autogestión e inscripción idempotente | `backend-node/tests/inscripcion/api-servicio.db.test.ts`, `backend-node/tests/inscripcion/idempotencia.db.test.ts`, `backend-node/tests/inscripcion/recibo-numero.db.test.ts`, `frontend/src/features/alumno/__tests__/inscripcion.test.ts`, `e2e/inscripcion.g02.spec.ts` | Inventario; ejecución no verificada |
| G03 | Concurrencia, último cupo y lista de espera | `backend-node/tests/inscripcion/g03.db.test.ts`, `backend-node/tests/inscripcion/g03-ultimo-cupo.db.test.ts`, `backend-node/tests/inscripcion/concurrencia.db.test.ts` | Suite específica identificada; ejecución no verificada |
| G04 | Recuperación, expiración, rate limit y autorización | `backend-node/tests/acceso/recuperacion.test.ts`, `backend-node/tests/acceso/limite-tasa.db.test.ts`, `backend-node/tests/acceso/reseteo-sesiones.db.test.ts`, `frontend/src/features/acceso/acceso.test.ts`, `e2e/alumno.journeys.spec.ts` | Inventario; ejecución no verificada |
| G05 | UX accesible y adaptable | `e2e/alumno.journeys.spec.ts`, `e2e/docente-admin.a11y.spec.ts`, `e2e/ui-axe-20261204.spec.ts`, `e2e/a11y-teclado.spec.ts` | Inventario; viewport/cobertura y ejecución no verificados |
| G06 | Notas, actas, corrección y exportación | `backend-node/tests/notas/flujo.db.test.ts`, `backend-node/tests/notas/decimal.test.ts`, `backend-node/tests/notas/exportadorCsv.test.ts`, `frontend/src/features/alumno/__tests__/notas.test.ts`, `frontend/src/features/docente/notas.test.ts`, `e2e/docente-notas.flujo.spec.ts` | Inventario; ejecución no verificada |
| G07 | Oferta, currícula y certificados demo | `backend-node/tests/catalogo/oferta.db.test.ts`, `backend-node/tests/catalogo/curricula.db.test.ts`, `backend-node/tests/catalogo/certificados.db.test.ts`, `backend-node/tests/catalogo/curricula-dominio.test.ts` | Inventario; ejecución no verificada |
| A01 | Araucano, aislamiento y exportación | `backend-node/tests/araucano/api.db.test.ts`, `backend-node/tests/araucano/aislamiento-login-real.db.test.ts`, `backend-node/tests/araucano/exportacion.test.ts`, `backend-node/tests/araucano/fuenteSintetica.test.ts`, `e2e/araucano.spec.ts` | Inventario; contrato oficial/compatibilidad y ejecución no verificados |
| W01 | Interoperabilidad de fuentes sintéticas | `backend-node/tests/interop/api.db.test.ts`, `backend-node/tests/interop/reglas.test.ts`, `backend-node/tests/interop/sintetico.test.ts`, `frontend/src/features/interop/interop.test.ts` | Inventario; ejecución no verificada |
| W02 | Tablero, filtros, privacidad y exportación | `backend-node/tests/tablero/integracion.db.test.ts`, `backend-node/tests/tablero/seguridad.db.test.ts`, `backend-node/tests/tablero/supresion.test.ts`, `backend-node/tests/tablero/umbral-y-ratio.test.ts`, `e2e/tablero.spec.ts`, `e2e/planning-bcd.spec.ts` | Inventario; ejecución no verificada |
| W03 | Simulador de escenarios y restricciones | `backend-node/tests/simulador/integracion.db.test.ts`, `backend-node/tests/simulador/calculadora.test.ts`, `backend-node/tests/simulador/datos-sinteticos.test.ts`, `e2e/planning-bcd.spec.ts` | Inventario; ejecución no verificada |
| E01 | Pagos sandbox, idempotencia y conciliación | `backend-node/tests/pagos/pagos.db.test.ts`, `backend-node/tests/pagos/sandboxLecturas.db.test.ts`, `backend-node/tests/pagos/firma.test.ts` | Inventario; E2E y ejecución no verificados |
| AI01 | Tickets/QA, reproducción y evidencia | `backend-node/tests/tickets/servicio.test.ts`, `backend-node/tests/tickets/plugin.test.ts`, `backend-node/tests/factory/d02-runner.test.ts`, `backend-node/tests/factory/d05-revision-pr.test.ts`, `backend-node/tests/factory/d06-panel-evidencia.test.ts` | Inventario; flujo completo y ejecución no verificados |

Filas B/C/D (2026-12-05, reconciliadas con `docs/qa/MATRIZ-BCD-B2.md`; lote SHA 6328a286f8705b556035394fb9d26e50569f9c84, `.artifacts/b2-6328a28`: vitest backend 933/933, E2E 267/0 fallos, diferencial 445/0/0, veredicto PASS; scripts/factory y licencias corridos el 2026-12-05 con exit 0):

| Requisito | Archivo(s) de test verificado(s) | Estado de evidencia |
|---|---|---|
| B01 | `backend-node/tests/planning/B01-B05_cohortes_http.test.ts`, `backend-node/tests/planning/matriz-B01-B06.test.ts` | PASS (lote 6328a28) |
| B02 | `backend-node/tests/planning/matriz-B01-B06.test.ts` (bloque B02), `backend-node/tests/planning/calculo.test.ts` | PARCIAL: falta carga HTTP/DB con UNKNOWN (lote 6328a28) |
| B03 | `backend-node/tests/planning/B01-B05_cohortes_http.test.ts` (bloque B03) | PASS (lote 6328a28) |
| B04 | `backend-node/tests/planning/B01-B05_cohortes_http.test.ts` (bloque B04), `matriz-B01-B06.test.ts` (bloque B04) | PASS (lote 6328a28) |
| B05 | `backend-node/tests/planning/B01-B05_cohortes_http.test.ts` (bloque B05), `matriz-B01-B06.test.ts` (bloque B05) | PARCIAL: interpretacion de "reinicio" pendiente de confirmacion del usuario (lote 6328a28) |
| B06 | `backend-node/tests/planning/b06-escenarios.db.test.ts`, `backend-node/tests/planning/b06-escenarios.test.ts` | PASS (lote 6328a28) |
| C01 | `backend-node/tests/knowledge/knowledge.test.ts` (bloque C01) | PASS (lote 6328a28) |
| C02 | `backend-node/tests/knowledge/C02-acl-antes-de-recuperacion.test.ts` | PASS (lote 6328a28) |
| C03 | `backend-node/tests/knowledge/C03-retraccion-reindexacion.test.ts` | PASS (lote 6328a28) |
| C04 | `backend-node/tests/knowledge/c04-memoria.test.ts` | PASS (lote 6328a28; corrida 2026-12-05 exit 0) |
| C05 | `backend-node/tests/knowledge/C05-citas-y-abstencion.test.ts` | PASS (lote 6328a28) |
| C06 | `backend-node/tests/knowledge/C06-cuota-diaria.test.ts`, `C06-auditoria-borrado.test.ts`, `C06-http.test.ts` | PARCIAL: costo en 0; sources, editions y memberships sin registrarOperacion (lote 6328a28) |
| D01 | `backend-node/tests/factory/d01-dag.test.ts`, `scripts/factory/tests/d01-leases-base.test.mts` | PASS (backend lote 6328a28; scripts exit 0 2026-12-05) |
| D02 | `backend-node/tests/factory/d02-runner.test.ts` | PASS (lote 6328a28) |
| D03 | `scripts/factory/tests/d03-allowlist.test.mts`, `scripts/factory/tests/d03-d05-conexion.test.mts`, `scripts/factory/tests/d03-metricas.test.mts` | PASS (scripts exit 0 2026-12-05) |
| D04 | `backend-node/tests/factory/d04-abortos.test.ts` | PASS (lote 6328a28) |
| D05 | `scripts/factory/tests/d05-secretos.test.mts`, `scripts/factory/tests/d05-licencias.test.mts`, `backend-node/tests/factory/d05-revision-pr.test.ts` | PASS (lote 6328a28; scripts y `licencias.mts --check` exit 0 2026-12-05) |
| D06 | `scripts/factory/tests/d06-aprobacion.test.mts`, `scripts/factory/tests/d06-revision-diff.test.mts`, `backend-node/tests/factory/d06-panel-evidencia.test.ts` | PASS (lote 6328a28; scripts exit 0 2026-12-05) |

La presencia de un archivo no prueba por si sola el requisito: cada PASS se verifico por el nombre y las aserciones del test que lo cubre. Las filas G/AI01 siguen sin cambios en esta matriz.
