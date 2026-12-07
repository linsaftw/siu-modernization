# siu-modernization: guia para agentes

Demo Java de un sistema de gestion universitaria (modulos estilo SIU-Guarani/Toba), con datos sinteticos.
Ademas: compatibilidad drop-in con Toba (repo hermano `../siu-toba-modern`). Idioma: espanol.

## Mapa del repo

- `backend-node/`: runtime principal. Node 26 LTS (objetivo; imagen Docker fijada 26.14.0; el host local tiene 24.16.0), Fastify v5, TypeScript estricto, `pg`, Vitest. Un directorio por modulo en `src/modules/` (`acceso`, `catalogo`, `inscripcion`, `notas`, `pagos`, `planning`, `preinscripcion`, `tablero`, `tickets`, `araucano`, `compat`, `interop`, `knowledge`).
- `backend/`: Java 25, Spring Boot 4.0.10, Maven Wrapper. Paquete raiz `ar.linsaftw.demo`, un paquete por modulo (`acceso`, `catalogo`, `comun`, `inscripcion`, `interop`, `notas`, `pagos`, `preinscripcion`, `simulador`, `tablero`, `tickets`, `araucano`). Oraculo de paridad hasta pasar el gate diferencial; despues solo perfil legacy de compatibilidad y referencia.
- `backend/src/main/resources/db/migration/` (V...sql) y `db/rollback/` (U...sql): cada migracion tiene su `U` reversible.
- `frontend/`: React + TypeScript + Vite. Un directorio por modulo en `frontend/src/features/<modulo>`.
- `contracts/demo-v1.yaml`: OpenAPI de la API propia `/api/demo/v1/<modulo>/...`.
- `e2e/`: Playwright (raiz). `fixtures/`: datos sinteticos, semilla 2027.
- `scripts/dev.sh`: entrada unica de tests y demo. `make help` lista todo.
- `docs/`: `CONTRACTS.md` (fuente de verdad de coordinacion), `SPEC.md`, `COMPATIBILITY.md`, `SECURITY.md`, `adr/`, `swarm/` (pedidos por modulo).
- Estado vivo: `docs/STATUS.md`. Plan: `docs/ROADMAP.md`. Proceso: `docs/DEVELOPMENT.md`.

## Invariantes (no negociables)

- Datos sinteticos unicamente. Sin datos reales, correo real, pagos reales, ni credenciales reales. `.env` es sintetico y no se versiona.
- Marca: "Campus Abierto Demo". No usar marca, logos, assets ni CSS de SIU como afiliacion.
- API propia en `/api/demo/v1/...`. Nunca endpoints nuevos bajo `/rest/v1|v2` (esos son de compat).
- Migraciones Flyway por rango de modulo: comun 1-99, acceso 100-199, catalogo 200-299, preinscripcion 300-399, inscripcion 400-499, notas 500-599, araucano 600-699, interop 700-799, tablero 800-899, simulador 900-999, pagos 1000-1099, tickets 1100-1199. Cada una con `U` en `db/rollback/`.
- Lockfiles (`pom.xml`, `frontend/package-lock.json`) los edita solo el coordinador. Pedir dependencias en `docs/swarm/deps-requests.md`.
- Ownership por modulo: un agente toca solo su paquete o directorio de feature. Leer `docs/swarm/*-requests.md` antes de editar algo compartido.
- Tests: JUnit 5 + Testcontainers PostgreSQL 17 (fijo) en Java; Vitest contra PostgreSQL 17 compartido, una base aislada por run, en Node. Sin H2.
- Lo pesado (mvn verify, npm build, Playwright, docker) va SOLO por `scripts/dev.sh`: flock unico, guarda de disco (MIN_GB=12) y run-id propio.

## Arquitectura ultraligera (vigente desde 2026-12-04)

