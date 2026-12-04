# Benchmarks

Estado a 2026-12-04, HEAD `37f55df` con cambios sin commit de inscripción y `benchmarks/**`. Corrida válida más reciente: `.artifacts/benchmarks/20261204T035659Z/` (run.sh completo, exit 0).

**G03 real (último cupo, 100 VUs, 1 cupo libre de 30): medido, PASS.** Antes de la corrida la oferta tenía `cupo_ocupado=29/30`. Después: exactamente 1 solicitud `CONFIRMADA` nueva, `cupo_ocupado=30/30`, `lista_espera=99`, 0 sobreventa, 0 respuestas fuera de {201, 202, 409}.
**Lectura 10 / 100 / 500 VUs: medida** en la corrida `20261204T035659Z`, 0 % de fallos HTTP, exit k6 0 en los seis niveles (calentamiento incluido). Nota: el throughput de esta corrida es menor que el de `20261204T032946Z` en las mismas condiciones; no hay repeticiones para dispersión.

## G03 (último cupo) en la corrida `20261204T035659Z`

- Oferta `bench-g03-20261204t035659z` (tenant `INST-SINT-A`): `cupo_total=30`, antes `cupo_ocupado=29` (`g03-last-seat.sh <id> 1 30`), después `30/30`.
- BD tras la corrida: `CONFIRMADA=1`, `lista_espera=99`. Veredicto de `run.sh`: `G03 DB VERDICT: PASS confirmadas=1 cupo_ocupado/cupo_total=30/30 (0 sobreventa)`.
- k6: `accepted(201)=1 waitlisted(202)=99 conflict(409)=0 unexpected=0 replay_mismatch=0`. Exit 0, `thresholds cruzados: ninguno`.
- Latencia del POST de inscripción aislada por tag `scenario:g03` (200 POST: 100 primeros + 100 replay de la misma clave): p50 149.2 ms, p95 270.6 ms, p99 292.0 ms. Medida solo sobre esas peticiones, sin login/CSRF del setup.
- Stack: proyecto `siu-bench`, app `127.0.0.1:18180`, web `127.0.0.1:18188`, límites de login altos (`benchmarks/compose.bench.yml`). Bajado con `down` sin `-v`.

### Corrida fallida `20261204T035153Z` (causa encontrada y corregida)

- G03 `unexpected=100` y 40 % de fallos HTTP (los 200 POST). Veredicto de BD: FAIL, `confirmadas=0`, `cupo_ocupado=29/30`.
- Causa verificada: la clave `Idempotency-Key` era `g03-vu<N>-it<M>`, igual en cada corrida. El volumen `siu-bench-db` conserva claves de corridas anteriores, y el backend responde 422 `clave_con_otro_cuerpo` al reusar una clave con otro `ofertaId`. Reproducido a mano: `POST /inscripcion/solicitudes` con clave `probe-1` → 422; con clave nueva → 201.
- Corrección: `benchmarks/k6/g03-last-seat.js` usa `${OFFERING_ID}-vu<N>-it<M>` (única por oferta y corrida).
- Con esa corrección el POST se comporta bien (201 y 202 según cupo). Esto es un hallazgo de diseño: la unicidad de la clave no incluye el cuerpo ni la oferta; reusar una clave con otro cuerpo devuelve 422 y no se reprocesa. Es el comportamiento esperado por ADR 0003, no un defecto.

### Correcciones de `benchmarks/run.sh` y del fixture

