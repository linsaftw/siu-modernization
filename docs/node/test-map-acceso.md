# Mapa de pruebas: acceso, parte (a) (Java -> Vitest)

Oraculo: `backend/src/test/java/ar/linsaftw/demo/acceso/` (baseline tag `baseline-java-b1v1`).
Destino: `backend-node/tests/acceso/`.
Codigo portado: `backend-node/src/modules/acceso/` (tipos, errores-acceso, propiedades, politica-clave,
criptografia, clave-hasher, limitador-tasa, configuracion) y las reglas de seguridad de `configuracion.ts`.

Estado: PARCIAL. Nada de esto se ejecuto: no hubo `npm install`, `tsc`, `vitest`, PostgreSQL ni Docker.
`clave-hasher.ts` depende de `bcryptjs`, que aun no esta instalado (ver docs/swarm/deps-requests.md).

## Pruebas Java (ReglasAccesoTest, AccesoLimiteTasaTest)

| Java (clase.metodo) | Vitest | Estado |
|---|---|---|
| ReglasAccesoTest.politicaRechazaClavesCortasComunesYConNombreDeUsuario | tests/acceso/reglas.test.ts: `politicaRechazaClavesCortasComunesYConNombreDeUsuario` | portado, no ejecutado |
| ReglasAccesoTest.politicaRechazaMasDe72BytesUtf8 | reglas.test.ts: `politicaRechazaMasDe72BytesUtf8` | portado, no ejecutado |
| ReglasAccesoTest.politicaAceptaClaveDeDemo | reglas.test.ts: `politicaAceptaClaveDeDemo` | portado, no ejecutado |
| ReglasAccesoTest.tokenDeRecuperacionTiene256BitsEnBase64UrlYNoRepite | reglas.test.ts: `tokenDeRecuperacionTiene256BitsEnBase64UrlYNoRepite` | portado, no ejecutado |
| ReglasAccesoTest.sha256ConVectorConocido | reglas.test.ts: `sha256ConVectorConocido` | portado, no ejecutado |
| ReglasAccesoTest.hashFicticioNuncaCoincide | reglas.test.ts: `hashFicticioNuncaCoincide` (async, timeout 30 s por bcrypt costo 12) | portado, no ejecutado |
| AccesoLimiteTasaTest.limitadorCuentaVentanaFijaYRechazaTrasElMaximo | tests/acceso/limite-tasa.db.test.ts (requiere DATABASE_URL) | portado, no ejecutado |
| AccesoLimiteTasaTest.loginPorUsuarioSeBloqueaConRetryAfterSinRevelarExistencia | pendiente: depende de ServicioAcceso (login) y del cliente HTTP de prueba (`soporte.ClienteAccesoPrueba`) | pendiente |
| AccesoLimiteTasaTest.recuperacionPorUsuarioSeLimitaDespuesDelMaximo | pendiente: depende de ServicioAcceso (recuperaciones) | pendiente |

Resumen Java de la unidad: 8 metodos de @Test (6 de ReglasAccesoTest, 3 de AccesoLimiteTasaTest). 6 portados
sin ejecutar y 1 portado a PostgreSQL sin ejecutar; 2 pendientes.

## Pruebas nuevas (sin equivalente Java directo)

- `reglas.test.ts`: limites de politica por puntos de codigo (12 caracteres exactos), clave nula o vacia (400
  CLAVE_NO_VALIDA), matriz de decision de `configuracion.ts` (publicas, 401 sin sesion, 403 por rol,
  denegacion por defecto, fuera de cadena), cookie HttpOnly/SameSite=Strict/Secure, autoridades
  ROLE_/INSTITUCION_, duraciones PT..., defaults de propiedades y forma `{codigo, mensaje}` con Retry-After.
- Estas pruebas cubren contrato, no comportamiento de Spring. Falta una prueba de integracion HTTP de la cadena.

## Decisiones de compatibilidad

- Hash de clave: BCrypt costo 12 con `bcryptjs` (no scrypt). Motivo: verificacion de hashes existentes en
  PostgreSQL escritos por Java y compatibilidad cruzada. Requiere dependencia pedida.
- Errores: `ErroresAcceso` (ControllerAdvice de Java) no tiene clase propia en Node. Su contrato
  `{codigo, mensaje}` + Retry-After sale de `errorToResponse` de la plataforma, que aplica a todas las rutas.
  Diferencia: el advice de Java solo aplicaba a ControladorAcceso; la version Node es global.
