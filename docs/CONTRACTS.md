# Contratos del coordinador (fuente de verdad para agentes)
- Backend: `backend/` Java 25, Spring Boot 4.0.10, Maven Wrapper. Paquete raiz `ar.linsaftw.demo`; un paquete por modulo (ownership exclusivo):
  preinscripcion(G01) inscripcion(G02,G03) catalogo(G07) notas(G06) acceso(G04) araucano(A01) interop(W01) tablero(W02) simulador(W03) pagos(E01) tickets(AI01) adaptadores(puertos+REST v1/v2 compat) comun(shared, solo coordinador).
- API propia `/api/demo/v1/<modulo>/...`; nunca endpoints nuevos bajo `/rest/v1|v2`. OpenAPI en `contracts/demo-v1.yaml` (solo coordinador/agente OpenAPI edita).
- Migraciones Flyway `backend/src/main/resources/db/migration/V<rango>__*.sql`, rangos: comun 1-99, acceso 100-199, catalogo 200-299, preinscripcion 300-399, inscripcion 400-499, notas 500-599, araucano 600-699, interop 700-799, tablero 800-899, simulador 900-999, pagos 1000-1099, tickets 1100-1199. Cada migracion reversible con `U` documentado en `db/rollback/`.
- Frontend: `frontend/` React+TS+Vite, un directorio por modulo `src/features/<modulo>`; rutas y shell solo coordinador. Marca original "Campus Abierto Demo", no logo SIU.
- Tests: JUnit5 + Testcontainers PostgreSQL 17 (fijo), sin H2. Playwright en `e2e/`. Datos sinteticos deterministas semilla 2027 en `fixtures/`.
- Lockfiles (`pom.xml`, `package-lock.json`, `composer.lock`) los edita solo el coordinador; pedir dependencias en `docs/swarm/deps-requests.md`.
- Prohibido: datos reales, correo real, pagos reales, marca SIU como afiliacion.

## Adaptadores compat (`ar.linsaftw.demo.adaptadores`)
- Namespace unico `/guarani/rest/v1|v2/**`. Cadena propia `ConfiguracionAdaptadores` con `securityMatcher("/guarani/rest/**")`, stateless, sin CSRF, sin catch-all (ADR 0013 y 0014).
- Implementado: `GET /status` (200 sin cuerpo) y `GET /info` (200 con la forma de `definitions/info` del spec), en v1 y v2. Son publicos: el spec no declara security.
- Resto de operaciones del spec: `501` `application/problem+json` con `codigo: COMPAT_NO_IMPLEMENTADO`. Rutas fuera del spec: `404` `COMPAT_RUTA_NO_EXISTE`. Metodo no declarado: `405` con `Allow`. Ninguna respuesta 501/404/405 cuenta como compatibilidad.
- Tabla `RutasGuarani.java` y matriz `docs/compatibility/guarani-rest-paths.md` generadas por `scripts/compat/generar-rutas-guarani.sh` desde `docs/inventory/specs/`. Verificar con `--check`.
- Tests `*CompatIntegracionTest` (gate `compat`): status/info con schema, 501/404/405, aislamiento sin cookies, contrato sobre las 83 operaciones.
- GAP: auth real de la instalacion, formato de error, paginacion, escrituras. Ver `docs/COMPATIBILITY.md` sec. 2.

## Flujo de desarrollo (obligatorio para agentes)
- Todo test pesado pasa por `scripts/dev.sh <backend|frontend|e2e|toba|all>`: un solo repo, `flock` unico (`.artifacts/heavy.lock`), guarda de disco (MIN_GB=12, aborta sin borrar datos ajenos), logs rotados (KEEP_LOGS=3). `T=Clase` corre un solo test.
- Prohibido escribir fuera del repo o de `.artifacts/`; prohibido `docker volume|container prune`, `docker kill/rm` ajenos. Limpieza propia: `scripts/dev.sh clean`.

## Reserva de rangos de migracion B1 V1 (slot 04, 2026-12-04)
- Ultima migracion existente: `V1100` (tickets). Rangos 1101-1199 siguen libres y no se reservan aqui.
- `1200-1299` planning (modulo B, PDI, cohortes, informes, medicion). Owner slots 33-36.
- `1300-1399` knowledge (modulo C, fuentes, ediciones, memoria, ACL, jobs). Owner slots 38-41.
- `1400-1499` factory (modulo D). No usa DB por defecto: si aparece una migracion, se reserva aqui. Owner slots 43-44.
- `1500-1599` forward-fixes de upgrade (correcciones por encima del high-watermark, p. ej. V204/V402/V601/V602 segun `docs/DELIVERY.md`). Nunca renumerar ni editar migraciones aplicadas. Owner slot 07 con aprobacion del coordinador.
- Migraciones Node: mismo SQL unico y mismos rangos; el migrador Node (slot 07) debe leer el historial Flyway existente sin reset ni `outOfOrder` global.
- Propiedad de paths por slot: `docs/OWNERSHIP.yml`. Plan de slots: `docs/node/PLAN.json`. Inventario de rutas Java: `docs/node/ROUTES.md`.
- Backend Node: ver `docs/adr/0016-backend-node-typescript.md` (propuesta, sin digest de imagen verificado).

