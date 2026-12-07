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

Filas B/C/D (reconciliadas el 2026-12-07 con `docs/qa/MATRIZ-BCD-B2.md`; lote verde `b2-a3f703c`, SHA `a3f703c5a1601fd5765bb6fdc083c1cd57ffb9c6`, `.artifacts/b2-a3f703c/resumen.json`: tsc 0, vitest backend 968/968 en 130 archivos, frontend 225/225 en 20, E2E 267/0 fallos, diferencial 202/0/0/0, veredicto PASS; scripts/factory y licencias corridos el 2026-12-05 con exit 0). HEAD actual `1baad9f94387b55a7608ab073c652ffacac5ebaf`: difiere del lote solo en `docs/EVIDENCE.md`, por lo que todos los PASS quedan STALE en el HEAD (sin re-corrida). Los lotes 6328a28 (933/933, diferencial 445) y d51c368 (940/940) son HISTORICOS y sus cifras no son vigentes:

| Requisito | Archivo(s) de test verificado(s) | Estado de evidencia |
|---|---|---|
| B01 | `backend-node/tests/planning/B01-B05_cohortes_http.test.ts`, `backend-node/tests/planning/matriz-B01-B06.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| B02 | `backend-node/tests/planning/matriz-B01-B06.test.ts` (bloque B02), `backend-node/tests/planning/calculo.test.ts`, `backend-node/tests/planning/B02-cohorte-unknown-http.test.ts` | PASS (lote `b2-a3f703c`; corrida HTTP 1/1 del 2026-12-05; STALE en HEAD) |
| B03 | `backend-node/tests/planning/B01-B05_cohortes_http.test.ts` (bloque B03) | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| B04 | `backend-node/tests/planning/B01-B05_cohortes_http.test.ts` (bloque B04), `matriz-B01-B06.test.ts` (bloque B04) | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| B05 | `backend-node/tests/planning/b05-reinicio.db.test.ts` (criterios 1 y 2), `B01-B05_cohortes_http.test.ts` (bloque B05), `matriz-B01-B06.test.ts` (bloque B05) | PASS (PENDIENTE DE CONFIRMAR POR EL USUARIO: definicion en `docs/qa/B05-DEFINICION-REINICIO.md`; corrida 2026-12-05, vitest 2/2, tsc 0; STALE en HEAD) |
| B06 | `backend-node/tests/planning/b06-escenarios.db.test.ts`, `backend-node/tests/planning/b06-escenarios.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| C01 | `backend-node/tests/knowledge/knowledge.test.ts` (bloque C01) | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| C02 | `backend-node/tests/knowledge/C02-acl-antes-de-recuperacion.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| C03 | `backend-node/tests/knowledge/C03-retraccion-reindexacion.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| C04 | `backend-node/tests/knowledge/c04-memoria.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD; corrida 2026-12-05 exit 0) |
| C05 | `backend-node/tests/knowledge/C05-citas-y-abstencion.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| C06 | `backend-node/tests/knowledge/C06-cuota-diaria.test.ts`, `C06-auditoria-borrado.test.ts`, `C06-http.test.ts`, `C06-costo-auditoria.test.ts` | PASS (lote `b2-a3f703c`; costo = tokens x 2 micros, auditoria V1311; corrida 2026-12-05, 6/6; STALE en HEAD) |
| D01 | `backend-node/tests/factory/d01-dag.test.ts`, `scripts/factory/tests/d01-leases-base.test.mts` | PASS (backend lote `b2-a3f703c`; STALE en HEAD; scripts exit 0 2026-12-05) |
| D02 | `backend-node/tests/factory/d02-runner.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| D03 | `scripts/factory/tests/d03-allowlist.test.mts`, `scripts/factory/tests/d03-d05-conexion.test.mts`, `scripts/factory/tests/d03-metricas.test.mts` | PASS (scripts exit 0 2026-12-05) |
| D04 | `backend-node/tests/factory/d04-abortos.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD) |
| D05 | `scripts/factory/tests/d05-secretos.test.mts`, `scripts/factory/tests/d05-licencias.test.mts`, `backend-node/tests/factory/d05-revision-pr.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD; scripts y `licencias.mts --check` exit 0 2026-12-05) |
| D06 | `scripts/factory/tests/d06-aprobacion.test.mts`, `scripts/factory/tests/d06-revision-diff.test.mts`, `backend-node/tests/factory/d06-panel-evidencia.test.ts` | PASS (lote `b2-a3f703c`; STALE en HEAD; scripts exit 0 2026-12-05) |

La presencia de un archivo no prueba por si sola el requisito: cada PASS se verificó por el nombre y las aserciones del test que lo cubre. Las filas G/AI01 siguen sin cambios en esta matriz.

Vigencia: ningún PASS está acreditado en `1baad9f`; todos provienen del lote `b2-a3f703c`, con la salvedad de la corrida puntual de B05/C06 del 2026-12-05. La re-corrida está bloqueada por el checkout compartido (28 rutas sin commit), el disco de `/` con 2,5 GB libres (menor que `MIN_GB=12`) y la ausencia de gitleaks, trufflehog, osv-scanner, CycloneDX CLI y `k6`. `mvn` y JDK 25 sí están disponibles.