- Autenticacion: la cadena Spring (sesion, CSRF, sesion expirada 401) no tiene runtime en Node todavia.
  `configuracion.ts` solo contiene la tabla de reglas y la cookie como datos. Plugin de sesion y CSRF: parte (b).
- Limitador: `withTransaction` abre un client propio (equivale a REQUIRES_NEW). SQL con uniones explicitas.
- No portados en esta unidad (parte b): RepositorioAcceso, ServicioAcceso, ControladorAcceso, SemillaAccesoDemo,
  IdentidadAlumnoSesion y la integracion AccesoIntegracionTest (270 lineas).
# Mapa de tests: acceso (parte b, sesion/CSRF/RBAC/tenant)

Origen Java: `backend/src/test/java/ar/linsaftw/demo/acceso/AccesoIntegracionTest.java` (12 casos).
Destino Vitest: `backend-node/tests/acceso/login.test.ts` y `backend-node/tests/acceso/sesion.test.ts`.

Estado: **escrito, no ejecutado**. No se corrio vitest, tsc ni npm en esta unidad (regla de la unidad).

| Java (AccesoIntegracionTest) | Vitest | Estado |
|---|---|---|
| loginEmiteCookieEndurecidaYRegeneraIdentificadorDeSesion | login.test.ts: "login emite cookie endurecida..." | Portado. Pool y hasher falsos, sin PostgreSQL |
| credencialesIncorrectasYUsuarioInexistenteDanRespuestaIdentica | login.test.ts: "credenciales incorrectas..." | Portado |
| mutacionSinTokenCsrfEsRechazada | login.test.ts: "mutacion sin token CSRF..." | Portado |
| campoDeRolEnElCuerpoNoSeAsignaDesdeElCliente | login.test.ts: "un campo rol en el cuerpo..." | Portado |
| autorizacionPorRolYTenancyEnServidor | sesion.test.ts: "RBAC y tenant" (unitario) | Parcial. Listado de usuarios, resumen y 404 por tenant HTTP dependen de rutas de la parte (a) |
| rutaSinSesionDevuelve401 | login.test.ts: "rutas protegidas sin sesion..." | Parcial. Solo /sesion. /usuarios es parte (a) |
| recuperacionNoEnumeraYTokenEsDeUnSoloUso | - | Pendiente (parte a, recuperaciones) |
| tokenVencidoEsRechazado | - | Pendiente (parte a) |
| reseteoCierraSesionesPreviasDelUsuario | - | Pendiente (parte a). Requiere `AlmacenSesiones.expirarUsuario` |
| logoutInvalidaLaSesionEnServidor | login.test.ts: "logout invalida la sesion..." | Portado |
| auditoriaEsDeSoloInsercion | - | Pendiente. Requiere PostgreSQL real (triggers de acc_auditoria) |
| usuarioSinclaveDeDemoNoSePersisteEnClaro | - | Pendiente. Requiere PostgreSQL real |

Casos nuevos (sin equivalente Java directo):
- sesion vencida por inactividad responde 401 (`login.test.ts`, `sesion.test.ts`). Regla de `d70d7e5`.
- limite de tasa responde 429 con Retry-After (`login.test.ts`).
- unitarios de cookie, CSRF y almacen de sesiones (`sesion.test.ts`).

Dependencias de otros agentes: `platform/auth/clave.ts` (`ClaveHasher`) y `platform/auth/limitador.ts` (`LimitadorTasa`).
Los tests usan objetos falsos con la forma supuesta: `coincide`, `coincideFicticio`, `hashear`, `permitir`.
Si el nucleo cambia esos nombres, hay que ajustar los tests.
# Mapa de tests: acceso, parte recuperacion + semilla (Java -> Vitest)

Alcance de esta unidad: `backend-node/src/modules/acceso/recuperacion.ts` y `semilla.ts`.
Login, sesion, CSRF, RBAC y tenancy (partes a/b del modulo) quedan fuera de este mapa.

Estado: codigo escrito y tests escritos, **no ejecutados** (sin npm install ni vitest en este slice).
Veredicto: NO VERIFICADO.

## Tests Java de ReglasAccesoTest.java

