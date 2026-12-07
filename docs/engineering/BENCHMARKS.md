# Bancos de verificación equivalente

Método y límites de `scripts/perf/bench-verify-equivalente.sh` (mandato §10, gate G4).
Este documento describe **cómo medir**, no un resultado: no hay cifra de mejora vigente sin una corrida
con SHA, entorno y método iguales.

## Qué mide

Microbenches en un mismo HEAD, ejecutados de forma secuencial (nunca Java y Node en paralelo):

| Escenario | Node | Java (oráculo congelado) |
|---|---|---|
| Compilación/tipado | `tsc --noEmit` | `mvn compile` |
| Suite de verificación | `vitest run` | `mvn verify` |
| Arranque hasta `health` | `node dist/main.js` → `/api/demo/v1/health` | `java -jar` → `/actuator/health` |

Cada escenario se mide en estado `cold` (sin cachés de compilación/Vite; `mvn clean`) y `warm`
(cachés ya pobladas), por separado. No se mezclan columnas `cold` y `warm` en una comparación.

## Método

- **Repeticiones:** `SIU_BENCH_REPS` (por defecto 5; el script rechaza valores < 5). Cada repetición
  es una fila en `.artifacts/perf-<RUN_ID>/mediciones.tsv`.
- **Calentamiento:** una ejecución corta no medida por escenario (`SIU_BENCH_WARMUP`, por defecto 1),
  con log en `warmup-*.log`. Se descarta antes de la primera repetición medida.
- **Estadística:** `.artifacts/perf-<RUN_ID>/resumen.tsv` informa n, mediana, mínimo, máximo y rango
  de segundos y de maxRSS por `medicion` × `cache`. La mediana y el rango son la unidad de
  comparación; una repetición aislada no es evidencia.
- **Cronómetro y memoria:** segundos con `date +%s.%N` alrededor del proceso; `maxRSS` de
  `/usr/bin/time -v` para comandos y de `VmHWM` de `/proc/<pid>/status` para arranques.
- **Resultado:** `exit` real del comando; en arranques `exit=0` exige `curl` correcto y HTTP 200,
  con el código HTTP en su propia columna. `tests`/`fallos` se leen del JSON de Vitest o de los XML
  de Surefire/Failsafe; `NA` significa que el scenario no produce esa métrica (o que el parseo falló).
- **Trazabilidad por fila:** SHA corto del repo, fecha UTC ISO-8601, escenario, caché, repetición,
  comando (credenciales redactadas), exit, tests, fallos, segundos, maxRSS y código HTTP.

### Pool y conexiones

- El pool del runner Node se acota con `DB_POOL_MAX` (por defecto 2 por worker) y
  `DB_IDLE_TIMEOUT_MS` (por defecto 1000 ms); Vitest se limita con `--maxWorkers`
  (`SIU_BENCH_VITEST_WORKERS`, por defecto 2). El pool Hikari de Java se acota con
  `SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE` (`SIU_BENCH_JAVA_POOL_MAX`, por defecto 3).
- Entre repeticiones se liberan las conexiones colgadas de las bases aisladas del run
  (`siu_<RUN_ID>_%`) mediante `pg_terminate_backend` sobre la URL admin. Así la repetición
  siguiente no hereda el agotamiento de clientes de la anterior.
- La URL JDBC se arma como `jdbc:postgresql://<host>:<puerto>/<db>`; usuario y clave se pasan en
  `SPRING_DATASOURCE_USERNAME` / `SPRING_DATASOURCE_PASSWORD`. Nunca se incrusta `user:pass@`
  delante del host: eso produce `UnknownHostException` en el driver Java.

## Cómo ejecutar

Sin Docker ni suites fuera de este script:

```bash
scripts/perf/bench-verify-equivalente.sh all
```

El script toma el **lock pesado único** al arrancar. `SIU_HEAVY_LOCK` es la única ruta inyectable;
si no se define, el default es `<git-common-dir>/siu-heavy.lock` (o `.artifacts/heavy.lock` si no hay
git-common-dir), igual que `dev.sh`, `Makefile`, `scripts/db/test-db.sh` y
`scripts/db/upgrade-historico-test.sh`. `SIU_HEAVY_LOCK_TIMEOUT` (5 s por defecto) acota la espera:
sin lock se falla cerrado con **exit 76**, sin borrar nada.

