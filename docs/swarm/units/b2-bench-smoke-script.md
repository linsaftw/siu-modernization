# bench-smoke-script
STATUS: DONE

Plan 6. Archivos: scripts/bench/smoke.mjs (nuevo, sin dependencias externas salvo node:), benchmarks/ si ya existe estructura. Microbench: warmup breve + ventanas de 1 s repetidas, 10/100/500 conexiones concurrentes (autocannon-like con fetch/undici de Node), reporta p50/p95, RPS, errores, RSS del proceso objetivo (por PID via /proc) en JSON legible por maquina a .artifacts/bench/<run>.json; fixture sintetica; sin prometer p99. Solo node --check; no lo corras contra servicios.

Archivos cambiados: scripts/bench/smoke.mjs; docs/swarm/units/b2-bench-smoke-script.md
Evidencia: `node --check scripts/bench/smoke.mjs` — exit 0.
Implementación: warmup breve, tres ventanas de 1 s por concurrencias 10/100/500, p50/p95, RPS, errores y RSS opcional por PID; JSON imprimible y opcional a archivo.
Pendiente: ejecutar manualmente solo contra servicio sintético autorizado y guardar JSON bajo `.artifacts/bench/<run>.json`.
Estado/alcance: DONE para el script; sin ejecución contra servicio y sin afirmaciones de compatibilidad.