| Java | Estado | Vitest |
|---|---|---|
| politicaRechazaClavesCortasComunesYConNombreDeUsuario | portado | tests/acceso/recuperacion.test.ts, "politica de clave" |
| politicaRechazaMasDe72BytesUtf8 | portado | idem (74 bytes UTF-8) |
| politicaAceptaClaveDeDemo | portado | idem |
| tokenDeRecuperacionTiene256BitsEnBase64UrlYNoRepite | portado | "criptografia" (43 caracteres, unicidad en 200) |
| sha256ConVectorConocido | portado | "criptografia" (vector "abc") |
| hashFicticioNuncaCoincide | NO portado | depende de HasherClaves con bcrypt (dependencia pedida en deps-requests seccion 6) |

## Tests Java de AccesoLimiteTasaTest.java

| Java | Estado | Vitest |
|---|---|---|
| limitadorCuentaVentanaFijaYRechazaTrasElMaximo | portado con FakeDb (sin ventana real) | "limitador de tasa" |
| recuperacionPorUsuarioSeLimitaDespuesDelMaximo | portado a nivel servicio (sin HTTP): 202, 202, 429 + Retry-After 3600 | "recuperacion (...)" |
| loginPorUsuarioSeBloqueaConRetryAfter... | NO portado (login, parte a) | - |

## Tests Java de AccesoIntegracionTest.java (solo casos de recuperacion)

| Java | Estado | Vitest |
|---|---|---|
| recuperacionNoEnumeraYTokenEsDeUnSoloUso | parcial: no enumeracion (mismo resultado), token en claro no persistido, uso unico, clave anterior invalida. Falta el status/cuerpo HTTP y el login posterior | recuperacion.test.ts |
| tokenVencidoEsRechazado | parcial: vencimiento simulado con flag en FakeDb (no expira_en real) | recuperacion.test.ts |
| reseteoCierraSesionesPreviasDelUsuario | parcial: se verifica la llamada a cerrarSesiones(usuarioId, institucionId); la expiracion real depende del store de sesiones de plataforma | recuperacion.test.ts |
| credencialesIncorrectas..., sesiones, logout, auditoria, clave demo | NO son de este slice | - |
| (sin test Java) rollback de clave invalida que conserva el token | nuevo en Node: documenta que el consumo se revierte (misma transaccion) | recuperacion.test.ts |

## SemillaAccesoDemo (sin test Java dedicado; usuarioSinclaveDeDemoNoSePersisteEnClaro cubre la semilla)

| Caso | Estado | Vitest |
|---|---|---|
| 8 cuentas incl. alumno.a.movil360 y alumno.a.tablet768 | nuevo (cubre la semilla completa) | tests/acceso/semilla.test.ts |
| clave solo como hash ($2) | portado de usuarioSinclaveDeDemoNoSePersisteEnClaro | idem |
| idempotencia (segunda corrida no inserta) | comportamiento del Java (existeUsuario) | idem |
| institucion ausente aborta | comportamiento del Java (IllegalStateException) | idem |
| habilitacion ConditionalOnProperty | portado | idem |

## Pendiente (no portado en este slice)

- `*.db.test.ts` con PostgreSQL real (Testcontainers o `DEMO_PG_URL`): consumo atomico de `UPDATE ... RETURNING`, `expira_en` real, `ON CONFLICT` del limitador, unicidad de token_hash, rollback real de transaccion. El fake no prueba SQL.
- Tests HTTP (fastify.inject) de status, cabeceras `retry-after` y cuerpo `{codigo, mensaje}`.
- hashFicticioNuncaCoincide y todos los casos de bcrypt: requieren la dependencia de hash.

## Rutas cubiertas

- POST /api/demo/v1/acceso/recuperaciones: 202 `{mensaje}` uniforme; 429 DEMASIADOS_INTENTOS con Retry-After; 400 validacion.
- POST /api/demo/v1/acceso/recuperaciones/confirmaciones: 204; 400 TOKEN_INVALIDO; 400 CLAVE_NO_VALIDA; 429 con Retry-After.

## Notas de verificacion

- Validacion de cuerpo (400): el Java depende del manejo global de Spring (MethodArgumentNotValid), que no esta en el modulo acceso. El cuerpo emitido (`codigo: 'Bad Request'`, `mensaje: 'Invalid request content.'`) esta tomado del patron de inscripcion y NO esta verificado contra el baseline.
- Error 500: el codigo `Internal Server Error` tambien es del patron de inscripcion, no verificado contra el baseline.
- pg devuelve bigint como string; el codigo normaliza ids con Number().
- Duplicados a consolidar con el repositorio/errores de acceso cuando existan: AccesoRecuperacionError, consultas de usuario y auditoria.
