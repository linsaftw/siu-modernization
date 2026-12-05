# Auditoria B01-B06 (semantica fila por fila)

Fecha: 2026-12-05. Alcance: criterio de cada fila de MATRIZ-BCD-B2.md vs test real. Pruebas puras, sin DB salvo indicado.
Nueva prueba: `backend-node/tests/planning/matriz-B01-B06.test.ts` (16 tests, exit 0, con `SIU_TEST_DB_ADMIN_URL` definido). `npx tsc --noEmit` exit 0.

| Fila | Estado real | Test que lo cubre | Evidencia | Defecto |
|---|---|---|---|---|
| B01 import CSV, preview, validacion, errores | PASS (ruta HTTP + DB) | `tests/planning/B01-B05_cohortes_http.test.ts` bloque B01 (3) + `matriz-B01-B06.test.ts` | POST `/cohortes/preview` 200 con filas/hash/retencion sin persistir; CSV invalido => ok false, sin resultado; POST `/cohortes/importar` con errores => 422 `IMPORT_RECHAZADO` y sin snapshot | Ninguno |
| B02 cohortes, denominadores, desconocidos | PARCIAL | `calculo.test.ts` (etiquetado B01, no B02) + nuevo bloque B02 | Denominador = elegibles, UNKNOWN en elegible => NEEDS_DATA, UNKNOWN en no elegible no bloquea | Ninguno. Mal etiquetado en calculo.test.ts |
| B03 tablero as-of/stale, historia, filtros, export | PASS (HTTP + DB) | `tests/planning/B01-B05_cohortes_http.test.ts` bloque B03 (5) | GET `/cohortes/:id/corte?asOf=` devuelve snapshot vigente (no posterior) y 404 `SIN_CORTE` antes del primero; `obsoleto` si corte - fecha > stale_after_days; `/historia?desde&hasta` filtra y valida fechas; export CSV con fuente `=CMD...` neutralizada y sin student_id; K_MINIMO (<5 elegibles) sin porcentaje | Ninguno. Export es agregado, no el tablero completo de `tests/tablero/*` |
| B04 RBAC por ambito, XSS | PASS (HTTP + DB) | `tests/planning/B01-B05_cohortes_http.test.ts` bloque B04 (3) + bloque B04 de `matriz-B01-B06.test.ts` | Sin sesion 401; DOCENTE/ALUMNO 403 en preview, importar, historia, corte y reinicio; ANALISTA permitido; otro tenant 404 en historia y reinicio; XSS escapado en nombre y unidad (test previo) | Ninguno |
| B05 reinicio y hash reproducible | PASS (HTTP + DB) | `tests/planning/B01-B05_cohortes_http.test.ts` bloque B05 (3) | POST `/cohortes/snapshots/:id/reinicio` recalcula desde filas persistidas (V1220 `b_cohort_snapshot`), devuelve el mismo hash en repeticiones y el mismo resultado; hash independiente del orden del CSV; payload alterado => 409 `HASH_DIVERGENTE` | Alcance: reinicio = recalculo desde entrada persistida, no un job de operacion ni reinicio de proceso |
| B06 escenarios con supuestos y sin doble conteo | SIN_TEST | ninguno | `modules/planning` no contiene escenarios ni supuestos | Funcionalidad ausente en backend-node; no se implementa aqui (fuera de alcance minimo) |

## Notas
- `calculo.test.ts` etiqueta como "(B01)" pruebas de B02 y B05: es coincidencia por ID, no cobertura del criterio por si sola.
- Actualizacion 2026-12-05 (implementacion B01-B05): nuevas rutas en `backend-node/src/modules/planning/index.ts` (preview, importar, historia, corte, export.csv, reinicio), repositorio `repositorio_cohorte.ts`, helper `csv/cohorteVista.ts`. Migracion `db/canonico/V1220__planning_cohorte_snapshot.sql` + `db/rollback/U1220__planning_cohorte_snapshot.sql`, entrada en `manifest.sha256.json`.
- Evidencia: `npx tsc --noEmit` exit 0; `SIU_TEST_DB_ADMIN_URL=... npx vitest run tests/planning/B01-B05_cohortes_http.test.ts tests/planning/matriz-B01-B06.test.ts` exit 0, 30 tests passed.
- B02 no se toco en esta ronda (fuera de la lista pedida).
- B06 (escenarios) fuera de alcance de este agente: lo hace el agente de `escenarios/`.
- No se editó `MATRIZ-BCD-B2.md`. No hubo push.
