# GOAL B1 V1 (04/12/2026): resumen operativo

Fuentes: UNIVERSIDADES_2027_B1_V1_PLAN_COMPLETO.md y SIU_B1_V1_INVENTARIO.tsv (Downloads). Este archivo condensa todas las actualizaciones. Se continua sin reiniciar ni descartar trabajo.

## Producto
- Portar todo el backend Java propio a TypeScript estricto, Node 26 LTS, Fastify v5, pg, Vitest; React/Vite existente; PostgreSQL 17 unica base.
- Preservar rutas, APIs, errores, auth, DB, datos, idempotencia y reglas. Java es oraculo (tag baseline-java-b1v1) hasta pasar el gate diferencial; despues Node es el runtime por defecto. Java y PHP quedan como perfiles opcionales de compat y referencia.
- Toba: fork PHP licenciado, baselines 3.4.3/3.5.2; runtime Node por areas licenciadas con puente PHP minimo; jamas afirmar que Node ejecuta extensiones PHP; paridad solo medida.
- Guarani/Araucano: adaptadores independientes, perfiles multiversion, gaps externos explicitos (83 ops Guarani, 3 certificados incluidos). Firmas estandar, sin cripto propia.
- Corregir upgrade Flyway V204/402/601/602 bajo V1100 sin perder datos ni checksums (migracion forward 1500-1599, backup, rollback). Stores compat a Postgres, rutas 501, secretos/licencias, .env.example.
- B: PDI UNTREF configurable, retencion CSV 72/100, UNKNOWN, linaje, revision/export, k<5 con supresion complementaria, tiempo neto medido. C: radar, fuentes/citas, edicion comun y 4 scopes, ACL antes de retrieval/cache, aportes revisados, retractacion, cuotas. D: DAG/ledger, ownership, worktree, presupuesto, metricas reales, red->green, PR local. Casos B01-06/C01-06/D01-06.
- Inferencia: ARK AI (https://ai.arkflame.com, fuente ../ArkFlame/ARK/ark-ai). Provider compartido configurable por env, async, timeout, cancelacion, backoff, concurrencia; sin inventar endpoints/modelos/credenciales; provider offline determinista para tests. Es proveedor de la app, no reemplaza subagentes de Claude.

## Arquitectura ultraligera
- Monolito modular Node/Fastify; frontend estatico sin servidor Node en produccion. SQL nativo, streaming, paginacion, pools limitados, backpressure. Sin Redis, Elasticsearch, ORM pesado ni servicios extra sin necesidad demostrada.
- Bun, Rust o Go solo si benchmarks reproducibles de compatibilidad, rendimiento y RAM muestran ventaja real.
- Objetivos (a demostrar, no garantizados): -50% RAM y -50% tiempo de verificacion frente al baseline medido.

## Desarrollo y testing
- Un PostgreSQL compartido con bases aisladas por run; sin Docker para unit tests; reutilizar contenedores, imagenes y caches.
- Sin limite de RAM. No compilar ni testear por feature: integrar por DAG y correr un verify-batch por SHA; fixes por cluster; repetir batch final. Un heavy owner, flock global, sin down/volume rm/prune por test, sin rm/reset ciego.
- Medir RSS/PSS, pico, CPU, disco, latencia y duracion antes y despues de cada optimizacion.

## Subagentes
- Sin tope fijo de agentes: workflows nativos con tantos como tareas independientes existan; colas dinamicas si el proveedor limita. Agentes no son compilaciones ni contenedores. Congelar contratos, ownership, worktrees; QA escribe tests en paralelo.

## Gates (contra SHA final)
Mapeo 300 backend/205 frontend/150 E2E a pruebas migradas + nuevas, cero skips; diferencial API/DB; upgrade/restore; G03 100 concurrentes sin sobreventa; UI 360/768/1440 axe; benchmark 10/100/500 VU vs baseline; SBOM/licencias/secretos/STRIDE; checkout limpio y demo. Registrar run IDs, exit/conteos, SHA inicial/final, hash.

## Reglas
Datos sinteticos; sin publicar ni produccion; sin UI propietaria; sin paridad inventada; bloqueos externos como BLOCKED_EXTERNAL; sin falso DONE. Actualizar CLAUDE.md, .claude/, scripts, PROJECT_STATE, ADR y evidencia.