## Formato de errores (paridad con el oraculo Java, backend-node)
Implementado en `backend-node/src/platform/http/errors.ts` (`errorToResponse(error, { ruta })`, `cuerpoSpringDefault`) y aplicado en el `setErrorHandler` y `setNotFoundHandler` de `platform/http/server.ts`. Medido contra el oraculo con `scripts/diff/diff-routes.ts`: run `err-20261204T180707Z` (pass 0 -> 27, diff 82 -> 73, sin_fixture 98 -> 80).
- **401 sin sesion (todos los modulos):** cuerpo vacio y sin `Content-Type`. Java responde asi por Spring Security (`WWW-Authenticate` lo fija la capa de cabeceras).
- **Ruta inexistente y validacion generica (400 de Fastify) fuera de los modulos ProblemDetail:** cuerpo Spring por defecto `{ timestamp, status, error, path }`, como Java con sesion.
- **ProblemDetail** (`application/problem+json`) para `notas`, `catalogo`, `simulador`, `inscripcion`, `preinscripcion` y `/guarani/rest/*`: campos `title`, `status`, `detail`, `instance` (ruta sin query). `type` se omite cuando seria `about:blank` (Spring lo omite). `codigo` se incluye en `notas` y en errores de dominio de los demas modulos; se omite en `catalogo` y `simulador` (evidencia Java).
- **`{ "codigo", "mensaje" }`** (`application/json`) para el resto (`acceso`, `interop`, `tablero`, `tickets`, `pagos`, `araucano`, rutas desconocidas).
- Los modulos que llaman `errorToResponse(error)` sin `ruta` reciben el formato `codigo` (comportamiento anterior); pasar `{ ruta }` para el formato por modulo.
- Fuera de esta regla (no son de formato de error): codigos de estado de rutas inexistentes con sesion (Java responde 400 en `pagos`, 406 en `notas/exportacion`), y cabeceras `WWW-Authenticate`/`Cache-Control` (capa de cabeceras).

## Specs fuente de verdad (H6, 2026-12-05)

Cada spec listada abajo es la fuente de verdad de su superficie. `scripts/compat/generar-rutas-guarani.sh --check` falla si la lista no tiene al menos una spec, si una spec declarada no existe en disco, o si la matriz generada (`docs/compatibility/guarani-rest-paths.md`) o `RutasGuarani.java` difieren de lo que sale de las specs y del codigo.

- API propia demo: `contracts/demo-v1.yaml` (OpenAPI 3, `/api/demo/v1`).
- Conocimiento: `contracts/knowledge-v1.yaml` (OpenAPI 3, fuera de la auditoria de paridad).
- Guarani /rest v1: `docs/inventory/specs/guarani_v1.json` (Swagger 2.0, basePath `/guarani/rest/v1`).
- Guarani /rest v2: `docs/inventory/specs/guarani_v2.json` (Swagger 2.0, basePath `/guarani/rest/v2`).

## Validar contracts/demo-v1.yaml (OpenAPI 3.x)

- Herramienta fuera del repo: `/run/media/linsaftw/SDD/work/tools/openapi` (`@redocly/cli` + `yaml`). No se usa `package.json` ni lockfiles del repo.
- Instalar (una vez): `mkdir -p /run/media/linsaftw/SDD/work/tools/openapi && cd $_ && npm init -y && npm i @redocly/cli yaml`.
- Lint: `scripts/contratos/validar-openapi.sh [CONTRATO]`. Exit 0 = sin errores (avisos no fallan); exit 2 = herramienta o contrato ausente, con mensaje de instalacion. Ruta alternativa: `SIU_OPENAPI_TOOLS=<dir>`.
- Estado medido 2026-12-05: antes 0 errores / 10 avisos (falta `info.license`, 8 operaciones sin `operationId`, componente `Error` sin uso); despues 0 errores / 0 avisos.
- Test de respuestas: `cd backend-node && SIU_TEST_DB_ADMIN_URL=<url PG 17> npx vitest run tests/contratos` (10/10). Sin base de test el test falla al arrancar.
- Rutas: `scripts/diff/cobertura-rutas.sh` debe salir 0.
