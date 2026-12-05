# Campus Abierto Demo (siu-modernization)

Demo **sintética** de un campus universitario (preinscripción, inscripción, catálogo, notas, acceso, interoperabilidad, tablero, simulador, pagos sandbox y un pipeline de tickets). El objetivo es probar una arquitectura y un conjunto de flujos con datos ficticios, no reemplazar ni conectar un sistema de producción.

> **Aviso.** Este proyecto **no es un producto oficial del SIU** (Sistema Informático Universitario) ni tiene afiliación, aval o convenio con el SIU, la Universidad, el Ministerio ni con SIU-Toba. La marca de la interfaz es "Campus Abierto Demo" y no usa logos del SIU. Ver [NOTICE](NOTICE) y [LICENSE](LICENSE).

## Qué hay en el repositorio

| Carpeta | Contenido |
|---|---|
| `backend/` | API Spring Boot 4.0.10 sobre Java 25 (Maven Wrapper), Flyway, PostgreSQL 17. Un paquete por módulo bajo `ar.linsaftw.demo`. |
| `frontend/` | SPA React 19 + TypeScript + Vite 8 (versiones según `frontend/package.json`). Una carpeta por módulo en `src/features/`. |
| `e2e/` | Playwright + axe (WCAG 2.2 AA) en viewports 360, 768 y 1440. |
| `fixtures/`, `backend/src/main/resources/fixtures/` | Datos sintéticos deterministas (semilla 2027). |
| `scripts/` | `seed-demo.sh` (seed idempotente) y `benchmark.sh`. |
| `benchmarks/` | Scripts k6 (G03, último cupo). Sin resultados versionados. |
| `docker-compose.yml`, `docker-compose.dev.yml`, `deploy/` | Stack local: PostgreSQL, backend, web (nginx). Imágenes fijadas por tag y digest. |
| `docs/` | Especificación (`SPEC.md`), contratos entre módulos (`CONTRACTS.md`), inventarios, ADRs, matriz de compatibilidad y evidencia. |
| `.github/workflows/ci.yml` | CI: `mvn verify`, build y test del frontend, validación de compose y build de imágenes. |

Módulos del backend (un paquete por dominio):

- `acceso` (G04): cuentas de demo, sesiones HTTP-only, CSRF, recuperación con token de un solo uso, límite de tasa.
- `preinscripcion` (G01): borradores por pasos con autosave y envío.
- `inscripcion` (G02, G03): solicitudes con `Idempotency-Key`, cupos con bloqueo en PostgreSQL, lista de espera, recibos y auditoría append-only.
- `catalogo` (G07): carreras, planes, materias, correlatividades, periodos, comisiones, turnos y certificados.
- `notas` (G06): escalas y calificaciones con `BigDecimal`, actas con cierre y reapertura, correcciones auditadas, exportación CSV.
- `araucano` (A01): catálogos de instituciones y títulos, exportación por período sobre fuente sintética.
- `interop` (W01): ingesta de lotes sintéticos (fuentes Guaraní, Araucano, Mapuche, Pilagá y Kolla), linaje, calidad, cuarentena y replay.
- `tablero` (W02): indicadores agregados con supresión de grupos pequeños (k=5), CSV y diccionario.
- `simulador` (W03): escenarios de horas docentes con restricciones y corridas.
- `pagos` (E01): orden de pago en sandbox extranjero, webhook firmado de sandbox, documento y conciliación.
- `tickets` (AI01): pipeline sintético triage, reproducción, test rojo, parche, test verde y borrador de PR, con decisión humana.

## Requisitos

- Linux con Docker y `docker compose`.
- JDK 25 (para `./mvnw` fuera de Docker) y Node 24 (para el frontend).
- No hace falta ninguna credencial real: todos los valores de `.env.example` son sintéticos.

## Puesta en marcha

La operación disponible y sus límites están documentados en [docs/runbook/RUNBOOK.md](docs/runbook/RUNBOOK.md). El backend Node es el runtime operativo por defecto; Java queda como oráculo de referencia y no implica compatibilidad validada. Gates y resultados vigentes: [docs/PROJECT_STATE.md](docs/PROJECT_STATE.md) y [docs/STATUS.md](docs/STATUS.md).

Quickstart (probado en esta pasada, HEAD `93d5b96`):

```sh
make help         # lista todos los comandos
make bootstrap    # .env sintético desde .env.example + npm ci del frontend (con lock)
make verify       # backend + frontend + e2e, cada uno con reporte; falla si alguno no pasa
make demo         # db + backend + web con compose y seed idempotente
make demo-down    # baja el stack demo sin borrar volúmenes
```

`make verify` delega en `scripts/dev.sh verify`: un lock único, guarda de disco y un run-id por gate. Estado real de cada gate: `make status`.

