# Pedidos del modulo inscripcion (G02, G03)

Rama: `feature/inscripcion`. Migraciones propias: V400, V401 (rango 400-499), rollbacks U400, U401.

## Dependencias (pom.xml, lo edita el coordinador)

Ninguna. El pom actual ya trae todo lo usado: Spring JDBC (`JdbcClient`, via data-jpa), Flyway, Spring Security, `spring-boot-starter-webmvc-test` (MockMvc), `spring-boot-starter-security-test`, `testcontainers-postgresql` y `testcontainers-junit-jupiter`. Verificado con `./mvnw -q -DskipTests compile` y `test-compile`.

## Contrato OpenAPI (contracts/demo-v1.yaml, lo edita el coordinador)

Rutas nuevas bajo `/api/demo/v1/inscripcion`:

| Metodo | Ruta | Notas |
|---|---|---|
| GET | `/ofertas?page&size` | size 1-100, page 0-10000 |
| POST | `/solicitudes` | header `Idempotency-Key` obligatorio (1-128, `[A-Za-z0-9._:-]`); cuerpo `{"ofertaId"}`; 201 confirmada (Location), 202 en lista de espera; repetida: misma respuesta + `Idempotent-Replayed: true`; mismo key con otro cuerpo: 422 |
| GET | `/solicitudes?page&size` | historial del alumno |
| POST | `/solicitudes/{id}/cancelacion` | baja reversible dentro del plazo `baja_hasta` de la oferta; promueve al primero de la espera |
| POST | `/solicitudes/{id}/reactivacion` | solo si hay cupo; 409 `cupo_agotado` si no |
| GET | `/solicitudes/{id}/recibos` | recibos INSCRIPCION/ANULACION con `sha256` del contenido |
| GET | `/lista-espera` | espera activa con posicion actual |
| DELETE | `/lista-espera/{id}` | 204 |

Errores: ProblemDetail con `codigo`. Codigos: `idempotency_key_invalida` (400), `pagina_invalida`, `tamano_pagina_invalido` (400), `sin_identidad_alumno` (401), `oferta_no_encontrada`, `solicitud_no_encontrada`, `espera_no_encontrada` (404), `clave_con_otro_cuerpo`, `oferta_cerrada`, `requisitos_no_cumplidos`, `fuera_de_plazo_baja` (422), `ya_inscripto`, `ya_en_lista_espera`, `no_activa`, `no_cancelada`, `cupo_agotado`, `no_en_espera`, `idempotencia_en_curso` (409), `bloqueo_no_disponible` (503 con Retry-After).

## Acceso (G04): identidad de sesion

El modulo no define login ni SecurityFilterChain. Pedido: el principal autenticado del alumno debe implementar `ar.linsaftw.demo.inscripcion.IdentidadAlumno` (`institucionId()`, `alumnoId()`). El tenant sale solo de ahi. Sin ese principal la API responde 401. Pedido: reglas CSRF y de rol ALUMNO para `/api/demo/v1/inscripcion/**`.

## Comun: datasource y Testcontainers

1. `application.properties` no tiene `spring.datasource.*`. Hace falta configuracion de PostgreSQL para el arranque real (`make demo`). Las pruebas del modulo lo inyectan con `@DynamicPropertySource`.
2. `backend/src/test/.../TestcontainersConfiguration.java` usa `postgres:latest`. CONTRACTS fija PostgreSQL 17. Pedido: cambiar a `postgres:17`. Mi modulo usa `postgres:17` explicito.

## Catalogo (G07) y notas (G06): puertos provisionales

- `inscripcion_oferta` (cupo total, ocupado, plazo de baja) y `inscripcion_requisito` son provisionales. El maestro de oferta y comisiones es de catalogo (rango 200-299). Pedido: catalogo expone un puerto de lectura de oferta y cupo, o migra la fuente de verdad y el modulo pasa a leer por puerto.
- `inscripcion_materia_aprobada` es provisional. El dato real es de notas (G06, rango 500-599). Pedido: puerto `MateriasAprobadasPort` del lado de notas.

## Decisiones que necesitan confirmacion

- Reglas de cancelacion reversible: la baja y la reactivacion se permiten hasta `baja_hasta` de la oferta (sin plazo si es NULL). La reactivacion exige cupo libre y ausencia de espera activa. Confirmar con SPEC G02.
- Recibos: el contenido se persiste con su SHA-256 al emitir; no se regenera. Confirmar si el recibo debe llevar numero correlativo por institucion.
- Ubicacion de rollbacks: `backend/src/main/resources/db/rollback/` (fuera de `db/migration`, Flyway no los ejecuta). Confirmar si prefieren `backend/db/rollback/`.
- Idempotency-Key: el alcance es (institucion, alumno, clave). Confirmar que no debe ser global.

## Pendientes del modulo (gaps)

- Tests escritos y compilados, NO ejecutados (instruccion del lote: no correr suite). Falta corrida de `InscripcionConcurrenciaTest`, `InscripcionIdempotenciaTest`, `InscripcionCancelacionTest`, `InscripcionApiTest`, `InscripcionAuditoriaTest`.
- Medicion p50/p95/p99 de G03 (k6/Locust) no hecha.
- Datos sinteticos: fixtures deterministas (semilla 2027) en `fixtures/` no existen aun; las pruebas crean datos SYN-* por cuenta propia.
- CSRF, rate limit por alumno y CSP de la API quedan para acceso y comun.
