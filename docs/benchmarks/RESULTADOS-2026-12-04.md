# Resultados benchmark Java vs Node (2026-12-04): estado PARCIAL

SHA: 5a7de3341656e310873f8f5e2d8078d4adef1e08. Run: .artifacts/ultra-bench-20261204T184155Z/. Datos sinteticos.

## Medido (con exit)

| Metrica | Valor | Comando | Exit |
|---|---|---|---|
| tsc --noEmit backend-node | 4 706 ms | `npx tsc --noEmit` | 0 |

## NO VERIFICADO (causa concreta)

| Item | Causa |
|---|---|
| vitest completo con DB aislada (Node) | Job encolado en `heavy.lock` detras de otros workflows (parity-cli.sh, shot.mjs, vitest seguridad); sin exit al cierre |
| Carga 10/100/500 VU Java vs Node (RSS/PSS, p50/p95/p99) | Requiere stack Java y Node levantados a la vez con DB propia; `benchmarks/run.sh` solo corre contra `make demo` (stack siu-bench). No ejecutado |
| mvn verify Java | Pesado (Testcontainers) y bajo heavy.lock contendido; no ejecutado |
| Objetivos -50% RAM / -50% tiempo | NO CUMPLE NI SE PUEDE AFIRMAR: sin medicion comparativa. Baseline existente (docs/benchmarks/ULTRALIGERA-BASELINE.md) muestra solo -12% RSS idle no equivalente |

Veredicto: sin evidencia suficiente para afirmar cumplimiento de -50%/-50%.
