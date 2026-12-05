# Auditoria fila por fila C01–C06 (matriz B2)

Fecha: 2026-12-05. Alcance: `backend-node/src/modules/knowledge` y `backend-node/tests/knowledge`. `MATRIZ-BCD-B2.md` no se modifica. C04 queda fuera (ya cubierto por `c04-memoria.test.ts`, 7/7).

Comandos ejecutados (exit real):
- `SIU_TEST_DB_ADMIN_URL=postgres://siu_test:siu_test_local@127.0.0.1:55432/postgres npx vitest run tests/knowledge/C02-acl-antes-de-recuperacion.test.ts tests/knowledge/C03-retraccion-reindexacion.test.ts tests/knowledge/C05-citas-y-abstencion.test.ts tests/knowledge/C06-cuota-diaria.test.ts` → exit 0, 4 archivos, 18 tests passed.
- `npx tsc --noEmit` (backend-node) → exit 0.

Nota de nombres: el test E2E `C0N: ...` no prueba el criterio de la fila (solo navegacion y axe). Los tests `knowledge.test.ts` con etiqueta de otro ID (C02 edicion comun, C03 ACL, C04 claims, C06 cuota) no se usan como evidencia de la fila que nombran.

| Fila | Criterio | Test que prueba el criterio | Veredicto | Defectos de producto |
|---|---|---|---|---|
| C01 | Corpus sintetico, fuentes citables, licencias | `knowledge.test.ts:76` (bloque C01): canonical DOI, dedupe, conflicto de metadata, texto solo con licencia abierta, retractada, SSRF, retry acotado. Prueba el criterio, en memoria. No aparece `passed` en `resumen.json`. | PRUEBA EL CRITERIO (unit en memoria). Sin evidencia de lote. No se escribio archivo nuevo. | Ninguno encontrado. |
| C02 | ACL antes de retrieval y cache | Antes: `knowledge.test.ts:138` era C02 pero trata ediciones comunes (coincidencia por ID); el ACL estaba en `:169` con etiqueta C03. Nuevo: `tests/knowledge/C02-acl-antes-de-recuperacion.test.ts`, 7 tests PASS: sin membresia no hay recuperacion ni lectura de cache; tenant cruzado (`TENANT_CRUZADO` aunque el almacen ignore el tenant); scope invalido; PRIVATE; revocacion sin servir cache. | SOLO POR ID antes; AHORA PRUEBA EL CRITERIO (7/7). | Ninguno. |
| C03 | Retraccion y reindexacion | Antes: `:76` (retract como flag de metadata) y `:331` (filtro de retractada, etiquetado C05, sin reindexar). Nuevo: `tests/knowledge/C03-retraccion-reindexacion.test.ts`, 2 tests PASS sobre PostgreSQL real: aporte aprobado aparece tras reindexar (epoch), cache hit con mismo epoch, retractado desaparece aunque hubiera cache, y no se puede revisar ni retractar dos veces. | SOLO POR ID antes; AHORA PRUEBA EL CRITERIO (2/2, DB real). | Ninguno en ruta de produccion (`index.ts` usa `repo.retractar`, que sube epoch). Latente, no corregido: `memoria/aportes.ts` `retractarAporte` (funcion pura, sin uso en runtime) no sube el epoch; su comentario delega en el llamador. |
| C05 | Citas y abstencion | `knowledge.test.ts:237` (etiquetado C04) prueba citas resolubles y abstencion. Nuevo: `tests/knowledge/C05-citas-y-abstencion.test.ts`, 5 tests PASS: pregunta respondible con citas exactas (ref y doi); sin fragmentos no llama al proveedor; pregunta sin relacion abstiene; claim inventado se descarta y no aparece en la salida; claim sin citas o con fuente retractada no se muestra. | PRUEBA EL CRITERIO (antes por contenido, ahora con archivo propio 5/5). | Ninguno. |
| C06 | Cuotas, costos, auditoria, borrado | `knowledge.test.ts:345` (etiquetado C06) prueba cuota en memoria, leases y cancelacion. Nuevo: `tests/knowledge/C06-cuota-diaria.test.ts`, 4 tests PASS sobre PostgreSQL real: agotar llamadas sin consumir, agotar tokens, 20 concurrentes con cupo 5 conceden exactamente 5, cuota por tenant y dia. | CUOTA: PRUEBA EL CRITERIO (4/4, DB real). AUDITORIA Y BORRADO: IMPLEMENTADOS Y PROBADOS (7/7, PostgreSQL real, `tests/knowledge/C06-auditoria-borrado.test.ts`): kn_audit append-only (V1310), registro con hash de actor y tokens/costo, borrado con anonimizacion y epoch. | Antes: no habia auditoria de consultas ni borrado. Ahora conectado: consulta, aporte y revision se auditan por HTTP y el borrado esta registrado en el servidor real (`C06-http.test.ts`, 6/6). Costo aun 0 (proveedor sin tarifa). `kn_job.kind` admite `PURGE` en V1300 pero ningun codigo lo usa. |