- Stack: TypeScript estricto sobre Node 26 LTS (objetivo), Fastify v5 para HTTP, PostgreSQL 17 como unica base. Frontend React/Vite compilado a estatico; en produccion no hay servidor Node para el front.
- Monolito modular, sin microservicios. SQL nativo con `$n`, paginacion, streaming, pools limitados, backpressure. Sin ORM pesado.
- Sin Redis, Elasticsearch ni servicios extra sin necesidad demostrada con medicion.
- Java y PHP salen del runtime principal solo cuando la equivalencia funcional este verificada. Quedan como perfiles opcionales de compatibilidad y referencia.
- Bun, Rust o Go: solo con benchmark reproducible de compatibilidad, rendimiento o RAM que muestre ventaja real. Hasta entonces, Node.
- Inferencia: ARK AI (`https://ai.arkflame.com`) por env, con timeout, cancelacion, backoff y concurrencia acotada. Nada de modelos locales. Es proveedor de la app, no reemplaza a los subagentes de Claude.
- Node.js es el runtime operativo por defecto; Java queda como oraculo de referencia congelado, no como runtime alternativo activo.
- Sin limite fijo de RAM. Sin tope fijo de subagentes (ni 3, 5, 10, 20 o 50): lanzar tantos como tareas independientes existan, con colas dinamicas si el proveedor limita. Un agente no es una compilacion ni un contenedor.
- Un `verify-batch` por SHA: integrar todos los cambios primero, correr el batch una vez por SHA (`make verify-batch`), corregir por cluster y repetir el batch final. No compilar ni testear por cada modificacion. No Docker para unit tests que corran directo.
- Un heavy owner, un flock global. Sin `down`, `volume rm` ni `prune` por test. Reutilizar contenedores, dependencias, imagenes y caches.
- Medir antes y despues de cada optimizacion: RSS/PSS, pico, CPU, disco, latencia y duracion. Objetivos a demostrar, no garantizados: -50% RAM y -50% tiempo de verificacion frente al baseline medido. Sin medicion, no se afirma la mejora.

## Lecciones reales (de los commits del repo)

- Text blocks Java: el compilador quita espacios finales de cada linea. Un SQL que pierde un espacio antes de `WHERE` o `FROM` rompe en runtime (`8c6d548`, `936675e`). Probar la consulta con Testcontainers, no solo compilar.
- Columnas: `ACREEDORA` ocupa 9 caracteres y la columna era mas corta; se ensancho en la migracion (`c1a8ca3`). Al agregar valores de enum, verificar largo contra el DDL.
- CSRF + cookie: los tests que hacen POST deben enviar el token CSRF y la cookie de sesion. Un test sin token pasa por error o falla por motivo equivocado (`caccd38`).
- Sesion expirada responde 401, no 200. La estrategia por defecto de Spring respondia 200 y ocultaba la expiracion (`d70d7e5`). Revisar `acceso` cuando cambie seguridad.
- Un solo bean `Clock` compartido en `comun`. Dos definiciones en `pagos` y `preinscripcion` chocaban al arrancar (`cb3517d`).
- Cadena de filtros: no agregar catch-all de seguridad en un modulo; `acceso` ya cubre el resto (`fdfd673`).
- Supresion estadistica: el tablero W02 suprime grupos con menos de k=5 personas; no exponer celdas por debajo de k (`59d0a99`).
- Cupos (inscripcion): la reserva usa bloqueo de fila en PostgreSQL. No reemplazar por chequeo sin lock (`7853a9f`).
- Idempotencia: operaciones de inscripcion y pagos llevan clave idempotente (ADR 0003).

## Flujo de trabajo

1. Empezar con `make status` (o el skill `siu-resume`). Un gate solo cuenta para el SHA en que corrio: `STALE` = volver a correrlo.
2. Cambiar lo minimo, dentro del ownership. Mirar `scripts/dev.sh changed` antes de terminar.
3. Verificar: `make quick` (rapido) y el gate que corresponda: `make verify-backend|verify-frontend|verify-e2e`, o `make compat`.
4. Reportar con evidencia: comando, exit, tests, veredicto, SHA. Nunca "pasa" sin el veredicto del gate.
5. Commits locales solo cuando el usuario lo pida. No hacer push: esta prohibido por el hook.

## Prohibido (el hook `guard.sh` bloquea estos comandos)

