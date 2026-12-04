# catalogo (G07): pedidos al coordinador

Estado: backend implementado y compila (`main` y `test-compile`). Tests escritos, no ejecutados en esta sesion (suite global no corrida por instruccion).

## Contrato (contracts/demo-v1.yaml, solo coordinador)

Base: `/api/demo/v1/catalogo`. Endpoints:

- `GET/POST /carreras`, `GET/POST /carreras/{carreraId}/planes`
- `GET/POST /planes/{planId}/materias`
- `GET/POST /planes/{planId}/correlativas`, `POST /planes/{planId}/evaluacion-cursada`
- `GET /turnos`, `GET/POST /periodos`
- `POST /materias/{materiaId}/periodos/{periodoId}/comisiones`, `GET /periodos/{periodoId}/comisiones?materiaId=`
- `GET /comisiones/{id}`, `POST /comisiones/{id}/cupo/reservas`, `POST /comisiones/{id}/cupo/liberaciones`
- `POST /certificados`, `GET /certificados/{codigo}/verificacion`

Errores: `application/problem+json` (ProblemDetail). Estados usados: 400, 404, 409, 422.
DTOs en `CatalogoDtos.java`. Pendiente de OpenAPI: sin paginacion en listados.

## Dependencias (pom.xml, solo coordinador)

Ninguna nueva. Usa lo ya declarado: JPA, Flyway, webmvc, validation, security, Testcontainers.
Nota: el codigo usa `tools.jackson` (Jackson 3, incluido por Spring Boot 4).

## Comun / configuracion

1. `comun` `TestcontainersConfiguration` usa `postgres:latest`. El contrato fija PostgreSQL 17. Catalogo usa `postgres:17` en su propia clase `CatalogoTestDatabase`. Pedido: fijar `comun` en 17.
2. Manejo de errores: catalogo tiene `@RestControllerAdvice(basePackageClasses = CatalogoException.class)`. Pedido: que `comun` defina el formato unico de error y catalogo lo adopte.
3. Seguridad: catalogo no define reglas de autorizacion. Las escrituras (POST) deben quedar para rol ADMIN o analista segun acceso. Pedido a `acceso`: regla para `/api/demo/v1/catalogo/**`.
4. Propiedades opcionales (application.properties, coordinador): `catalogo.seed.enabled` (default ausente = desactivado), `catalogo.seed.file` (default `../fixtures/catalogo/seed-2027.json`), `catalogo.institucion` (default `DEMO-UNIV`).

## Migraciones y rollback

- `backend/src/main/resources/db/migration/V200..V203` (rango 200-299).
- Reversa en `backend/db/rollback/U200..U203`. Ejecutar en orden inverso (U203 primero). Flyway community no tiene undo.

## Gaps conocidos

- Integracion con inscripcion (G02/G03): catalogo expone reserva y liberacion atomicas de cupo (UPDATE condicional). La idempotencia por clave y la lista de espera pertenecen a `inscripcion`. Pedido a `inscripcion`: llamar a `POST .../cupo/reservas` dentro de su transaccion de inscripcion.
- Sin cerrar/abrir comision (`estado` solo ABIERTA desde la creacion).
- Certificados: solo `PLAN_DE_ESTUDIOS`. Constancias de materias con notas dependen de `notas`/`inscripcion`.
- Historial academico y correlativas de rendir/aprobar: no implementados (solo cursada).
- Frontend `features/catalogo` no tocado (fuera de mi paquete).
- Autorizacion por rol: pendiente en `acceso`.

## Datos

`fixtures/catalogo/seed-2027.json`: 2 carreras sinteticas (TDS, LCD), 17 materias, 2 periodos. Comisiones generadas con `java.util.Random(2027)` en `CatalogoSeeder`; conteo esperado 34 comisiones (20 en 2027-1C, 14 en 2027-2C). Legajos de certificados restringidos a `DEMO-nnnn` por regex en API y en CHECK de base.
