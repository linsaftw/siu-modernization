# ADR 0019: Runtime Bun vs Node para backend-node

Estado: propuesto (2026-12-04). Nota: el numero 0019 ya lo usa `0019-scripts-y-docs-vivas.md`; renumerar en la proxima pasada de ADRs.

## Contexto

GOAL pide evaluar Bun como runtime alternativo y adoptarlo solo con ventaja medida. backend-node declara `engines.node >=26`.

## Medicion

Ver `docs/benchmarks/bun-vs-node-backend.md` (bench reproducible en `scripts/bench/runtime-bench.mjs`).

- RSS tras arranque y tras 100 requests a /health: Bun ~74 MB vs Node 24 ~82 MB (~-9%).
- Arranque: empate dentro del ruido (~415-450 ms).
- Latencia /health p50/p95: empate dentro del ruido.

## Compatibilidad

- Verificado cargando: fastify 5, pino 9, ajv 8, bcryptjs 3, pg 8, node:crypto.
- No verificado: queries reales de pg bajo Bun, hashing bcryptjs, suite vitest bajo Bun, Node 26 (no instalado en esta maquina).

## Decision

No adoptar Bun por defecto. La ventaja de memoria (~8 MB) es real pero pequena, y no hay ventaja en arranque ni latencia. Node sigue como runtime de produccion y de tests. Bun queda como opcion de perfil para dev/bench local.

Reevaluar cuando: (a) pg y la suite vitest pasen bajo Bun; (b) la ventaja de RSS supere 20% con carga real del backend (no solo /health); (c) se instale Node 26 y se repita la medicion contra el engine declarado.

Alternativas descartadas en esta medicion: Rust o Go para el backend (no hay cuello medido que lo justifique).
