# Plan QA A (slot 46): diferenciales Java-oraculo vs Node, DB upgrade, concurrencia y contratos

Estado: tests ESCRITOS, NO EJECUTADOS. No hubo `npm install`, compilacion, Docker, Maven ni PostgreSQL
en esta sesion. Ningun resultado de este documento es verde. Veredicto actual: sin evidencia.

Alcance: diseño y codigo de prueba. No se modifico implementacion (`backend-node/src`, `backend/src/main`),
ni `main.ts`, `package.json` ni lockfiles.

## 1. Artefactos

| Archivo | Proposito | Estado |
|---|---|---|
| `scripts/diff/lib/routes.ts` | Parser estricto de `docs/node/routes.tsv` (valida encabezado y 12 columnas) e instanciacion de `{param}` sin inventar ids | escrito, sin ejecutar |
| `scripts/diff/normalize.ts` | Normalizacion minima y comparacion estricta de respuestas | escrito, sin ejecutar |
| `scripts/diff/diff-routes.ts` | Runner: cada ruta concreta del inventario contra oraculo y Node con sesion y CSRF propios | escrito, sin ejecutar |
| `scripts/diff/diff-routes.sh` | Wrapper: exige variables, evidencia inmutable en `.artifacts/<run-id>/diff/`, sha256 | escrito, sin ejecutar |
| `scripts/diff/g03-concurrencia.ts` | G03: 100 peticiones simultaneas sobre el ultimo cupo, criterios de cupo y latencias | escrito, sin ejecutar |
| `scripts/diff/cases/normalize.test.ts` | Tests offline (node:test) del normalizador y parser | escrito, sin ejecutar |
| `scripts/diff/cases/contratos.test.ts` | CSRF, 401, decimales en string, UTC con Z | escrito, sin ejecutar |
| `scripts/diff/fixtures/params.json`, `bodies.json` | Valores sinteticos de parametros y cuerpos | parcial (ver seccion 5) |
| `scripts/db/upgrade-restore-test.sh` | Preflight de solo lectura, backup, restore a base dedicada, comparacion de esquema y conteos, preflight idempotente | escrito, sin ejecutar |

Ejecucion prevista (cuando haya base sintetica autorizada; ninguna se corrio aqui):

```
node --test scripts/diff/cases/normalize.test.ts
SIU_QA_NODE=... SIU_QA_CREDENCIALES=... [SIU_QA_ORACLE=...] node --test scripts/diff/cases/contratos.test.ts
SIU_QA_ORACLE=... SIU_QA_NODE=... SIU_QA_CREDENCIALES=... scripts/diff/diff-routes.sh <run-id>
SIU_QA_NODE=... SIU_QA_G03_USUARIOS=... SIU_QA_G03_OFERTA=... node scripts/diff/g03-concurrencia.ts --repeticiones 3 --salida <dir>
SIU_QA_SINTETICO=1 SIU_DB_URL=... SIU_REF_DB_URL=... SIU_QA_SCRATCH_DB_URL=... SIU_QA_TABLAS="..." scripts/db/upgrade-restore-test.sh <run-id>
```

Nota de ejecucion: los `.ts` usan type stripping nativo de Node 26 (sin paso de compilacion). Si el runtime
local no lo soporta, el fallo es de entorno y no cuenta como resultado de prueba.

## 2. Diferencial por ruta (`diff-routes`)

- Fuente de casos: `docs/node/routes.tsv`, 181 filas; se usan las filas con verbo concreto. La fila `ANY /guarani/rest/**`
  se trata aparte (fallback 501 del oraculo: es GAP, no PASS).
- Perfiles: rutas con `auth` que empieza por "publica" se llaman anonimas; el resto usa perfil `alumno` sintetico.
  Limitacion: rol docente/admin/tenant no se prueba todavia; se requiere una fila de credencial por perfil (ver seccion 6).