## Hallazgos de producto
- Ningun defecto de produccion revelado por los tests nuevos. Los 18 pasan contra el codigo actual sin cambios en `src/`.
- C06 auditoria y borrado CONECTADO: `pluginAuditoriaBorrado` registrado en `platform/http/server.ts` (POST `/api/demo/v1/knowledge/borrado-sujeto`; propio sujeto por defecto, borrar a otro exige rol ADMIN, 403 si no). Las rutas de consulta (`search`, `answers`), aporte (`contributions`), revision y retractacion llaman a `registrarOperacion` en OK y DENEGADA (actor hasheado, tokens estimados, sin contenido). Prueba E2E por HTTP real: `tests/knowledge/C06-http.test.ts` (6 tests: consulta auditada, denegada auditada, aporte + borrado elimina aportes y anonimiza auditoria, 401 sin sesion, 403 sin CSRF, 403 borrar a otro sin ADMIN, ADMIN borra a otro).
- Costo: `costMicros` queda en 0 porque el proveedor (`provider/proveedor.ts`) aun no reporta precio. Pendiente: medir costo real cuando exista proveedor ARK con tarifa.
- Gaps conocidos: `sources`, `editions`, `memberships/revoke` no se auditan (no estaban en el criterio C06).
- Verificacion: `npx tsc --noEmit -p .` exit 0; `SIU_TEST_DB_ADMIN_URL=... npx vitest run tests/knowledge` 9/9 archivos, 76/76 tests (ver resumen de corrida). `tests/knowledge/rutas.test.ts` recibio un ramo en su fake para aceptar `INSERT INTO kn_audit`.
- C03 latente CORREGIDO: `retractarAporte` (`memoria/aportes.ts`) recibe `subirEpoch` y lo llama tras persistir. Prueba de regresion en `C06-auditoria-borrado.test.ts` (epoch 0 a 1, conflicto no sube).

## Pendiente para el responsable de la matriz
- Elegir la fila C06 "auditoria y borrado" como implementacion nueva (no como test) o recortar su criterio.
- Los tests nuevos no estan en `resumen.json` ni en un lote `verify-batch`; las filas siguen sin "passed" en el lote hasta que se corran por el gate.

## Cierre C06 (2026-12-05): costo, auditoria y decision PURGE

Evidencia: `tsc --noEmit` exit 0; `npx vitest run tests/knowledge tests/planning` exit 0 (17 archivos, 146/146). Test nuevo: `backend-node/tests/knowledge/C06-costo-auditoria.test.ts` (6, PostgreSQL real y HTTP real).

- Costo: `auditoria/costo.ts` deriva el costo de los tokens estimados (`ceil(caracteres/4)`, la misma estimacion de cuota) con tarifa documentada `TARIFA_MICROS_POR_TOKEN = 2`. Ya no es 0 fijo. Es una estimacion de referencia, no un precio contratado; se reemplaza cuando haya tarifa real del proveedor.
- Auditoria: `FUENTE_REGISTRAR` (`POST /sources`), `EDICION_REGISTRAR` (`POST /editions`) y `MEMBRESIA_REVOCAR` (`POST /memberships/revoke`) registran OK, DENEGADA o ERROR. El actor y el sujeto van como hash SHA-256 de tenant + miembro. No se guarda texto, DOI, titulo ni member_id en claro. Requiere V1311 (`db/canonico/V1311__knowledge_auditoria_operaciones.sql`, con `U1311` en `db/rollback/`), que amplia el CHECK de `kn_audit.operation`.
- PURGE: decision = no implementar. `kn_job.kind = 'PURGE'` queda en V1300 (migracion ya aplicada, no se reescribe) pero ningun codigo lo encola. El borrado de sujeto (`borrado/supresion.ts`) es sincrono, en una sola transaccion:
  - Se borran fisicamente: revisiones y aportes del sujeto (`kn_review`, `kn_contribution`) y sus membresias (`kn_membership`).
  - Se anonimiza a `ANON` en `kn_audit`: `actor_hash` y `subject_hash` del sujeto. Las filas de auditoria no se borran (append-only, V1310).
  - Queda una fila `BORRADO_SUJETO` con `ANON` en ambos hashes.
  - Se conservan sin cambios las fuentes y citas (`kn_source`, `kn_claim_citation`): son publicas y no se derivan del sujeto. Los embeddings no existen en V1300/V1310.
  - Se sube el ACL epoch para invalidar cache de recuperacion.
- Respaldo del test: el caso (3) de `C06-costo-auditoria.test.ts` comprueba que el borrado no crea jobs PURGE, que no quedan hashes del sujeto en `kn_audit` y que la fila de borrado tiene `ANON`.