Verificado en esta pasada: `make help`, `make verify` (PASS, backend 223, frontend 188, e2e 129 con 123 pasan y 6 skip por diseño). **NOT_RUN:** `make demo` y `make demo-down` no se corrieron en esta pasada, por el lock y los puertos del coordinador. Antes de presentar, correrlos y pegar el resultado. `make reset-demo CONFIRM=yes` borra el volumen de la base de demo: no usar sin confirmar.

Puertos: el compose publica sólo en loopback. `DEMO_WEB_PORT` (8088 en `.env.example`) para la web y `DEMO_APP_PORT` (8080 en `.env.example`) para la API. Cada máquina puede cambiarlos en su `.env` local, que está excluido de git.

`.env` no se versiona. No lo copies a issues, commits ni capturas.

## Estado de verificación

El estado real por operación está en [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) y el detalle por caso (fuente, síntoma, reproducción, test, commit, resultado y limitación) en [docs/EVIDENCE.md](docs/EVIDENCE.md).

Resumen a 2026-12-04 (HEAD `93d5b96`), corrida real de `make verify`:

- **Backend:** PASS, 223 tests, 0 fallos (run `20261204T044617Z-148172-backend`).
- **Frontend:** PASS, 188 tests vitest (run `20261204T044617Z-148172-frontend`).
- **E2E (Playwright + axe):** PASS, 129 casos: 123 pasan, 0 fallos, 6 skip por diseño (G01 wizard y G02 sólo en escritorio-1440). Run `20261204T044617Z-148172-e2e`. Detalle en `docs/EVIDENCE.md`.
- **Compat:** FAIL. El gate `compat` no tiene tests que coincidan con `*Compat*, *Toba*` (`docs/COMPATIBILITY.md`).
- **Tests que no corren en `mvn verify`:** `NotasFlujoIT` y `TicketPipelineIT` (sufijo `IT`, sin configuración de failsafe). Su resultado es NOT_RUN.
- **Benchmarks:** las dos corridas en `.artifacts/benchmarks/` fallaron (login de setup 429 y tasas de fallo de lectura altas). No hay números válidos. Ver [docs/BENCHMARKS.md](docs/BENCHMARKS.md).
- **Frontend build y tests:** no ejecutados en esta pasada.
- **API REST Guaraní v1/v2:** no implementada ni verificada. Ver COMPATIBILITY.
- **Fork de Toba (PHP):** no implementado. El repo no contiene código PHP.
- **Benchmarks, SECURITY.md, SBOM versionado, OpenAPI validado:** pendientes.

## Limitaciones conocidas

- No hay conexión con sistemas reales. Todos los adaptadores de origen son sintéticos (`interop/adaptadores/FuenteSinteticaAdapter`).
- La exportación de Araucano produce contenido de demo, no los archivos oficiales 0, 1, 2, 3 y 13. El layout oficial no es público (ver `docs/inventory/contratos-api.md` §7).
- SSO OIDC/SAML no está implementado. La autenticación es local, con credenciales ficticias.
- La carpeta `contracts/` (OpenAPI de `/api/demo/v1`) está vacía.
- Las pruebas de Testcontainers usan la etiqueta `postgres:17` sin digest. El compose sí fija `postgres:17.12-alpine3.23` con digest.
- El árbol de trabajo tenía cambios sin commitear al momento de esta documentación. La referencia de commits en EVIDENCE es `941232e`.

## Documentación

- [docs/SPEC.md](docs/SPEC.md): mandato de ingeniería, alcance y gates.
- [docs/CONTRACTS.md](docs/CONTRACTS.md): reglas de ownership, namespaces, migraciones y lockfiles.
- [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md): matriz operación/estado.
- [docs/EVIDENCE.md](docs/EVIDENCE.md): evidencia por caso G01 a AI01.
- [docs/adr/](docs/adr/): decisiones de arquitectura.
- [docs/inventory/](docs/inventory/): inventarios de contratos, licencias, baseline Toba, amenazas STRIDE y casos públicos.
- [CHANGELOG.md](CHANGELOG.md), [NOTICE](NOTICE), [LICENSE](LICENSE).

## Licencia

El código propio del repositorio se publica como código abierto bajo Apache License 2.0 (decisión del titular, 2026-12-04). Los componentes de terceros conservan sus propios términos (en particular SIU-TOBA, con "LICENCIA DE USO" propia). Ver [LICENSE](LICENSE) y [NOTICE](NOTICE).

## Repositorio hermano

La compatibilidad con Toba se mide en [linsaftw/siu-toba-modern](https://github.com/linsaftw/siu-toba-modern) (fork con atribucion; paridad en `modern/PARITY.md`, hoy menor al 1%). Guarani REST solo es compatible en status/info; el resto responde 501.