- Cada destino (oraculo, Node) tiene su propia sesion y su propio CSRF; no se comparten cookies entre stacks.
- Comparacion: status, content-type, cabeceras `location`, `www-authenticate`, `cache-control`, `idempotent-replayed`,
  `set-cookie` (solo forma), y cuerpo JSON con claves ordenadas.
- Resultados: `pass`, `diff`, `gap` (501 en cualquier lado), `sin_fixture`. Exit 0 solo si todas las rutas son `pass`.

### Normalizacion: que se cambia y por que

| Campo | Regla | Motivo |
|---|---|---|
| `id` | se reemplaza por `<ID>` | secuencia o UUID del servidor |
| `creadoEn`, `actualizadoEn`, `emitidoEn`, `timestamp` | `<INSTANTE>` solo si el valor es ISO con zona | reloj del servidor; texto no ISO sigue siendo diferencia |
| `numeroRecibo` | `<RECIBO>` si tiene forma de recibo | secuencia; se compara formato |
| `set-cookie` | valor a `<TOKEN>`, atributos comparados | valor de sesion |
| `date`, `x-request-id`, `etag` | `<clave>` | reloj, correlacion, version |

No se normaliza: status, content-type, `location`, `www-authenticate`, `idempotent-replayed`, nombres de campos, tipos
JSON, montos (deben ser string en ambos lados), orden de arrays. Un cambio de tipo en un monto es DIFERENCIA.

## 3. Concurrencia G03 (`g03-concurrencia`)

- 100 usuarios sinteticos distintos, 100 peticiones simultaneas a `POST /api/demo/v1/inscripcion/solicitudes` con
  `Idempotency-Key` distinta por peticion (no es la prueba de misma clave; esa esta en `cienHilosConLaMismaClaveDevuelvenUnaSolaSolicitud`, pendiente).
- Criterios: exactamente 1 `201 CONFIRMADA`, `sobreventa = confirmadas > 1` debe ser falso, 99 `202` (espera), sin otros estados.
- Repeticiones > 1 exigen `SIU_QA_G03_RESET` (restaurar snapshot entre corridas). Sin el, el script no corre varias repeticiones.
- Latencias p50/p95/p99 reportadas. El umbral NO se fija aqui. Propuesta del mandato (p95 <= baseline+10% en 10/100/500 VU) requiere
  un bench separado; este script solo cubre el criterio de cupo.
- Pendiente de verificar: el contrato de espera (202) y el cuerpo exacto de `InscripcionRespuesta`. Ver seccion 5.

## 4. Upgrade / restore (`scripts/db/upgrade-restore-test.sh`)

Secuencia: preflight de solo lectura (exit 3 = decision humana, corta sin reparar) -> `pg_dump -Fc` de la origen ->
`pg_restore --exit-on-error` en base de prueba vacia y distinta de la origen -> comparacion de esquema (`diff` de `pg_dump --schema-only`)
y conteos de tablas listadas en `SIU_QA_TABLAS` -> dos preflight sobre la restaurada con salida identica.

Lo que este script NO prueba todavia:
- Migracion real V204/V402/V601/V602 (repair). El script solo diagnostica; la reparacion forward-only no esta escrita.
- Rollback con `db/rollback/U*.sql`. No hay paso que lo ejecute.
- Datos/PK/constraints preservados fila a fila: solo conteos y esquema.
- Snapshots historicos por version: el script toma una base ya clonada por el operador.

## 5. Puntos abiertos y NO verificado

1. **Cuerpo de `POST /inscripcion/solicitudes`**: `routes.tsv` dice `dto_entrada = -`. El cuerpo se tomo de
   `InscripcionApiTest.java` (`{"ofertaId":"OF-..."}`) y el encabezado `Idempotency-Key` del mismo test. El fixture de
   `bodies.json` usa un oferta sintetica inventada (`OF-QA-DIFF-1`): ninguna oferta real de fixtures fue verificada.
   Antes de correr, hay que confirmar la oferta existente en las fixtures sinteticas.
