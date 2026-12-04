# Baseline ultraligero: Java (oraculo) vs Node

Fecha: 2026-12-04. Host: 12 CPU, 39.9 GB RAM. Medido con `scripts/dx/measure.sh`, JSON crudos en `.artifacts/measure/`.
Datos sinteticos. No se toco ningun contenedor: solo lectura (`docker stats`, `docker inspect`, `docker images`, `/proc`).

## Tabla: Java vs Node

| Metrica | Java (contenedor e2e, idle) | Node (`dist/main.js`, arranque + escucha) | Diferencia | Fuente |
|---|---|---|---|---|
| RSS pico (kB) | 106 248 (VmRSS, 1 proceso) | 93 464 (Rss smaps, arbol) | -12.0 % | `java-app-e2e-0523-*.json`, `node-start-20261204T173038Z-3344232.json` |
| VmHWM pico kernel (kB) | 632 240 (desde arranque JVM) | 82 980 (durante 12 s) | -86.9 % (no equivalente) | idem |
| PSS pico (kB) | no medible (smaps no accesible en contenedor) | 39 184 | n/d | idem |
| CPU acumulada | no medido (solo lectura de contenedor) | 790 ms en 12 s de arranque | n/d | idem |
| Imagen (bytes) | `siu-demo-backend:local` 384 154 613 (384 MB) | `siu-demo-node:local` no existe; base `node:24-bookworm-slim` 230 559 541 | n/d (no construida) | `docker-images-now-*.json` |

Contenedor Java bajo carga (solo referencia, no comparable): `siu-dev-wf50-e2e-r2-e2e-app-1`, RSS 332 248 kB, 215 % CPU en `docker stats`.

## Verificacion

| Metrica | Valor medido | Fuente |
|---|---|---|
| `npx vitest run` backend-node (exit 0) | 43 archivos pasan, 8 omitidos; 493 tests pasan, 32 omitidos | `vitest-backend-node-20261204T173102Z-3346750.json` + log |
| Duracion vitest (medida) | 18 572 ms wall, 9 470 ms CPU, pico RSS arbol 1 032 216 kB (PSS 437 438) | idem |
| `mvn verify` Java (equivalente) | NO medido: pesado (Testcontainers), no corrido en esta pasada | n/d |

Los 32 tests omitidos son de integracion contra PostgreSQL (`*.db.test.ts`); se omiten sin `DATABASE_URL`. Por eso el tiempo de vitest no incluye la base real.

## Lectura honesta

- Reduccion de RAM medida: -12 % en RSS idle. Es un punto de partida, no el -50 % objetivo. Java se midio en un contenedor de horas de vida; Node en un arranque de 12 s. Falta el mismo escenario (idle tras N minutos, misma carga) para una cifra definitiva.
- El -87 % de VmHWM no es una reduccion real: el pico de Java incluye el arranque de la JVM y Node se midio solo durante el arranque. No usar como cifra.
- El -50 % de tiempo de verificacion no esta demostrado: falta medir `mvn verify` (Java) con el mismo protocolo.
- La imagen Node no existe localmente. Falta construirla (`docker-compose.node.yml`) para comparar tamanos.
- PSS de Java no se pudo medir: `/proc/<pid>/smaps_rollup` no es accesible para procesos de contenedor. `measure.sh` usa VmRSS como respaldo y lo marca en `mem_source`.

## Reproducir

```
scripts/dx/measure.sh docker-stats -n docker-stats
scripts/dx/measure.sh docker-images -n docker-images
scripts/dx/measure.sh container -n java-app -S 'java=java' <contenedor>
cd backend-node && PORT=8799 DATABASE_URL=postgres://x:x@127.0.0.1:1/none ../scripts/dx/measure.sh run -n node-start -i 200 -- timeout 12 node dist/main.js
cd backend-node && ../scripts/dx/measure.sh run -n vitest-backend-node -S 'vitest=vitest' -- flock ../.git/siu-heavy.lock npx vitest run
```
