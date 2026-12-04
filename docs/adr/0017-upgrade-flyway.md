# ADR 0017: upgrade de una DB existente con migraciones Flyway fuera de orden

Estado: validada en PostgreSQL 17.11 de pruebas con datos sinteticos (2026-12-04). Harness
`scripts/db/upgrade-qa-v601.mjs`, RUN_ID `upg601-r20261204164142`, veredicto `SIN_PERDIDA`, exit 0.
Resultados: araucano 3/12/60/5 filas antes = despues = restaurado post = tras rollback U1501 = V1500 sobre
vieja; control destructivo V601/V602 del repo deja 0 filas araucano; rollback viejo U602+U601 tambien
deja 0. Evidencia y numeros en `docs/qa/UPGRADE-V601-2026-12-04.md`. Sin Java/Maven: la prueba Java y el
migrado Flyway completo no se corrieron. Contra base real: no ejecutada.

## Contexto

Hallazgo registrado en `docs/DELIVERY.md` (pasada check7): una base que ya tiene aplicada
`V1100__tickets_pipeline` no arranca tras el upgrade al codigo actual. Flyway rechaza
`V204`, `V402`, `V601` y `V602` como "resolved migration not applied" porque son versiones
menores que la mayor aplicada y no figuran en `flyway_schema_history`.

Causa: esas cuatro migraciones se agregaron al repo despues de que otra rama ya habia
publicado `V1100`. En un checkout limpio Flyway las aplica en orden y no hay conflicto.
En una DB que vio `V1100` sin ellas, el historial queda con un hueco.

Hechos verificados en el repo:

- `V204`: `ALTER TABLE catalogo_comision ADD COLUMN docente_usuario` e indice. No destructiva.
- `V402`: crea `inscripcion_carrera` con datos sinteticos, agrega `carrera_id`, crea
  `inscripcion_secuencia_recibo`, hace backfill `UPDATE` de `inscripcion_recibo.numero_recibo`
  y agrega `UNIQUE (institucion_id, numero_recibo)`. Puede fallar si el backfill produce duplicados.
- `V601`: **destructiva**. `DELETE FROM araucano_exportacion` (todas las filas) y
  `DELETE FROM araucano_fuente_registro WHERE origen = 'SINTETICO'`. Agrega `institucion NOT NULL`.
- `V602`: **destructiva**. `DELETE` de `araucano_exportacion`, `araucano_fuente_registro`,
  `araucano_titulo` y `araucano_institucion` (todas las filas). Cambia las PK a `(institucion, codigo)`.
- `V1100` no referencia objetos de las cuatro. Ninguna migracion posterior a `V1100` existe.
- Las cuatro no contienen `BEGIN`/`COMMIT`. Se pueden ejecutar envueltas en una transaccion externa.
- Ninguna tiene rollback `U204`/`U402`/`U601`/`U602` en `db/rollback/` con el mismo criterio que el resto
  (`V402` menciona `U402`, que no existe en la carpeta). Ver riesgos.

## Opciones evaluadas

1. `spring.flyway.out-of-order=true` (o `flyway.outOfOrder`) de forma general. **Rechazada.**
   Cambia la semantica de orden para todo despliegue futuro y permitiria que una migracion nueva
   con version baja se aplique sobre datos ya transformados sin aviso. Tambien aplicaria
   cualquier pendiente, no solo las cuatro conocidas.
2. Renumerar `V204`, `V402`, `V601`, `V602` por encima de `V1100`. **Rechazada.**
   Edita migraciones ya publicadas: cambia checksum y nombre, y rompe cualquier DB que las aplico.
3. `flyway repair`. **Insuficiente.** Solo elimina filas fallidas y realinea checksums de filas
   existentes. No agrega filas para migraciones que nunca corrieron. Ademas, insertar la fila sin
   correr el SQL mentiria sobre el esquema.
4. `ignoreMigrationPatterns=*:ignored`. **Rechazada.** Oculta el problema: el esquema del modulo
   `inscripcion`, `araucano` y `catalogo` quedaria sin las columnas que el codigo usa.
