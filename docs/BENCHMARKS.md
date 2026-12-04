# Benchmarks

Estado a 2026-12-04, commit `01d041e`. Corrida válida registrada: `.artifacts/benchmarks/20261204T025228Z/`.

**Resultado de G03 (último cupo): NOT_RUN.** El POST a `/inscripcion/solicitudes` responde 401 `sin_identidad_alumno` para todas las sesiones, así que las 100 peticiones son inválidas y no hay ni un ganador ni un rechazo de negocio medido.
**Lectura 10 / 100 / 500 VUs: medida**, con 0 % de fallos HTTP.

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

| VUs | requests | rps (k6) | p50 | p95 | p99 | fallos HTTP | checks |
|---|---|---|---|---|---|---|---|
| 10 | 199 461 | 3 259 | 1.97 ms | 7.52 ms | 11.29 ms | 0.00 % (0 de 199 461) | 100 % |
| 100 | 386 427 | 6 329 | 11.10 ms | 40.94 ms | 68.43 ms | 0.00 % (0 de 386 427) | 100 % |
| 500 | 342 612 | 5 592 | 61.72 ms | 246.32 ms | 374.57 ms | 0.00 % (0 de 342 612) | 100 % |

Fuente: `read-{10,100,500}.summary.json` y `read-{10,100,500}.log`. El threshold `http_req_failed rate<0.01` figura como cruzado en el JSON exportado, pero el log de k6 de la corrida 500 lo marca como PASS (`rate=0.00%`) y el exit de k6 fue 0 en los tres niveles. La discrepancia está sin resolver.

Nota: a 500 VUs el throughput cae frente a 100 VUs y la latencia sube ~5 veces. Con k6 y backend en la misma máquina, el cuello puede ser la CPU compartida; no está medido.

Los valores de `rps` y los percentiles vienen del `summary.json` de cada nivel. El `jq` de `benchmarks/run.sh` no imprimió estas líneas (las rutas usan `.values`, que el formato `--summary-export` de k6 1.8 no trae); las cifras de esta tabla se leyeron a mano de esos archivos.

## G03: último cupo (100 VUs, 1 cupo)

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

## Pendientes (ninguno resuelto en esta pasada)

1. Backend: implementar `IdentidadAlumno` para el principal de `acceso` (fuera de `benchmarks/**` y de este doc: requiere dueño de `inscripcion`/`acceso`). Sin eso G03 no se puede medir por HTTP.
2. `benchmarks/run.sh`: corregir las rutas `jq` del resumen (`.metrics.X.count|rate|med|"p(95)"`, sin `.values`) para que imprima las líneas de lectura en `summary.txt`.
3. `scripts/benchmark.sh` (camino `make benchmark`) no usa el lock ni el stack de bench: la deuda de `docs/CONTRACTS.md` sigue abierta.
4. Re-correr G03 con 2 o más usuarios con identidad de alumno una vez resuelto (1), con sobreventa en base y exactamente 1 ganador.

Ningún número de este documento sale de una fuente distinta de la corrida `20261204T025228Z`.
