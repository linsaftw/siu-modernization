# Infra: peticiones al coordinador (no editadas por infra)

Archivos fuera de ownership de infra que hacen falta para cerrar el stack. Requieren cambio del coordinador o del modulo dueno.

## 1. Dependencias (pom.xml, coordinador)
- `io.micrometer:micrometer-registry-prometheus` (version gestionada por el BOM de Spring Boot 4.0.10). Necesaria para `/actuator/prometheus`, ya expuesto en `docker-compose.yml`.
- Opcional: ninguna para logging estructurado. Spring Boot 4 lo trae con `LOGGING_STRUCTURED_FORMAT_CONSOLE=ecs` (ya puesto en el Dockerfile y compose).

## 2. Seguridad: health probes sin autenticacion (modulo acceso / comun)
`docker-compose.yml` y el healthcheck del backend consultan `GET /actuator/health/readiness` sin credenciales. Con `spring-boot-starter-security` el valor por defecto exige autenticacion, asi que el contenedor quedaria `unhealthy` y `make demo` fallaria en `--wait`.
- Pedido: un `SecurityFilterChain` que permita `GET /actuator/health/liveness` y `/actuator/health/readiness` (solo esas rutas, sin detalles), manteniendo el resto de `/actuator/**` autenticado.

## 3. Propiedades de actuator y logging (application.properties, coordinador)
Hoy se pasan por variables de entorno en compose/Dockerfile (`MANAGEMENT_*`, `LOGGING_STRUCTURED_FORMAT_CONSOLE`). Para que los tests y el perfil local no dependan de compose, pedimos moverlas a `application.properties`:
```
management.endpoints.web.exposure.include=health,info,metrics,prometheus
management.endpoint.health.probes.enabled=true
management.endpoint.health.show-details=never
management.info.env.enabled=false
logging.structured.format.console=ecs
server.shutdown=graceful
```
`ActuatorExposureIT` ya fija las mismas propiedades via `@SpringBootTest(properties=...)`.

## 4. Testcontainers por defecto (comun)
`backend/src/test/java/ar/linsaftw/demo/TestcontainersConfiguration.java` usa `postgres:latest` (flotante, viola el contrato de imagen fijada). Pedido: `postgres:17.12-alpine3.23@sha256:57a828ad76b719bbed499fc30f71754bbe37d78c8c4c990a1a2096380b8d7ca5`.

## 5. .gitignore (coordinador)
Agregar `.env` (secretos locales de compose). `.env.example` si se versiona. Hoy solo estan ignorados `.artifacts/`, `target/`, `node_modules/`, `upstream/`.

## 6. Contrato G03 (inscripcion, contracts/demo-v1.yaml)
`benchmarks/k6/g03-last-seat.js` usa una ruta PROPUESTA y payload PROPUESTO:
- ruta: `POST /api/demo/v1/inscripcion/ofertas/{offeringId}/inscripciones`
- header: `Idempotency-Key` (requerido por SPEC G02)
- cuerpo: `{ "solicitudId": string, "alumnoRef": string }`
- respuestas esperadas: `201` (cupo tomado) y `409` (sin cupo / ya inscripto). Cualquier otra respuesta cuenta como `g03_unexpected`.
- Sembrar una oferta `demo-ultimo-cupo` con 1 cupo en la fixture de inscripcion (rango de migracion 400-499). Hoy no existe: `make benchmark` fallara hasta que inscripcion la provea. Se puede sobrescribir con `BENCH_G03_PATH` y `BENCH_OFFERING_ID`.
- Pedido: el modulo inscripcion confirma o corrige ruta y payload en el contrato; infra ajusta el script.

## 7. Seed de dominio (modulos)
`deploy/seed/0001_seed_marker.sql` es solo un marcador de dataset sintetico. Cada modulo agrega su fixture como `deploy/seed/01NN_<modulo>.sql` (o `fixtures/` si QA lo define). El script no re-aplica archivos cambiados: crear un archivo nuevo.

## 8. Imagenes (verificadas por digest contra Docker Hub el 2026-12-03)
| uso | imagen | digest |
|---|---|---|
| db | postgres:17.12-alpine3.23 | sha256:57a828ad76b719bbed499fc30f71754bbe37d78c8c4c990a1a2096380b8d7ca5 |
| build backend | eclipse-temurin:25.0.5.1_2-jdk-noble | sha256:847485bed395e7159821278f62e75615f5ecb3b963d81f39c0cb768af7d96215 |
| runtime backend | eclipse-temurin:25.0.5.1_2-jre-noble | sha256:04c0a4b8142d7076cdf29a1620086935887ecb45568a24fb881234863a94ef7a |
| build web | node:24-bookworm-slim | sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f |
| runtime web | nginxinc/nginx-unprivileged:1.29.8-alpine3.23 | sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6 |
| k6 | grafana/k6:1.8.3 | sha256:2cd9cd09e4119340a122aaf06f30cf3009c19db23b87954909fba0d3eda58e08 |

Acciones de GitHub en `ci.yml` fijadas por commit SHA: checkout v5, setup-java v5, setup-node v5.

## 9. Gaps abiertos de infra
- `make demo`, `make verify`, `make reset-demo` y `make benchmark` no se ejecutaron end-to-end (solo `mvnw test-compile`, `bash -n`, `docker compose config`). Falta correrlos cuando los items 2 y 3 esten resueltos.
- k6 no instalado en el host; `benchmark.sh` usa la imagen fijada.
- No hay perfiles dev/prod separados mas alla de `docker-compose.dev.yml` y `DEMO_PROFILE` (no existen `application-demo.properties` ni `application-dev.properties`).
- Backup/restore y reconciliacion de datos: fuera de alcance de este paso.

## Pedido 2026-12-05: limpiar .artifacts de siu-toba-modern (permisos root)

- Ruta: `/run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-toba-modern/.artifacts` (3,0 GB).
- Problema: 17 entradas root no legibles por el usuario `linsaftw` (`find ... ! -readable` = 17). Impiden limpiar espacio desde el repo.
- Peticion exacta (requiere sudo del dueno, no ejecutado por el agente): `sudo rm -rf /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-toba-modern/.artifacts`
- Alternativa si se quieren conservar evidencias: `sudo chown -R linsaftw:linsaftw /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-toba-modern/.artifacts` y luego borrar solo lo viejo.
- Motivo: la raiz (`/`, donde esta el home) tiene 29 GB libres al 94
## Pedido 2026-12-05: limpiar .artifacts de siu-toba-modern (permisos root)

- Ruta: `/run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-toba-modern/.artifacts` (3,0 GB).
- Problema: 17 entradas root no legibles por `linsaftw` (`find ... ! -readable` = 17). Impiden limpiar espacio desde el repo.
- Peticion exacta (requiere sudo del dueno; el agente no la ejecuto): `sudo rm -rf /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-toba-modern/.artifacts`
- Alternativa si se quieren conservar evidencias: `sudo chown -R linsaftw:linsaftw /run/media/linsaftw/SDD/GitHub/LinsaFTW/SIU/modern/siu-toba-modern/.artifacts` y luego borrar solo lo viejo.
- Motivo: la raiz `/` (donde esta el home) tiene 29 GB libres con uso del 94 por ciento. La guarda de `scripts/dev.sh` usa MIN_GB=12 y aun no se alcanza, pero conviene liberar antes.
