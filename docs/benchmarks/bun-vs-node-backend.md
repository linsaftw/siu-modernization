# Bun vs Node: backend-node (medicion 2026-12-04)

Reproducir: `flock /run/media/linsaftw/SDD/work/siu-heavy.lock sh -c 'cd backend-node && ./node_modules/.bin/tsc -p tsconfig.build.json'` y luego `node scripts/bench/runtime-bench.mjs <bun|node> 100`.
Script: `scripts/bench/runtime-bench.mjs`. Arranque de `src/main.ts` (Bun) o `dist/main.js` (Node), sin DB (DATABASE_URL a puerto cerrado; /api/demo/v1/health no consulta DB), 100 requests secuenciales a /health, RSS desde /proc/<pid>/status.

Runtimes: Node v24.16.0 (instalado; el `engines` del paquete pide >=26, no instalado en esta maquina), Bun 1.4.5 (~/.bun/bin/bun).

## Resultados (3 corridas por runtime, valores de cada corrida)

| Runtime | Arranque ms (corridas) | RSS tras arranque MB | RSS/HWM tras 100 req MB | p50 ms | p95 ms |
|---|---|---|---|---|---|
| Node 24.16 | 529, 444, 422, 431 | 81.3-81.9 | 81.7-82.2 | 0.70-1.05 | 1.77-3.45 |
| Bun 1.4.5 | 803, 415, 444, 412 | 71.6-73.9 | 73.1-74.9 | 0.77-1.19 | 1.59-3.44 |

Medias aproximadas: arranque Node ~455 ms vs Bun ~520 ms (primera corrida de Bun pesa; sin ella ~424 ms, empate). RSS: Node ~81.8 MB vs Bun ~74.0 MB (-9.5%). Latencia p50 y p95: empate dentro del ruido (100 requests, sin carga concurrente).

## Compatibilidad (estado)

- fastify 5, pino 9, ajv 8: cargan y sirven /health bajo Bun sin cambios.
- node:crypto (17 imports en src): sin verificacion funcional bajo Bun en esta medicion.
- bcryptjs 3 (JS puro): cargado; hashing no medido.
- pg 8: cargado; NO verificado contra PostgreSQL bajo Bun (no se conecto DB en este bench).
- vitest 3 (suite del paquete): NO ejecutada bajo Bun; la suite corre con Node.
- Aviso comun a ambos: FastifyDeprecation `disableRequestLogging` (pendiente de migrar, no especifico de Bun).

## Lectura

Bun ahorra ~8 MB RSS (~9%) en arranque en ociosidad y carga liviana. Latencia y arranque no muestran ventaja medible. La ventaja no supera el umbral para cambiar de runtime por defecto, y la compatibilidad de pg y de la suite vitest no esta demostrada.