5. Volumen nuevo (`make demo` desde volumen limpio). Valido para la demo, no para una base con datos.
6. **Elegida: reparacion dirigida, una vez por base, con verificacion previa y backup.**
   - Preflight de solo lectura (`scripts/db/upgrade-preflight.sh`): lista historial, detecta faltantes
     bajo la mayor version aplicada, verifica que los objetos que crea cada faltante todavia no
     existan, cuenta filas que las migraciones destructivas van a borrar, e imprime el plan.
   - Backup previo (`pg_dump -Fc`).
   - Aplicar cada faltante con su SQL, en orden de version, cada uno en su propia transaccion
     (`psql -1 -v ON_ERROR_STOP=1 -f`).
   - Insertar la fila de `flyway_schema_history` copiada de una base de referencia migrada
     limpia con el mismo release (mismos checksum, description, script, type). Nunca calcular el
     checksum a mano.
   - Validacion real: el arranque de la app ejecuta `validate` (default de Spring Boot). Un checksum
     incorrecto falla ahi, y el rollback es restaurar el backup.

## Decision

Se adopta la opcion 6. Reglas:

- El script de preflight es solo lectura: abre la sesion con `default_transaction_read_only=on`.
- Si un faltante tiene objetos ya presentes (aplicacion parcial), el preflight sale con codigo 3 y
  no genera plan. Requiere revision humana.
- Si existen filas en `araucano_institucion`, `araucano_titulo`, `araucano_exportacion` o
  `araucano_fuente_registro`, V601/V602 NO se ejecutan tal cual: su DELETE borraria esas filas. El preflight
  arma el plan de preservacion (ver siguiente seccion) solo si `SIU_TENANT_DEFAULT` (o `--tenant`) es un
  tenant valido `^[A-Za-z0-9-]{1,32}$` y faltan V601 y V602 juntas. En cualquier otro caso sale con codigo 3.
- El DELETE de V601/V602 nunca se ejecuta sobre filas existentes. Los archivos V601/V602 no se editan
  (son la fuente de verdad para bases limpias, donde no hay filas que preservar).

## Preservacion de filas araucano

Archivo: `scripts/db/v601-v602-preservando.sql`. Rollback: `scripts/db/v601-v602-preservando-U.sql`.

- Llega al mismo esquema final que V601+V602: mismas columnas, orden, constraints y nombres. Las filas
  existentes pasan a `institucion = <tenant>` por backfill, en lugar de borrarse.
- Precondicion: `SET siu.tenant = '<tenant>'` en la sesion. Lo fija el llamador (psql `-c` o JDBC).
- Guardas: tenant valido; ninguna columna `institucion` previa (si existe, es aplicacion parcial y el script aborta).
- Verificacion dentro de la transaccion: conteos de las cuatro tablas iguales antes y despues, y ninguna fila
  fuera del tenant. Si algo no coincide, `RAISE EXCEPTION` y rollback completo.
- Se ejecuta con `psql -1` (una transaccion). Despues se insertan las dos filas de `flyway_schema_history`
  copiadas de la referencia, igual que en el resto del procedimiento.
- Rollback (`-U`): vuelve al esquema previo a V601/V602 conservando las filas. Aborta si hay mas de una
  institucion, porque el esquema previo tiene PK globales. Quita las filas 601/602 del historial.

Validacion (PostgreSQL 17 de pruebas, 2026-12-04):

- Base V1..V600 + filas sinteticas en las cuatro tablas. Tras el script: conteos iguales (2/2/3/2), todas las
  filas con `institucion = SINT-UPG`, y `pg_dump --schema-only` idéntico al de una base que aplico V601/V602 originales (diff de 0 lineas).
- Segunda aplicacion: falla con "aplicacion parcial". Tenant invalido o ausente: falla.
- Rollback `-U`: `pg_dump --schema-only` idéntico al de V1..V600 (diff de 0 lineas), filas intactas.
- Preflight extendido: sin tenant sale con 3; con tenant imprime el plan preservando y los inserts de historial.
- `upgrade-restore-test.sh` con `SIU_QA_TENANT` y `SIU_QA_SEMBRAR_ARAUCANO=1`: rc=0, conteos iguales en la restaurada.
- Pendiente: los checksums del historial vienen de la base de referencia (Flyway real). No se verifico con Flyway en esta sesion.
- No se agrega ninguna migracion V1500+. El esquema que falta ya existe en las cuatro migraciones
  actuales; no hace falta una migracion forward. Si el preflight encuentra otra diferencia, se
  documenta aqui y se decide caso por caso.
