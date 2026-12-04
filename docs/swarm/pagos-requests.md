# Modulo pagos (E01): pedidos al coordinador

Rama: `feature/pagos`. Rangos usados: V1000-V1001 (migraciones), U1000-U1001 (rollback en `backend/src/main/resources/db/rollback/`).

## 1. contracts/demo-v1.yaml (solo coordinador)

Agregar estas operaciones bajo `/api/demo/v1/pagos`:

| Metodo | Ruta | Acceso | Respuestas |
|---|---|---|---|
| POST | `/ordenes` | autenticado; cabecera `Idempotency-Key` (8-64 chars `[A-Za-z0-9._:-]`) | 201 creada, 200 misma clave y mismo cuerpo, 400, 422 `IDEMPOTENCY_KEY_REUSED`, `MONEDA_NO_PERMITIDA`, `MONTO_FUERA_DE_RANGO` |
| GET | `/ordenes/{id}` | dueno de la orden, ROLE_ADMINISTRADOR, ROLE_ANALISTA; resto 404 | 200, 404 `ORDEN_NO_ENCONTRADA` |
| GET | `/ordenes/{id}/documento` | igual que arriba | 200 `tipo` CONFIRMACION o ESTADO, 500 `DOCUMENTO_INTEGRIDAD` |
| GET | `/conciliacion?desde=&hasta=` | ROLE_ADMINISTRADOR, ROLE_ANALISTA; resto 403 | 200 `cuadra`, totales por moneda, 400 si desde > hasta |
| POST | `/webhooks/sandbox` | sin sesion; firma HMAC (cabeceras abajo) | 200 APLICADO/DUPLICADO/IGNORADO_ESTADO, 401 `FIRMA_INVALIDA`, 404 REFERENCIA_DESCONOCIDA, 409 REQUIERE_REVISION, 422 RECHAZADO_MONTO, 503 WEBHOOK_NO_CONFIGURADO |

Esquemas: los montos son texto decimal exacto (`"120.50"`). Errores como ProblemDetail con propiedad `codigo`.

Webhook: cabeceras `X-Sandbox-Timestamp: <epoch s>` y `X-Sandbox-Signature: v1=<hex>`, donde hex = HMAC-SHA256(secreto, timestamp + "." + cuerpo crudo). Tolerancia 300 s. Cuerpo JSON: `{"eventId","tipo" (payment.succeeded | payment.failed),"referencia","monto","moneda"}`. El nombre de campos (camelCase) es propuesta: confirmar con el contrato del proveedor sandbox elegido (STRIDE S-04 lo marca como hipotetico).

## 2. Seguridad (acceso / coordinador)

- `PagosSecurityConfig` define dos `SecurityFilterChain`: webhook (`/api/demo/v1/pagos/webhooks/**`, permitAll, CSRF off, orden mas alto) y una cadena de respaldo para el resto de la API (autenticado, httpBasic, formLogin). La cadena de respaldo reemplaza el default de Spring Boot, que se desactiva cuando existe cualquier `SecurityFilterChain`. Pedido: el modulo acceso debe absorber la cadena global y borrar `pagosApiFallbackChain`.
- Roles usados: `ROLE_ALUMNO` (no verificado a nivel de endpoint para crear orden: cualquier autenticado), `ROLE_ADMINISTRADOR`, `ROLE_ANALISTA`. Pedido a acceso: confirmar nombres de rol.

## 3. Configuracion (coordinador: application*.properties, compose, secret store)

- `demo.pagos.webhook-secret` (env `DEMO_PAGOS_WEBHOOK_SECRET`): sin valor, el webhook responde 503. No commitear valores.
- `demo.pagos.tolerancia-segundos` (default 300).
- `demo.pagos.seed-enabled` (default false). Activar en perfil demo para sembrar 3 ordenes del fixture `fixtures/pagos/sandbox-pasarela-2027.json` (idempotente).
- Bean `Clock` declarado en `PagosConfig` con `@ConditionalOnMissingBean(Clock.class)`. Si otro modulo declara `Clock`, conviene moverlo a un modulo comun.
- Fixture de recursos en `backend/src/main/resources/fixtures/pagos/`. Si el coordinador prefiere `fixtures/` en la raiz, mover el archivo y cambiar `PagosConfig.FIXTURE_CLASSPATH`.

## 4. Dependencias

Ninguna nueva. Se usan `spring-boot-starter-data-jpa` (JdbcClient), flyway, security, validation, webmvc y las de test ya presentes (testcontainers-postgresql, spring-boot-webmvc-test, spring-security-test). No se pidio cambio en `pom.xml`.

## 5. Gaps conocidos

- Compilacion de main y test OK (`./mvnw -o -DskipTests test-compile`). Los tests de integracion (`PagosIntegracionTest`, Testcontainers PostgreSQL 17) estan escritos y no ejecutados, por regla del modulo. Pendiente de la gate del integrador.
- Sin pantalla de checkout ni UI en `frontend/src/features/pagos` (no es parte de este paquete). Pendiente E2E Playwright E01.
- Sin tabla de auditoria de cambios de orden fuera del sandbox; sin reversa automatica de acreditaciones.
- Sin conversion de moneda: cada asiento queda en la moneda de la orden (por moneda en la conciliacion).
- Idempotencia de webhook: si un evento rechazado por monto se reenvia, queda como duplicado (decision documentada: el registro del evento se conserva).
- Sin rollback automatico: U1000 y U1001 son manuales (Flyway community).
- Proveedor sandbox ficticio "SANDBOX-PAY-GLOBAL" (fixture). Ningun proveedor real, sin tarjetas ni datos de pagador reales.
