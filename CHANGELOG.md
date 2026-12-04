# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). El proyecto no tiene versiones ni tags publicados (`git tag` vacío). Las entradas siguen el historial de commits en orden cronológico. Los hashes son de `git log` al 2026-12-03.

## [Sin publicar] - 2026-12-04

### Añadido

- `docs/PROJECT_STATE.md`: estado vivo con SHA `163ce2c`, fases A-D y gates en `NOT_RUN` (no se ejecutaron).
- `docs/STRIDE.md`: amenazas con control y test asociado. Los tests quedan `NOT_RUN` salvo indicacion.
- ADR 0018 (migracion, compatibilidad, privacidad, testing) y ADR 0019 (scripts y documentacion viva).

### Pendiente

- Reglas, skills y agentes nuevos para Node y gate batch; `README` en espanol con limites; `docs/EVIDENCE.md` por requisito. No incluidos en esta pasada.

## [Sin publicar] - 2026-12-03

Todos los commits son del 2026-12-03 (fecha de la primera fase de inventario). Las entradas no implican que la función esté verificada; el estado real está en `docs/COMPATIBILITY.md` y `docs/EVIDENCE.md`.

### Añadido

- Gate 0: registro de fuentes y mandato de ingeniería (`7f5d029`).
- Fase 1: inventario de licencias, contratos API Guaraní v1 y v2, baseline Toba, casos públicos y STRIDE (`1364d31`).
- Esqueleto backend (Spring Boot, contratos, Makefile) (`aa2333f`) y frontend (`b112c99`).
- Tablero W02: agregados con supresión k=5, CSV y API con diccionario (`59d0a99`, `eb739ee`).
- Simulador W03: esquema V900, cálculo y API, pruebas con PostgreSQL 17 (`2741835`, `2d63467`, `95801a5`).
- Notas G06: escala con BigDecimal, actas con cierre y reapertura, correcciones auditadas, exportación (`19df7b6`).
- Interoperabilidad W01: fuentes sintéticas, linaje, calidad, deduplicación, cuarentena y replay (`4592d95`).
- Pagos E01: sandbox de pago extranjero con fixture, idempotencia y conciliación (`9ebde2b`).
- Araucano A01: catálogos, fuente sintética y exportación por período (`ace0349`).
- Preinscripción G01: borrador con pasos y autosave (`f60d896`).
- Inscripción G02 y G03: esquema V400 a V401 con auditoría append-only, inscripción idempotente y cupos con bloqueo (`bb34e0e`, `7853a9f`).
- Catálogo G07: migraciones V200 a V203 con rollbacks, dominio, API y pruebas (`dd92523`, `aadda05`, `00f3726`).
- Acceso G04: cuentas, recuperación con token de un solo uso, sesión (`f65e764`).
- Tickets AI01: pipeline sintético con migración V1100 (`1831a04`).
- UI alumno: flujos de preinscripción, inscripción, notas y recuperación (`e5839e2`).
- UI docente y admin: pantallas con lógica decimal y specs Playwright con axe (`a93f9b7`, `f42338f`, `6aaa714`).
- Infra: imágenes multi-etapa, compose, seed idempotente, `make demo`, `verify`, `benchmark`, `reset-demo`, CI, prueba de exposición de actuator (`dcbd90b`, `e7969ec`, `f451138`).
- Shell de la app, rutas, login y specs E2E (`941232e`).

### Corregido

- Inscripción: espacio faltante antes de `WHERE` en la consulta de lista de espera (`8c6d548`), texto multilínea que quitaba espacios finales (`936675e`), salto de línea en la consulta de solicitudes (`84badcd`).
- Acceso: sesiones vencidas ahora responden 401 y no 200 (`d70d7e5`), handler de 403 explícito (`caccd38`), vencimiento por `ConcurrentSessionFilter` (`84badcd`).
- Pagos: ancho de la columna `naturaleza` para `ACREEDORA` (`c1a8ca3`), cadena de captura redundante quitada (`fdfd673`), un solo bean `Clock` en `comun` (`cb3517d`).
- Simulador: URLs y autenticación de `SimuladorIntegracionTest` (`535c126`).
- Tablero: prueba de no cruce entre instituciones contra grupos publicables (`63e3917`).

### Documentación

- Pedidos de dependencias y contratos de inscripción (`7f458c3`), contratos consumidos por UI docente y admin (`6aaa714`).
- Dossier de evidencia: matriz fuente -> caso -> test -> resultado leída de surefire y junit reales, corrección de `sources.yml` (js-app-launcher, MIT en manifiestos), `docs/UI.md` (especificación del sistema visual propio, sin implementar), `docs/BENCHMARKS.md` (corridas fallidas registradas, sin números válidos), ADR 0006 a 0010 (una cadena de seguridad por módulo con incumplimiento actual en `acceso`, hooks en bash y jq como desviación del addendum, piso PHP 8.3, PostgreSQL 17 fijo, sin fork de Guaraní ni Araucano).

### Pendiente (no implementado)

- Fork PHP de Toba y pruebas diferenciales contra baseline.
- Adaptadores REST `/rest/v1` y `/rest/v2` de Guaraní.
- OpenAPI `contracts/demo-v1.yaml` y su validador.
- Conexión real a Guaraní, Araucano, Mapuche, Pilagá, Kolla, SUDOCU/Araí y SQ.
- SSO OIDC o SAML.
- Resultados válidos de benchmarks k6 (las corridas de `.artifacts/benchmarks/` fallaron; ver `docs/BENCHMARKS.md`).
- `NotasFlujoIT` y `TicketPipelineIT` no se ejecutan en `mvn verify`.
- `docs/SECURITY.md`, SAST, secret scan y SBOM del backend.
- E2E verdes para G05 docente y admin (última corrida registrada: fallida).
