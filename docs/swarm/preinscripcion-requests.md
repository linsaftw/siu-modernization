# Pedidos del módulo preinscripcion (G01)

Estado: backend implementado y compila (main y test). Sin cambios en pom.xml, package-lock.json, contracts/ ni comun/.

## Para el coordinador (contracts/demo-v1.yaml y OpenAPI)

Endpoints nuevos bajo `/api/demo/v1/preinscripcion/borradores` (ninguno en `/rest/v1|v2`):

- `POST /` crear o reanudar borrador por período y programa (201 nuevo, 200 existente, 409 si ya hay envío).
- `GET /` listar borradores del titular.
- `GET /{id}` detalle y reanudación (campos, pasos con pendientes, versión).
- `PUT /{id}/pasos/{paso}` autosave de un paso; body `{version, campos}`; 409 con `versionActual`; 422 con `errores`.
- `POST /{id}/enviar` envío idempotente; body `{version}`; respuesta `{confirmacion, reenvio}`.
- `GET /{id}/confirmacion` confirmación con verificación SHA-256 recalculada.

Los errores usan ProblemDetail (`application/problem+json`) con propiedades `errores` y `versionActual`.

## Migraciones

- `backend/src/main/resources/db/migration/V300__preinscripcion_borrador.sql` (rango 300-399).
- Reversa documentada en `backend/src/main/resources/db/rollback/U300__preinscripcion_borrador.sql`.

## Pedidos a otros módulos

1. **acceso (G04) / comun**: el módulo toma la identidad de `java.security.Principal`. Falta la cadena de seguridad de la API: hoy aplica la configuración por defecto de Spring Security, que redirige (302) a login para peticiones anónimas. Se pide 401 JSON para `/api/demo/v1/**` y la estrategia de CSRF para la SPA.
2. **catalogo (G07)**: hoy `periodo` y `programa` sólo se validan por patrón (`^[A-Z0-9-]{2,20}$`). Falta verificar que la oferta exista y que el período esté abierto (fecha de cierre). Pregunta: ¿qué endpoint o tabla expone la oferta?
3. **comun**: el módulo define el bean `Clock` `relojPreinscripcion` (zona America/Argentina/Buenos_Aires). Si comun publica un `Clock`, hay que quitar el bean local para evitar ambigüedad.
4. **Infra de tests**: `backend/src/test/java/ar/linsaftw/demo/TestcontainersConfiguration.java` usa `postgres:latest`, y SPEC fija PostgreSQL 17. El módulo usa su propia configuración `PreinscripcionPostgresConfiguracion` con `postgres:17`. Pregunta al coordinador: ¿se unifica en la configuración común?
5. **Frontend**: no hay UI en `frontend/src/features/preinscripcion`. Hace falta una pantalla de pasos con autosave, reanudación y confirmación, y el cliente debe enviar `version` en cada PUT.

## Decisiones de dominio (para revisión)

- Autosave: lo que se guarda siempre tiene formato válido. Los campos vacíos o incompletos se admiten y figuran como `pendientes`. Un valor con formato inválido responde 422 y no se guarda.
- Envío: exige todos los obligatorios y las dos declaraciones en verdadero. Repetir el envío devuelve la misma confirmación (`reenvio: true`) y no crea otra.
- Índices únicos: un borrador activo y una preinscripción enviada por titular, período y programa.
- Huella: SHA-256 sobre datos canónicos. Se guarda al enviar y se recalcula al consultar la confirmación (`coincide`).
- Documentación: sólo declaraciones y observaciones. No hay carga de archivos.

## Gaps conocidos

- Sin pruebas ejecutadas: sólo se verificó la compilación de main y test, según lo pedido.
- Sin frontend (ver punto 5).
- Código de confirmación: 8 caracteres de 32 símbolos, sin reintento ante colisión (probabilidad despreciable, pero sin manejo explícito; el índice único devolvería 409).
- Sin límite de intentos de autosave ni rate limit (corresponde a G04).
