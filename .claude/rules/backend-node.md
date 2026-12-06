---
paths:
  - "backend-node/**"
---
# Reglas backend Node (objetivo Node 26 LTS, Fastify v5, pg, Vitest)
- Objetivo: Node 26 LTS (imagen Docker fijada a 26.14.0 en `backend-node/Dockerfile`). El host de esta sesion tiene Node 24.16.0: no es evidencia de 26; verificar en el contenedor.
- Node es el runtime activo por defecto. Java queda como oráculo de referencia; no afirmar paridad ni compatibilidad sin evidencia del gate aplicable.
- Tareas Docker pesadas requieren un único owner y lock global. No reciclar el stack por prueba ni usar prune/limpieza global.

- TypeScript estricto: `strict`, `noUncheckedIndexedAccess` y `exactOptionalPropertyTypes` (ver `backend-node/tsconfig.json`). No bajar estas opciones ni usar `any` sin justificarlo en el PR.
- Paquete por modulo: `backend-node/src/modules/<modulo>/`. Codigo compartido solo en un directorio comun, y solo el coordinador lo cambia.
- SQL nativo con `pg`: parametros `$1..$n`, nunca concatenar valores en el texto SQL. Revisar espacios antes de `WHERE`/`FROM` en strings multilinea (ver lecciones de CLAUDE.md).
- Transacciones: todas las consultas de una transaccion usan el mismo `PoolClient` (`BEGIN`/`COMMIT`/`ROLLBACK` sobre ese client). Nunca `pool.query` dentro de una transaccion. Liberar el client siempre (`finally`).
- Pools limitados: un unico `Pool` por proceso con `max` explicito. No abrir pools por request.
- Cupos: reserva con bloqueo de fila (`SELECT ... FOR UPDATE`). No reemplazar por chequeo sin lock.
- Idempotencia: inscripcion y pagos llevan clave idempotente (ADR 0003).
- Montos y notas: enteros en unidad menor o decimal como string. Nunca `number` de punto flotante para dinero ni notas.
- Tablero: no exponer grupos con menos de k=5 personas.
- Rutas propias en `/api/demo/v1/...`. Nunca bajo `/rest/v1|v2` (son de compat).
- Errores y sesion: sesion expirada responde 401. No cambiar la estrategia de `acceso` sin test de expiracion.
- Inferencia ARK AI: cliente con timeout, cancelacion (`AbortSignal`), backoff y concurrencia acotada. Provider offline determinista para tests.
- Streaming y paginacion para listados grandes. Sin ORM, sin Redis.
- Tests: Vitest contra PostgreSQL 17 compartido; cada run crea su base aislada y la borra al terminar. Sin H2 ni mocks de la base para reglas de cupos o idempotencia.
- Migraciones: mismos archivos `V<rango>__...sql` y `U<rango>__...sql` que Java, por rango de modulo (CLAUDE.md).
- Verificar: solo en batch por SHA (`make verify-batch`). No ejecutar `vitest` completo por cada cambio; si hace falta un filtro, usar el filtro del archivo tocado.
- No registrar resultados como PASS sin corrida, exit real, SHA y evidencia asociada; ver `docs/PROJECT_STATE.md`.
- Dependencias: no tocar `package.json` ni `package-lock.json`; pedirlas en `docs/swarm/deps-requests.md`.
