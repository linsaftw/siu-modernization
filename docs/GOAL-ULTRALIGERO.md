# GOAL ULTRALIGERO (2026-12-04): actualizacion sobre docs/GOAL.md

Continua GOAL.md sin reiniciar ni descartar cambios. Prioridad: minimizar RAM, CPU, disco y tiempo de compilacion, en produccion, desarrollo y testing.

## Arquitectura
- Stack: TypeScript estricto, Node 26 LTS, Fastify v5, PostgreSQL 17 unica base. Bun solo si un benchmark reproducible (compat, rendimiento, RAM) muestra ventaja real.
- Rust o Go solo con mejora medible que justifique otro lenguaje.
- Frontend React/Vite compilado a estatico; sin servidor Node adicional en produccion.
- Monolito modular. Sin microservicios innecesarios.
- Java y PHP salen del runtime principal al verificar equivalencia funcional. Quedan como perfiles opcionales de compatibilidad y referencia.
- Sin Redis, Elasticsearch, ORM pesado ni servicios extra sin necesidad demostrada.
- SQL nativo, streaming, paginacion, lazy loading, pools limitados, backpressure, operaciones asincronas.
- Inferencia centralizada en ARK AI (https://ai.arkflame.com) por env. Sin modelos locales.

## Desarrollo y testing
- Un PostgreSQL 17 compartido, una base aislada por run (`siu_<runid>_<hex>`, creada y borrada por dbAislada). Sin Docker para unit tests que corran directo.
- Reutilizar contenedores, dependencias, imagenes y caches. Sin down, volume rm ni prune por test.
- No compilar ni testear por cada modificacion: integrar todo por DAG y correr `make verify-batch` una vez por SHA. Fixes por cluster y batch final.
- Heavy solo por `scripts/dev.sh` o `scripts/db/test-db.sh run` con flock. Un heavy owner.
- Evitar procesos duplicados, polling, builds redundantes y servicios inactivos.
- Medir antes y despues de cada optimizacion: RSS/PSS, pico, CPU, disco, latencia y duracion de tests. Medir por componente, no sistema completo.

## Subagentes
- Sin limite fijo de 3, 5, 10, 20 o 50. Lanzar tantos como tareas independientes existan, con workflows nativos.
- Si el proveedor limita: colas dinamicas, sin perder trabajos pendientes.
- Un agente no es una compilacion ni un contenedor.
- Coordinar ownership, DAG, worktrees y contratos. Centralizar solo lo pesado.

## Objetivos (a demostrar con benchmark, no garantizados)
- -50% RAM frente al baseline medido.
- -50% tiempo de verificacion completa.
- Minimizar dependencias, procesos residentes y tamano de imagenes.
- Mantener contratos, datos, compatibilidad multiversion, seguridad y cobertura.

## Persistencia
- Actualizar CLAUDE.md, .claude/rules, scripts de desarrollo, docs/PROJECT_STATE.md y ADR para que estas decisiones persistan.

## Reglas
- Datos sinteticos. Sin publicar ni produccion. Sin UI propietaria. Sin paridad inventada.
- Bloqueos externos: BLOCKED_EXTERNAL. Sin falso DONE.
- Cada optimizacion lleva su medicion antes/despues en docs/BENCHMARKS.md.
- No implementar solo infraestructura: al terminar, seguir con las oportunidades verificables restantes.
