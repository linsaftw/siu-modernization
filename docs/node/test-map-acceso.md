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
