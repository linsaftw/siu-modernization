# Benchmark Java vs Node y G03 (SHA ead0b37e8f4c, 2026-12-04)

Metodo: `scripts/bench/carga.mjs`, workers async con fetch nativo, una sesion logueada por destino, 15 s por nivel, orden nivel->destino, GET /api/demo/v1/catalogo/{carreras,periodos}. Java: contenedor siu-diff-java-2 (:18090). Node: `dist-pers/main.js` (:18191), mismo PostgreSQL 17, misma maquina, ambos en simultaneo. Crudo: `.artifacts/bench-20261204/carga.jsonl`. Una sola corrida por nivel: sin repeticiones, no hay intervalo de confianza.

| VU | destino | rps | p50 ms | p95 ms | p99 ms | errores |
|---|---|---|---|---|---|---|
| 10 | Java | 2412 | 2.38 | 12.49 | 20.84 | 0 |
| 10 | Node | 3396 | 2.64 | 5.02 | 9.90 | 0 |
| 100 | Java | 4062 | 22.47 | 39.02 | 56.38 | 0 |
| 100 | Node | 3478 | 26.44 | 50.04 | 72.71 | 0 |
| 500 | Java | 3463 | 138.79 | 188.56 | 240.11 | 0 |
| 500 | Node | 3489 | 140.36 | 195.54 | 225.26 | 0 |

Lectura honesta: Node gana a 10 VU, pierde ~14% de rps y ~28% de p99 a 100 VU y empata a 500 VU. El generador de carga (un solo proceso Node) puede ser el limite a 500 VU. Sin regresion de errores. Solo endpoints de lectura de catalogo; no mide escrituras.

## RAM (tras la carga de 500 VU)
- Java (contenedor): RSS 707 MB (VmHWM 707404 kB, docker 675.6 MiB).
- Node: RSS pico 236 MB (VmHWM 236584 kB), PSS 189 MB.
- Reduccion de RAM: 66% (RSS pico). El objetivo -50% se cumple en esta medicion. Salvedad: el heap de la JVM depende de su configuracion (-Xmx no ajustado), y es una medicion de un proceso tras una corrida, no un perfil.

## G03 (100 concurrentes sin sobreventa), PostgreSQL 17 real
`tests/inscripcion/g03.db.test.ts` + `concurrencia.db.test.ts`: 5/5 pasan (100 alumnos distintos sobre cupo N<100, 100 peticiones sobre el ultimo cupo, claves idempotentes repetidas 20x5). Nunca sobrevende.

## Pendiente
- Tiempo de verificacion -50%: no medido aun (hace falta baseline Java del verify vs batch Node).

## Tiempo de verificacion (medido; reemplaza el "pendiente" de arriba)
| Gate | Java (baseline) | Node |
|---|---|---|
| Backend | `mvn verify` run `20261204T160739Z-2653572-backend`: 300 tests, 4:23 min (266 s: ended-started 1796400725-1796400459) | Vitest `final5-565dd34`: 799 tests en 22.0 s |
| Lote completo | n/a | tsc + Vitest backend + Vitest frontend + diferencial 180 casos: ~48 s (corrida `final-6e4925a`, mismo orden de magnitud en final5) |

Reduccion backend: 266 s -> 22 s (-92%). Supera el objetivo -50%.
Salvedades: (1) una corrida por lado, sin repeticion; (2) Java incluye compilacion Maven y arranque de Testcontainers, Node corre sobre un PG ya levantado y compartido (el diseno ultraligero lo permite, pero no es igual a igual); (3) 300 vs 799 tests: por test Node es aun mas rapido, pero el contenido no es identico; (4) el tiempo del lote Node incluye el diferencial que Java no tiene.
