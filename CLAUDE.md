# siu-modernization: guia para agentes

Demo Java de un sistema de gestion universitaria (modulos estilo SIU-Guarani/Toba), con datos sinteticos.
Ademas: compatibilidad drop-in con Toba (repo hermano `../siu-toba-modern`). Idioma: espanol.

## Mapa del repo

- `backend/`: Java 25, Spring Boot 4.0.10, Maven Wrapper. Paquete raiz `ar.linsaftw.demo`, un paquete por modulo (`acceso`, `catalogo`, `comun`, `inscripcion`, `interop`, `notas`, `pagos`, `preinscripcion`, `simulador`, `tablero`, `tickets`, `araucano`).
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
- Tests: JUnit 5 + Testcontainers PostgreSQL 17 (fijo). Sin H2.
- Lo pesado (mvn verify, npm build, Playwright, docker) va SOLO por `scripts/dev.sh`: flock unico, guarda de disco (MIN_GB=12) y run-id propio.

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

- `backend/src/main`, `frontend/src/e2e` y los modulos ajenos: otro workflow puede estar editando esos paths en el mismo checkout. Revisar `git status` antes de editar un archivo compartido.

## Convenciones

- Codigo, nombres de API y tests: espanol o ingles tecnico ya usado en el archivo. No mezclar en el mismo archivo.
- Java: `BigDecimal` con escala fija para notas (`19df7b6`). No usar `double` para dinero ni notas.
- Frontend: `npm test` es vitest; lint con oxlint (`frontend/.oxlintrc.json`).
- No agregar dependencias sin pedido en `docs/swarm/deps-requests.md`.

## Referencias de reglas

- Backend: `.claude/rules/backend.md`. Frontend: `.claude/rules/frontend.md`.
- Compatibilidad Toba: `.claude/rules/toba-compat.md`. Datos y seguridad: `.claude/rules/security-data.md`.
- Agentes: `.claude/agents/` (compat, ui, integration, qa). Skills: `.claude/skills/siu-*`.