- `git push`, `git reset --hard`, `git clean`, `sudo`, `rm` fuera del proyecto o sobre `.git`.
- `docker kill|rm|rmi`, `docker ... prune`, `docker volume rm`, `compose ... -v`. Limpieza propia: `make demo-down` (sin volumenes).
- Python ad-hoc. Los scripts van en bash o jq (ver ADR 0006).

## Sin pedido de ownership no se toca

- `backend-node/` es el port activo: cada agente puede editar su modulo en `backend-node/src/modules/<modulo>/` y sus tests, sin pedido previo.
- `backend/src/main` (oraculo Java) y `frontend/src/e2e`: no tocar sin pedido. Los modulos ajenos son de otro workflow que puede editar el mismo checkout. Revisar `git status` y `git worktree list` antes de editar un archivo compartido.
- Lockfiles (`pom.xml`, `frontend/package-lock.json`, `backend-node/package-lock.json`) y `contracts/` los edita solo el coordinador.

## Convenciones

- Codigo, nombres de API y tests: espanol o ingles tecnico ya usado en el archivo. No mezclar en el mismo archivo.
- Java: `BigDecimal` con escala fija para notas (`19df7b6`). No usar `double` para dinero ni notas.
- Frontend: `npm test` es vitest; lint con oxlint (`frontend/.oxlintrc.json`).
- No agregar dependencias sin pedido en `docs/swarm/deps-requests.md`.

## Referencias de reglas

- Backend: `.claude/rules/backend.md`. Frontend: `.claude/rules/frontend.md`.
- Compatibilidad Toba: `.claude/rules/toba-compat.md`. Datos y seguridad: `.claude/rules/security-data.md`.
- Agentes: `.claude/agents/` (compat, ui, integration, qa). Skills: `.claude/skills/siu-*`.

## Gates y lote de integracion (2026-12-05)
- Operacion e instalacion: seguir `docs/runbook/RUNBOOK.md`; Docker pesado tiene un owner y un lock global. No ejecutar ciclos `up`/`down` por prueba ni limpieza global.
- Ultimo lote verde (`b2-a3f703c`, SHA `a3f703c5a1601fd5765bb6fdc083c1cd57ffb9c6`, `.artifacts/b2-a3f703c/resumen.json`): tsc 0; Vitest backend 968/968; frontend 225/225; diferencial vs oraculo Java 202 casos (180 rutas base + 22 variantes), 0 diff, 0 gap; E2E Playwright 267/267. Difiere del HEAD 1baad9f solo en `docs/EVIDENCE.md`: las cifras son vigentes como evidencia pero los gates quedan STALE hasta re-correrlos. `d51c368` (940/940) es historico. Cualquier cifra sobre otro SHA se revalida con `make verify-batch`.
- Pendientes que no son PASS: REST Toba real: 26/26 contratos (solo 26 contratos); CLI Toba 60/60 con handler real solo con entorno sintetico (`SIU_PAR_APP` + PG); -50% tiempo de verificacion no demostrado; latencia p95 sin ventaja Node (`docs/perf/COMPARATIVA-JAVA-NODE.md`); B05 esperando definicion del usuario; C06 costo del proveedor no medido; validador OpenAPI en `docs/swarm/deps-requests.md`.
- Estado real por gate: `docs/STATUS.md`. Estado vivo: `docs/PROJECT_STATE.md`. Nada es PASS sin corrida con exit real.
- Lote: `make verify-batch [RUN_ID=<id>] [E2E=1]`: tsc, Vitest backend-node y frontend, diferencial; un flock (`HEAVY_LOCK`), evidencia en `.artifacts/<RUN_ID>/resumen.json`. E2E=1 suma `verify-e2e` (requiere docker).
- Diferencial: exportar `SIU_QA_ORACLE`, `SIU_QA_NODE`, `SIU_QA_CREDENCIALES`; sin ellas el paso queda FAIL.
- Lote por SHA anterior: `make verify-batch-sha [ARGS=--sha SHA]`.
- Node 26.14.0 LTS, digest en `docs/adr/0016-backend-node-typescript.md`.
