# Cobertura diferencial de rutas (2026-12-05)

Inventario: `docs/node/routes.tsv` = 181 filas (180 verbos concretos + 1 comodin).
- Concretas (GET/POST/PUT/DELETE): 180. `diff-routes --listar`: `rutas_base` 180 antes y despues; casos 202 (sin cambio).
- Ya cubiertas antes del cambio: 180/180. Gap de fixtures: 0 (`instanciarRuta` resuelve todos los `{param}` con `params.json`).
- Variantes de cuerpo: 22 (sin cambio).

No cubierta, con motivo exacto:
- `ANY /guarani/rest/**` (fila 100, `Basic (ADR 0015)`): es un patron de seguridad de Spring, no una ruta con verbo ni id. `rutasConcretas` lo excluye por diseno (`scripts/diff/lib/routes.ts`). Su efecto (401 sin credenciales en `/guarani/rest/**`) se prueba en `backend-node/tests/compat/seguridad.db.test.ts`, no en el diferencial.

Operaciones Guarani sin test dedicado (`docs/compatibility/cobertura-operaciones.md`):
- Antes: 27 sin caso explicito (56/83 con test dedicado).
- Despues: 0. Nuevo `backend-node/tests/compat/operaciones-sin-caso.test.ts` (28 tests: 27 operaciones + chequeo de cantidad). Las operaciones con `tx` real necesitan PostgreSQL; el test usa un `tx` vacio y valida estado y forma, no datos.

Diferencial con oraculo y nodo: NO corrido. Al momento de la corrida no escuchaban el oraculo Java ni el nodo (puerto 18370 libre), por lo que no hubo RUN_ID `b2-par-cov-1`. Pendiente: levantar oraculo y `nodo.sh up bm 18370` segun `docs/EVIDENCE.md`.