- No se usa `outOfOrder` en ninguna configuracion del repo.

## Procedimiento (operador)

1. Parar la app contra la base. No dejar escrituras en curso.
2. Backup: `pg_dump -Fc -f <ruta>/siu-pre-upgrade-$(date +%Y%m%d%H%M).dump "$SIU_DB_URL"`.
   Verificar el backup con `pg_restore --list <ruta>/....dump` antes de continuar.
3. Preflight: `SIU_DB_URL=... SIU_TENANT_DEFAULT=<tenant> scripts/db/upgrade-preflight.sh --reference-url "$SIU_REF_DB_URL"`.
   - exit 0: el plan impreso se ejecuta tal cual. Si hay filas araucano, el plan usa el script de preservacion.
   - exit 2: historial con filas fallidas. Usar `flyway repair` del release actual y repetir.
   - exit 3: decision humana (aplicacion parcial, o filas araucano sin tenant valido). Detener.
4. Ejecutar los pasos del plan en el orden impreso. Cada `psql -1` es atomico.
5. Arrancar la app. El `validate` de Spring Boot debe pasar. Confirmar que una segunda arrancada no
   ejecuta migraciones.
6. Rollback: si cualquier paso falla, restaurar el backup con `pg_restore --clean --if-exists -d <db>`.
   Los pasos de `psql -1` ya fueron revertidos por la transaccion si fallaron; la restauracion
   cubre fallas posteriores.

## Prueba automatizada

`backend/src/test/java/ar/linsaftw/demo/infra/UpgradeFlywayIntegracionTest.java` (Testcontainers
PostgreSQL 17, no ejecutada):

- Referencia: migra una base limpia y captura checksums por version.
- Siembra: migra una base con las migraciones menos las cuatro (copia filtrada a un directorio temporal).
- Verifica que el migrado completo falla antes de reparar.
- Repara: aplica cada faltante en transaccion e inserta la fila copiada de la referencia.
- Verifica: validate sin pendientes, checksums iguales a la referencia, PK de `araucano_institucion`
  y `araucano_titulo` en `(institucion, codigo)`, filas de `tk_ticket_run` sembradas sobreviven, y
  un segundo migrate ejecuta 0 migraciones.
- Caso `preservaFilasAraucanoAlRepararSinBorrarNada`: siembra filas `araucano_*` y repara V601/V602 con
  `scripts/db/v601-v602-preservando.sql` (no con los archivos V601/V602). Verifica conteos iguales, filas en el
  tenant, PK nuevas y checksums de 601/602 iguales a la referencia. No ejecutado (sin Maven).
- `scripts/db/upgrade-restore-test.sh` paso 6 (con `SIU_QA_TENANT`, `SIU_QA_SEMBRAR_ARAUCANO=1`): aplica el script
  de preservacion sobre la base restaurada de prueba y compara conteos. Ejecutado con rc=0.

## Consecuencias

- Una base que ya corrio `V1100` sin las cuatro se repara una vez, sin cambios de configuracion.
- Las bases que nunca tuvieron el hueco no cambian.
- Hay que mantener la regla de numeracion: una migracion nueva no puede tener version menor que una ya
  publicada en `main`. Revisar en cada PR que agregue migraciones.

## Riesgos y pendientes

- `V601`/`V602` borran datos araucano en su forma original. Con filas existentes se usa la ruta de preservacion
  (tenant obligatorio). Falta decidir el tenant de negocio por base: se pasa por `SIU_TENANT_DEFAULT`, no hay default en el repo.
- No hay rollback `U` verificado para `V204`, `V402`, `V601`, `V602`. El rollback operativo es el backup.
- La prueba no fue ejecutada. Se desconoce si la version de Flyway de Spring Boot 4.0.10 expone
  exactamente las clases y el mensaje usados en la prueba. Verificar al primer `make verify-backend`.
- `inscripcion_recibo` no se siembra en la prueba (requiere DDL de V400 y no se leyo completo).
  El backfill de `V402` queda cubierto solo por el preflight y no por datos sembrados.