1. `BASE_URL` por defecto `http://127.0.0.1:18180` (antes 18080, no coincidía con el stack `siu-bench`).
2. Fixture G03 `g03-last-seat.sh <id> <libres> [total]`: deja `cupo_total - libres` ocupados antes de la corrida (`BENCH_G03_TOTAL`, por defecto 30).
3. Veredicto de BD: exige `confirmadas == SEATS` y `cupo_ocupado == cupo_total` al final.
4. La latencia del POST sale de `http_req_duration{scenario:g03}`. Para que k6 exporte ese submetric, el script define un threshold trivial `p(99)>0` (no falla nunca).
5. Discrepancia del threshold `http_req_failed` (investigada, no es bug del harness): en el `summary.json` de k6 1.8, `thresholds` es `{"rate<0.01": false}` cuando el threshold NO se cruza. Así en `20261204T035659Z`: `value=0` y `rate<0.01: false`, y el log muestra `✓ 'rate<0.01' rate=0.00%`. `crossed()` lista solo los `true`.
6. Campos k6 1.8 planos (`.med`, `.rate`, `.count`, `"p(95)"`); `.values` no existe en `--summary-export`.
- Alumnos: 100 sintéticos `bench.alumnoNNN` (`benchmarks/fixtures/alumnos-g03.sql`, tenant institución 1, misma clave sintética que `alumno.a`), cada VU usa uno por sesión.
- Latencia de las 500 peticiones HTTP del escenario (incluye 300 de setup: 100 logins + 2 CSRF por cuenta, y 200 POST): p50 124.1 ms, p95 617.8 ms, p99 676.6 ms, 0 % fallos. Medición sobre el mix completo, no solo sobre el POST: no es la latencia de inscripción aislada.
- Recursos: `g03.stats` en la carpeta de la corrida (muestreo de `docker stats`).
- Stack: proyecto `siu-bench`, app `127.0.0.1:18180`, límites de login subidos en `benchmarks/compose.bench.yml`. Bajado al terminar con `down` sin `-v`.

Causas corregidas en esta pasada (la corrida `20261204T025228Z` era NOT_RUN por ellas):
1. Identidad de alumno: `POST /inscripcion/solicitudes` respondía 401 `sin_identidad_alumno`. Ya implementada (`acceso/IdentidadAlumnoSesion`, `inscripcion/ProveedorIdentidadAlumno`); verificado con `alumno.a` → 201.
2. Tenant del fixture G03: la oferta se creaba con `institucion_id='1'`, pero inscripción usa el código de tenant (`INST-SINT-A`). El 404 `oferta_no_encontrada` de la primera corrida (`20261204T032438Z`, G03 `unexpected=100`) venía de ahí. Corregido en `fixtures/g03-last-seat.sh` y en las consultas de `run.sh`.
3. Usuarios: solo existían `alumno.a/b`; ahora se crean 100 alumnos sintéticos idempotentes.

Nota sobre el threshold `http_req_failed` (resuelto): en el `summary.json` de k6 1.8 el booleano de `thresholds` es "cruzado" (`true` = fallo), no "pasa". La lectura `"rate<0.01": false` era pasar, y el log (`✓ rate=0.00%`) coincidía. `run.sh` ahora lista los thresholds cruzados con esa lógica (`crossed()`), y usa `http_req_failed.value` (fracción fallida) y los campos planos de k6 1.8 (`.med`, `.rate`, `.count`) en lugar de `.values`.

## Entorno (medido en la corrida)

- CPU: Intel Core i5-11400H @ 2.70 GHz, 12 CPU lógicas (6 núcleos, 2 hilos por núcleo), L3 12 MiB.
- RAM host: 39885 MB total. Kernel: Linux 7.3.0-11-generic. Docker Server 29.7.2.
- Backend: `siu-demo-backend:local` (Java en el contenedor con `-XX:MaxRAMPercentage=75`). Web: `siu-demo-web:local`.
- PostgreSQL 17.12. k6 `grafana/k6:1.8.3`.
- Límites de contenedor: sin límite de memoria ni CPU (`mem=0 cpus=0`).
- Carga y stack corren en la misma máquina (k6 y el backend comparten CPU). Las cifras son de la máquina de desarrollo, no de un entorno dedicado.
- Stack de bench: proyecto `siu-bench`, app `127.0.0.1:18180`, web `127.0.0.1:18188`, volumen `siu-bench-db`. Límites de login subidos en `benchmarks/compose.bench.yml`. Bajado al terminar sin `-v`; el volumen `siu-bench-db` queda en el host.
- Comandos exactos y salida cruda: `.artifacts/benchmarks/20261204T025228Z/commands.txt` y `run-stdout.txt`.

