# Acceso (G04): pedidos al coordinador y brechas

Rama: `feature/acceso`. Ownership: `backend/src/**/acceso/**`, `db/migration/V100*`, `db/rollback/U100*`.

## Pedidos al coordinador (no editados por este modulo)

1. **Cadenas de seguridad.** `ConfiguracionAcceso` define:
   - `@Order(1)` para `/api/demo/v1/acceso/**` (denegacion por defecto).
   - `@Order(LOWEST_PRECEDENCE)` como catch-all equivalente al valor por defecto de Spring Boot (formLogin + httpBasic, autenticado).
   Cualquier otro modulo que declare un `SecurityFilterChain` debe usar un orden entre 2 y LOWEST-1, o un `securityMatcher` propio, para no quedar sin filtro.
2. **Contrato OpenAPI** (`contracts/demo-v1.yaml`, solo coordinador): agregar las rutas de `docs/swarm` abajo y los codigos de error `CREDENCIALES_INVALIDAS`, `DEMASIADOS_INTENTOS` (429 con `Retry-After`), `TOKEN_INVALIDO`, `CLAVE_NO_VALIDA`, `NO_ENCONTRADO`.
3. **Frontend (SPA):** antes de cada POST/DELETE, llamar `GET /api/demo/v1/acceso/csrf` y enviar la cabecera `nombreCabecera` con el valor `token`. No guardar tokens en `localStorage`.
4. **Configuracion por entorno:** `demo.acceso.cookie-segura` (por defecto `true`), `demo.acceso.url-base-publica` (por defecto `http://localhost:8765`), `demo.acceso.semilla.clave` (clave ficticia de demo, sobreescribible), `demo.acceso.semilla.habilitada`. No requiere cambios en `application.properties`.
5. **Dependencias:** ninguna nueva. Se usan artefactos ya presentes: `spring-boot-starter-security` (`spring-security-crypto` para bcrypt), `spring-boot-starter-data-jpa` (`JdbcClient`), `testcontainers-postgresql`. Las pruebas requieren Docker.
6. **Tablas de otros modulos:** `acc_institucion` pertenece a este modulo (rango 100-199). Si `comun` necesita instituciones, debe referenciarla y no duplicarla.

## Endpoints

| Metodo | Ruta | Acceso | Respuesta |
|---|---|---|---|
| GET | /api/demo/v1/acceso/csrf | publico | 200 token CSRF de la sesion |
| POST | /api/demo/v1/acceso/sesiones | publico + CSRF | 200 sesion (cookie HttpOnly/Secure/SameSite=Strict), 401, 429 |
| GET | /api/demo/v1/acceso/sesion | autenticado | 200 usuario/rol/institucion, 401 |
| DELETE | /api/demo/v1/acceso/sesiones | autenticado + CSRF | 204 |
| POST | /api/demo/v1/acceso/recuperaciones | publico + CSRF | 202 mensaje uniforme, 429 |
| POST | /api/demo/v1/acceso/recuperaciones/confirmaciones | publico + CSRF | 204, 400 TOKEN_INVALIDO, 400 CLAVE_NO_VALIDA, 429 |
| GET | /api/demo/v1/acceso/usuarios | ADMIN | 200 lista de la propia institucion |
| GET | /api/demo/v1/acceso/usuarios/{id} | ADMIN | 200, 404 si es de otra institucion |
| GET | /api/demo/v1/acceso/analisis/resumen | ANALISTA o ADMIN | 200 conteos por rol, sin filas |

## Brechas conocidas

- **Verificacion de Origin (T-07):** no implementada. Hoy la defensa es token CSRF y cookie SameSite=Strict. Falta filtro de `Origin`/`Sec-Fetch-Site`.
- **Pruebas no ejecutadas por instruccion del mandato** (solo compilacion). Pendiente correr `AccesoIntegracionTest`, `AccesoLimiteTasaTest` y `ReglasAccesoTest` en el gate.
- **Tiempos (I-02):** la recuperacion para usuarios inexistentes no iguala latencia (no hay insercion ni envio). El login si iguala el trabajo bcrypt. Falta medir p95.
- **Buzon simulado:** `acc_buzon_simulado` guarda el enlace con el token en claro, solo para el demo con datos sinteticos. No es apto fuera del demo.
- **Limpieza de `acc_limite_tasa`:** no hay purga de filas vencidas.
- **Politica de sesion:** no hay limite de sesiones concurrentes ni re-autenticacion para cambio de clave con sesion activa (solo recuperacion).
- **Tenancy:** `usuario` es unico global (no por institucion). Suficiente para la demo; cambiar si se requiere login por institucion.
- **E-05:** la separacion de rol DDL de la aplicacion es responsabilidad de despliegue (Docker/compose), no de este modulo.
- **Accesibilidad y UI:** fuera de alcance de este modulo (frontend `src/features/acceso`).
- **Sesion en Tomcat 11:** el atributo `SameSite=Strict` se fija con `SessionCookieConfig.setAttribute`. La prueba `loginEmiteCookieEndurecida...` verifica el encabezado `Set-Cookie`; confirmar en el primer gate.
