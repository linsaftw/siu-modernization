# ADR 0015: autenticacion HTTP Basic en el namespace compat Guarani

Estado: aceptada (2026-12-04). Reemplaza la decision `permitAll` de ADR 0014 para endpoints con datos.

## Contexto

ADR 0014 dejo el namespace `/guarani/rest/**` stateless y con `permitAll` mientras no hubiera datos.
Al empezar a implementar operaciones con datos (lectura y escritura), `permitAll` dejaria accesible
cualquier operacion del adaptador sin control. El spec de Guarani no declara `security` para status e info,
por lo que esas dos siguen publicas.

## Decision

- Cadena propia (`ConfiguracionAdaptadores`) acotada a `/guarani/rest/**`. Sigue sin catch-all, sin sesion
  (STATELESS), sin CSRF, sin form login ni logout.
- `GET` e `info` de v1 y v2 (`/guarani/rest/v{1,2}/status` y `/info`) son publicos, para cualquier metodo
  (asi un metodo no declarado sigue dando 405 con `Allow`).
- Todo lo demas del namespace exige HTTP Basic con un usuario de servicio sintetico:
  - Propiedades `demo.guarani.compat.usuario` (por defecto `guarani-compat-sintetico`) y
    `demo.guarani.compat.clave` (por defecto `compat-sintetica-2027`). Son datos sinteticos; en un despliegue
    real se sobreescriben por entorno y nunca se versionan valores reales.
  - Usuario en memoria (`InMemoryUserDetailsManager`) con clave codificada por `DelegatingPasswordEncoder`,
    conectado solo a esta cadena mediante `DaoAuthenticationProvider` propio. No es un bean global de
    `UserDetailsService`, asi no interfiere con `acceso`.
- Sin credenciales o con credenciales incorrectas: `401` con cabecera `WWW-Authenticate: Basic`.
  Esto aplica tanto a lectura como a escritura, y se resuelve antes de llegar al controlador.
- Con credenciales correctas, las operaciones sin implementar siguen respondiendo `501
  COMPAT_NO_IMPLEMENTADO` (ADR 0014), y las rutas inexistentes `404`.

## Consecuencias

- Los clientes de compat deben enviar `Authorization: Basic ...`. Las pruebas usan
  `ClienteAccesoPrueba`, que lo agrega por defecto solo a rutas `/guarani/rest/`.
- Sigue sin existir sesion ni cookie en el namespace: el Basic se valida en cada request.
- Pendiente antes de exponer compat a un tercero: rotar credenciales por entorno, y decidir si Basic
  se reemplaza por un mecanismo mas fuerte (ADR futuro). Basic sobre HTTP en claro no es aceptable fuera
  de un canal TLS.

## Verificacion

- `GuaraniSeguridadCompatIntegracionTest`: 401 sin credenciales y con credenciales incorrectas, en una
  lectura (`GET /v1/alumnos`) y una escritura (`POST /v2/cursos`); status sigue en 200 sin credenciales.
- Las pruebas compat existentes siguen con sus aserciones, enviando Basic por defecto.
