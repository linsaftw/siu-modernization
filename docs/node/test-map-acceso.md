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