Un solo owner pesado a la vez. **No envolver los scripts de perf con un `flock` externo**: eso abriría
un segundo descriptor de lock y podría invertir el orden de adquisición. Si un owner ya tiene el lock
(por ejemplo, un lote de `dev.sh`), exportar `DEV_HEAVY_HELD=1`: la toma de lock es reentrante y no
intenta adquirirlo otra vez. `scripts/diff/nodo.sh` **recibe** el lock externo y nunca toma uno propio
por el mismo motivo. Las comparaciones se ejecutan secuencialmente, nunca Java y Node en paralelo.

Variables (todas opcionales, sintéticas; no usar credenciales reales):

- `SIU_BENCH_PG_URL` (URL admin de PostgreSQL 17), `SIU_BENCH_PG_USER`,
  `SIU_BENCH_PG_PASSWORD`, `SIU_BENCH_PG_DB`.
- `SIU_BENCH_REPS`, `SIU_BENCH_WARMUP`, `SIU_BENCH_DB_POOL_MAX`,
  `SIU_BENCH_DB_IDLE_TIMEOUT_MS`, `SIU_BENCH_VITEST_WORKERS`,
  `SIU_BENCH_JAVA_POOL_MAX`, `JAVA25_HOME`, `RUN_ID`.
- `SIU_HEAVY_LOCK`, `SIU_HEAVY_LOCK_TIMEOUT`, `DEV_HEAVY_HELD` (lock unificado; sin `flock` externo).
- Argumento posicional: `node`, `java` o `all`.

La corrida completa (compilaciones, suites y arranques) es parte del lote pesado: no se ejecuta
por edición. La verificación de edición es `bash -n` y `shellcheck`.

## Condición de comparabilidad

Dos mediciones solo se comparan si coinciden **todos**:

1. Mismo host, CPU/carga y PostgreSQL 17 compartido; mismo `SIU_BENCH_PG_URL`.
2. Mismo fixture sintético (semilla 2027) y mismas migraciones aplicadas; checkout limpio en el SHA
   informado por cada fila (`dirty` se informa al final de la corrida y debe ser 0).
3. Mismo endpoint y ruta de health, mismas credenciales sintéticas y mismos puertos.
4. Mismo `DB_POOL_MAX`, `DB_IDLE_TIMEOUT_MS`, `SIU_BENCH_VITEST_WORKERS` y
   `SIU_BENCH_JAVA_POOL_MAX`.
5. Mismo método: número de repeticiones, calentamiento y columna `cache` (cold con cold, warm con
   warm), ejecución secuencial, sin otras cargas simultáneas.
6. Misma cobertura de suite. Vitest y Maven **no** son suites equivalentes: difieren en casos,
   frameworks y cobertura. Sus tiempos absolutos no son intercambiables; solo se comparan
   reposiciones del **mismo** comando en el mismo escenario (por ejemplo Node antes/después de un
   cambio, o Java antes/después de otro).

Si falta alguna condición, la comparación se marca `NO COMPARABLE` y se repite en entorno común.
Si los rangos se solapan, no se concluye mejora: se aumenta `SIU_BENCH_REPS` o se investiga la
varianza.

## Limitaciones

- Es un microbench de comandos de verificación y arranque: **no** acredita carga sostenida, RPS,
  p50/p95 ni errores bajo 10/100/500 VU. Para eso hace falta un stress/soak controlado y separado.
- `maxRSS` es pico por proceso, no PSS ni consumo de cgroup; no suma procesos hijos ni memoria del
  sistema.
- `cold` incluye descarga/compilación y depende del estado de cachés compartidas; `warm` mide con
  cachés ya calientes. Ninguno representa el tiempo de verificación de un lote concurrente.
- Los escenarios Java y Node no cubren lo mismo (oráculo Java congelado vs port Node activo): la
  diferencia de tiempo entre suites **no** demuestra ventaja de un runtime.
- `-50%` de RAM y de tiempo de verificación es un **objetivo del mandato**, no un resultado. No se
  afirma sin baseline medido en el mismo SHA/entorno, con mediana y rango que no se solapen y sin
  degradación significativa de latencias o errores. Sin medición, el estado es `NO DEMOSTRADO`.

## Registro

Cada corrida conserva en `.artifacts/perf-<RUN_ID>/`: `mediciones.tsv`, `resumen.tsv`, logs por
repetición (`*-cold-<rep>.log`, `*-warm-<rep>.log`), logs de build/package, warmups y los JSON/XML
de tests. No se comitean artefactos; se citan por `RUN_ID`, SHA y fecha.
