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