## Lecturas: `GET` de catálogo y tablero (3 endpoints por iteración, 60 s medidos tras 15 s de calentamiento)

Corrida `20261204T035659Z` (la más reciente, misma máquina y stack de bench, run.sh completo):

| VUs | requests | rps (k6) | p50 | p95 | p99 | fallos HTTP | exit k6 |
|---|---|---|---|---|---|---|---|
| 10 | 227 175 | 3 724 | 1.62 ms | 6.90 ms | 10.32 ms | 0.00 % (0 de 227 175) | 0 |
| 100 | 392 109 | 6 449 | 10.96 ms | 40.54 ms | 68.67 ms | 0.00 % (0 de 392 109) | 0 |
| 500 | 324 948 | 5 312 | 64.69 ms | 259.32 ms | 393.67 ms | 0.00 % (0 de 324 948) | 0 |

Corrida `20261204T032946Z` (anterior, conservada):

| VUs | requests | rps (k6) | p50 | p95 | p99 | fallos HTTP | exit k6 |
|---|---|---|---|---|---|---|---|
| 10 | 181 917 | 2 982 | 2.40 ms | 7.77 ms | 11.00 ms | 0.00 % (0 de 181 917) | 0 |
| 100 | 318 066 | 5 219 | 13.10 ms | 51.92 ms | 87.12 ms | 0.00 % (0 de 318 066) | 0 |
| 500 | 448 704 | 7 340 | 44.47 ms | 187.05 ms | 325.20 ms | 0.00 % (0 de 448 704) | 0 |

Corrida anterior `20261204T025228Z` (conservada):

| VUs | requests | rps (k6) | p50 | p95 | p99 | fallos HTTP | checks |
|---|---|---|---|---|---|---|---|
| 10 | 199 461 | 3 259 | 1.97 ms | 7.52 ms | 11.29 ms | 0.00 % (0 de 199 461) | 100 % |
| 100 | 386 427 | 6 329 | 11.10 ms | 40.94 ms | 68.43 ms | 0.00 % (0 de 386 427) | 100 % |
| 500 | 342 612 | 5 592 | 61.72 ms | 246.32 ms | 374.57 ms | 0.00 % (0 de 342 612) | 100 % |

Fuente: `read-{10,100,500}.summary.json` y `read-{10,100,500}.log` de cada carpeta. La discrepancia del threshold `http_req_failed` de la corrida anterior queda explicada arriba (booleano invertido en el export; el log y `value` coinciden). La variación entre corridas (p95 a 500 VUs: 246 ms vs 187 ms) indica ruido de máquina compartida; no se midió dispersión con varias repeticiones.

Nota: a 500 VUs el throughput cae frente a 100 VUs y la latencia sube ~5 veces. Con k6 y backend en la misma máquina, el cuello puede ser la CPU compartida; no está medido.

Los valores de `rps` y los percentiles vienen del `summary.json` de cada nivel. El `jq` de `benchmarks/run.sh` no imprimió estas líneas (las rutas usan `.values`, que el formato `--summary-export` de k6 1.8 no trae); las cifras de esta tabla se leyeron a mano de esos archivos.

## G03 histórico (corrida `20261204T025228Z`, NOT_RUN: ya superado por la sección de arriba)