2. **Cuerpos de las demas mutaciones**: `bodies.json` solo tiene 2 entradas. `diff-routes` marca `sin_fixture` para
   cualquier POST/PUT sin cuerpo, por lo que el diferencial NO cubre las ~57 mutaciones. Esto es intencional (no se inventan DTO).
3. **Parametros de ruta**: `params.json` usa `"1"`. Hay que confirmar que existen en la base sintetica; si no, el
   resultado es `diff` por 404 en ambos lados, que es igualdad y NO prueba funcionalidad.
4. **Espera 202 y "99 espera"**: el mandato dice "99 espera (si contrato especifico)". No se confirmo en `routes.tsv`
   que la lista de espera responda 202 en ese flujo. El test solo cuenta lo que devuelve el servidor y deja el criterio explicito.
5. **Credenciales**: `SIU_QA_CREDENCIALES` y `SIU_QA_G03_USUARIOS` son archivos externos sinteticos. No se versionan.
   Los valores en `bodies.json` (`SYN-QA-CLAVE-NO-REAL`) son marcadores y deben coincidir con la semilla 2027 o se reemplazan.
6. **Perfiles docente/admin/tenant**: no hay prueba de RBAC por rol en el diferencial. Pendiente.
7. **Paridad Toba y multiversion**: fuera de este slot (slots 32 y 46 cubren contratos; la matriz Toba no se reejecuto).
8. **Cobertura de 40 tests Java de inscripcion**: el mapa (`docs/node/test-map-inscripcion.md`) indica 8 portados; estos
   tests no reemplazan los 32 pendientes (cancelacion, recibos, auditoria, contrato OpenAPI, login real).
9. **Java oraculo**: el oraculo debe estar arriba con la misma base sintetica. No se levanto. Sin oraculo, los
   tests de contrato solo comparan contra la expectativa escrita (403/401), no contra Java.

## 6. Contratos transversales (`cases/contratos.test.ts`)

| Caso | Expectativa | Fuente de la expectativa |
|---|---|---|
| 401 sin sesion en ruta protegida | 401 y mismo `www-authenticate` que oraculo si esta configurado | CLAUDE.md (sesion expirada = 401), `d70d7e5` |
| 401 con cookie invalida | 401 | idem |
| POST sin CSRF | 403 y status igual al oraculo | Spring Security CSRF por defecto; `ConfiguracionAcceso` (`csrf(withDefaults)`) |
| POST con CSRF de otra sesion | 403 | idem |
| Monto en string escala fija `^-?\d+\.\d{2}$` | sin `number` para campos monto/importe/total/precio | mandato (decimales, DECIMAL PostgreSQL) |
| Fechas ISO con `Z` | toda fecha de respuesta termina en Z | mandato (UTC, TZ America/Argentina/Buenos_Aires) |

Limitaciones: el test de decimales requiere una oferta/orden sintetica valida y el perfil `alumno`. El de UTC solo
inspecciona campos con nombres `creadoEn|actualizadoEn|emitidoEn`; otros nombres de fecha no se cubren.

## 7. Lo que NO se verifico (lista explicita)

- Ninguna prueba se ejecuto. Ningun exit code existe todavia.
- No se midio latencia ni throughput.
- No se corrio el oraculo Java ni Node.
- No se probo migracion, rollback ni restore real.
- No se confirmo que `bodies.json` y `params.json` coincidan con las fixtures sinteticas reales.
- No se verifico el contrato de espera 202 ni el cuerpo de `InscripcionRespuesta` contra OpenAPI.
- Los archivos `.ts` no fueron tipados ni compilados (`tsc` no se corrio, por regla de worker).

## 8. Siguiente paso

Con base sintetica autorizada: (a) confirmar fixtures (seccion 5 puntos 1-3); (b) correr `cases/normalize.test.ts` (offline, primero);
(c) correr `contratos.test.ts` contra Node; (d) diferencial contra oraculo con `diff-routes.sh`; (e) G03 x3 con reset;
(f) upgrade-restore-test sobre snapshot v1100. Cada resultado va con run-id, SHA y exit real. Sin evidencia no hay PASS.
