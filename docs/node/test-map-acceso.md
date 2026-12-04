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
