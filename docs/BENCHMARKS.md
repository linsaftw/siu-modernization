# Benchmarks

Estado a 2026-12-03: **no hay ningún resultado válido de rendimiento ni de concurrencia.** Las dos corridas registradas en `.artifacts/benchmarks/` fallaron. Este documento registra lo que existe, por qué no cuenta como medida y qué falta.

## Cómo se corre

```sh
make demo                         # stack local con seed sintético
make benchmark                    # scripts/benchmark.sh -> k6 G03 (último cupo)
scripts/dev.sh status             # disco y contenedores antes de correr
```

Las corridas pesadas deben pasar por `scripts/dev.sh` (flock único y guarda de disco, `docs/CONTRACTS.md`). `make benchmark` llama a `scripts/benchmark.sh` directamente y no toma el lock: es una deuda a cerrar antes de correrlo en paralelo con otro agente.

## Plantilla de corrida

Cada corrida crea `.artifacts/benchmarks/<UTC-stamp>/` con: `environment.txt`, `summary.txt`, `<escenario>.log`, `<escenario>.stats`, `<escenario>.summary.json`. Una corrida se acepta solo si cumple todo:

| Campo | Criterio |
|---|---|
| Exit de k6 | 0 (sin thresholds cruzados) |
| Setup | Login de todos los usuarios de carga responde 200 (no 429) |
| Iteraciones | Igual al número planificado (G03: 100 de 100) |
| Errores HTTP | `http_req_failed` < 1 % en lecturas; 0 respuestas fuera de `{201,202,409}` en G03 |
| Estado antes/después | `cupo_ocupado` y `lista_espera` en `summary.txt` antes y después |
| Entorno | CPU, memoria, versión de imagen y de PostgreSQL (`environment.txt`) |

Métricas a reportar: p50, p95, p99 de `http_req_duration`, `rps`, `http_req_failed`, y para G03 el conteo `accepted(201)`, `waitlisted(202)`, `conflict(409)`, `unexpected`, `replay_mismatch`, y sobreventa comprobada en base.

## Corridas registradas

| Carpeta | Escenario | Resultado | Lectura válida |
|---|---|---|---|
| `20261204T010202Z/` | todos | `summary.txt` de 0 bytes | No |
| `20261204T010214Z/` | G03, 100 VUs, 1 cupo | k6 exit 99. `accepted=0 waitlisted=0 conflict=0 unexpected=100`. Threshold `checks, g03_unexpected` cruzado. Oferta sin cambios (`cupo_ocupado=0`). | No: ninguna respuesta de negocio contada |
| `20261204T010214Z/` | lectura 10 / 100 / 500 VUs, 60 s | exit 99. `http_req_failed` 67.70 % / 66.91 % / 71.39 %. Checks 32.29 % / 33.08 % / 28.60 % OK. | No: la mayoría de las respuestas son fallos; el p95 (13.0 / 43.6 / 222.5 ms) mezcla fallos y éxitos |
| `20261204T010808Z/` | G03 y lectura 10 / 100 / 500 | Login de setup rechazado: `HTTP 429 DEMASIADOS_INTENTOS` (`alumno.a`). Cero iteraciones de G03 y sin métricas de latencia (`p50=null`, `rps=null`). Exit 107. | No: nunca llegó a la carga |

Notas de lectura:

- El 429 del último intento es el límite de login de G04 (`DEMO_ACCESO_LOGIN_POR_USUARIO`, 20, en `docker-compose.yml`) actuando sobre el setup de k6. El limitador funciona; el benchmark no está preparado para correr tras intentos previos de login. Corregir: esperar la ventana o usar sesiones precargadas, sin desactivar el límite.
- En la corrida `010214Z` el error de escritura de los resúmenes (`permission denied` en `/out/*.summary.json`) indica que el volumen de salida de k6 no era escribible. Corregir en `scripts/benchmark.sh`.
- Las tasas de fallo de lectura de `010214Z` no tienen causa verificada en esta pasada. No se atribuyen a la aplicación.

## G03 (último cupo): estado

- Test de integración con PostgreSQL real: `backend/target/surefire-reports/TEST-ar.linsaftw.demo.inscripcion.InscripcionConcurrenciaTest.xml`. Tres casos: `cienPeticionesSobreUltimoCupoNuncaSobrevenden`, `cienHilosConLaMismaClaveDevuelvenUnaSolaSolicitud`, `liberarCupoPromueveAlPrimeroDeLaListaSinTocarElContador`. Resultado: `tests=3 failures=0 errors=0 skipped=0`. Esto valida la invariante en la base de prueba, con 100 hilos. **No es una medida de carga HTTP.**
- Benchmark HTTP de 100 concurrentes con k6: **NOT_RUN válido**. Las dos corridas no produjeron respuestas de negocio.
- Resultado de referencia requerido por SPEC §7: 100 concurrentes, 0 sobreventas. Pendiente.

## Pendientes

1. Dar a `scripts/benchmark.sh` un lock (`scripts/dev.sh` o `flock` propio) y permisos de escritura al directorio de salida.
2. Preparar el setup de k6 para no agotar el límite de login (sesiones por usuario precargadas o espera explícita).
3. Re-correr G03 y lectura con la plantilla. Registrar la corrida nueva con su carpeta.
4. Investigar la tasa de fallo de lectura de `010214Z` con el log de cada request (status y cuerpo) antes de medir latencia.

Ningún número de este documento es un resultado de rendimiento. Los valores citados son los del archivo, sin recalcular.