- Oferta `bench-g03-20261204t025228z`: `cupo_total=1`, `cupo_ocupado=0` antes y después. `lista_espera=0`. Ninguna solicitud se registró en la base.
- k6: `accepted(201)=0 waitlisted(202)=0 conflict(409)=0 unexpected=100 replay_mismatch=0`. Exit 99 (threshold `g03_unexpected`/`checks` cruzado).
- Causa verificada: `curl` directo con sesión de `alumno.a` devuelve `HTTP 401 {"codigo":"sin_identidad_alumno"}` en `POST /api/demo/v1/inscripcion/solicitudes`. En `backend/src/main/java/ar/linsaftw/demo/inscripcion/InscripcionController.java` (líneas 109-115), `identidad(auth)` exige que el principal sea `IdentidadAlumno`. En `backend/src/main` no hay ninguna clase que implemente esa interfaz (`rg "implements.*IdentidadAlumno"` vacío). Por eso ninguna sesión puede inscribirse.
- Sobreventa en base: 0 (no hubo inscripciones). Ganador exactamente 1: **no cumplido**. Esta corrida no prueba la invariante de cupo sobre HTTP.
- Lo que sí está validado (no es medida HTTP): test de integración con PostgreSQL real `InscripcionConcurrenciaTest` (3 casos, 100 hilos), reporte Surefire `backend/target/surefire-reports/TEST-ar.linsaftw.demo.inscripcion.InscripcionConcurrenciaTest.xml` (de una corrida previa; no re-ejecutado en esta pasada), `tests=3 failures=0`.

## Corridas registradas

| Carpeta | Escenario | Resultado | Lectura válida |
|---|---|---|---|
| `20261204T010202Z/` | todos | `summary.txt` vacío | No |
| `20261204T010214Z/` | G03 y lectura | G03 `unexpected=100`; lectura con `http_req_failed` 67–71 % | No |
| `20261204T010808Z/` | G03 y lectura | setup 429 `DEMASIADOS_INTENTOS` (`alumno.a`); exit 107 | No |
| `20261204T025228Z/` | G03 y lectura 10/100/500 | G03 NOT_RUN (401 `sin_identidad_alumno`); lectura medida, 0 % fallos | Lectura: sí. G03: no |
| `20261204T032438Z/` | G03 y lectura | G03 `unexpected=100` (404 `oferta_no_encontrada`: tenant `1` en vez de `INST-SINT-A`); lectura medida | Lectura: sí. G03: no |
| `20261204T032946Z/` | G03 y lectura 10/100/500 | G03 PASS: 1 confirmada, `cupo_ocupado=1/1`; lectura 0 % fallos | Sí (ambas) |
| `20261204T035153Z/` | G03 y lectura | G03 FAIL por 422 `clave_con_otro_cuerpo` (claves repetidas entre corridas); lectura medida 0 % fallos | Lectura: sí. G03: no |
| `20261204T035659Z/` | G03 y lectura 10/100/500 | G03 PASS: 1 confirmada, `cupo_ocupado=30/30` (antes 29/30); lectura 0 % fallos | Sí (ambas) |

## Pendientes

1. G03 con más repeticiones (3 o 5) para dar dispersión; hoy es una sola corrida válida.
2. `scripts/benchmark.sh` (camino `make benchmark`) no usa el lock ni el stack de bench: la deuda de `docs/CONTRACTS.md` sigue abierta. `benchmarks/run.sh` no pasa por `scripts/dev.sh` (no hay gate de bench ahí); se usa `flock .artifacts/heavy.lock` directamente.
3. Medir sin compartir CPU entre k6 y el backend (host o contenedor de carga separado); hoy la causa de la caída a 500 VUs no está medida.
4. Dispersión de lectura: 10 VUs 3 724 rps (`035659Z`) vs 2 982 rps (`032946Z`) con mismo código de lectura; hace falta repetir para separar ruido de máquina.

Ningún número de la corrida `20261204T035659Z` sale de otra fuente. Las cifras de `20261204T032946Z` quedan como medición previa; `20261204T025228Z`, `20261204T032438Z` y `20261204T035153Z` quedan solo como historial.
