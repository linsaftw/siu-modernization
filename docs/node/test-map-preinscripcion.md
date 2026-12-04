# Mapa de pruebas: preinscripcion (Java -> Vitest)

Oraculo: `backend/src/test/java/ar/linsaftw/demo/preinscripcion/` (baseline Java en la rama master).
Destino: `backend-node/tests/preinscripcion/`.

Estado: PORTADO, NO EJECUTADO. No hubo `npm install`, `tsc`, `vitest`, Docker ni PostgreSQL en esta
sesion. Ninguna prueba de esta tabla tiene veredicto verde.

## Pruebas Java (20 metodos de @Test)

| Java (clase.metodo) | Vitest | Harness | Estado |
|---|---|---|---|
| ReglasCamposTest.emailValidoPasaYEmailMalFormadoSeRechaza | reglas.test.ts: emailValidoPasaYEmailMalFormadoSeRechaza | puro | portado, no ejecutado |
| ReglasCamposTest.documentoDependeDelTipoElegido | reglas.test.ts: documentoDependeDelTipoElegido | puro | portado, no ejecutado |
| ReglasCamposTest.fechaDeNacimientoRespetaFormatoFuturoYEdadMinima | reglas.test.ts: fechaDeNacimientoRespetaFormatoFuturoYEdadMinima | puro, reloj 2027-06-01T12:00Z | portado, no ejecutado |
| ReglasCamposTest.codigoPostalAdmiteFormatoClasicoYNuevo | reglas.test.ts: codigoPostalAdmiteFormatoClasicoYNuevo | puro | portado, no ejecutado |
| ReglasCamposTest.anioDeEgresoSecundarioTieneLimites | reglas.test.ts: anioDeEgresoSecundarioTieneLimites | puro | portado, no ejecutado |
| ReglasCamposTest.institucionSecundariaEsObligatoriaSoloConTituloSecundario | reglas.test.ts: institucionSecundariaEsObligatoriaSoloConTituloSecundario | puro | portado, no ejecutado |
| ReglasCamposTest.declaracionFalsaPuedeGuardarseEnBorradorPeroImpideEnviar | reglas.test.ts: declaracionFalsaPuedeGuardarseEnBorradorPeroImpideEnviar | puro | portado, no ejecutado |
| ReglasCamposTest.valorNullEnBooleanoSeRechazaYEnTextoSeLimpia | reglas.test.ts: valorNullEnBooleanoSeRechazaYEnTextoSeLimpia | puro | portado, no ejecutado |
| ReglasCamposTest.claveDesconocidaEnUnPasoSeRechazaSinGuardarNada | reglas.test.ts: claveDesconocidaEnUnPasoSeRechazaSinGuardarNada | puro | portado, no ejecutado |
| ReglasCamposTest.cambioDeTipoDocumentoRevalidaElNumeroYubicaElErrorEnElNumero | reglas.test.ts: cambioDeTipoDocumentoRevalidaElNumeroYubicaElErrorEnElNumero | puro | portado, no ejecutado |
| ReglasCamposTest.textoNormalizadoSeRecortaYDocumentoSeEnMayusculas | reglas.test.ts: textoNormalizadoSeRecortaYDocumentoSeEnMayusculas | puro | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.crearEsIdempotentePorPeriodoYPrograma | api.db.test.ts: crearEsIdempotentePorPeriodoYPrograma | PostgreSQL + app.inject | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.autosaveConVersionVieja_devuelveConflictoConVersionActual | api.db.test.ts: autosaveConVersionVieja_devuelveConflictoConVersionActual | PostgreSQL | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.camposDeDistintosPasosSeFusionanSinPerderse | api.db.test.ts: camposDeDistintosPasosSeFusionanSinPerderse | PostgreSQL | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.formatoInvalidoSeRechazaYNoSeGuarda | api.db.test.ts: formatoInvalidoSeRechazaYNoSeGuarda | PostgreSQL | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.reanudarDevuelveCamposPasosPendientesYVersion | api.db.test.ts: reanudarDevuelveCamposPasosPendientesYVersion | PostgreSQL | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.enviarValidaCompletitudYDevuelveConfirmacionSinDobleEnvio | api.db.test.ts: enviarValidaCompletitudYDevuelveConfirmacionSinDobleEnvio | PostgreSQL | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.enviarIncompletoDevuelveErroresPorCampo | api.db.test.ts: enviarIncompletoDevuelveErroresPorCampo | PostgreSQL | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.otroAspiranteNoPuedeLeerNiModificarElBorrador | api.db.test.ts: otroAspiranteNoPuedeLeerNiModificarElBorrador | PostgreSQL | portado, no ejecutado |
| PreinscripcionApiIntegracionTest.sinSesionNoHayAcceso | api.db.test.ts: sinSesionNoHayAcceso (401 en lugar de 302/401/403) | PostgreSQL | portado, no ejecutado |

Resumen: 20 de 20 metodos Java portados con sus asserts. 11 corren sin base de datos; 9 requieren
`DATABASE_URL` (se omiten con motivo explicito si falta).

## Cobertura de archivos main (10 Java -> TypeScript)

| Java | TypeScript |
|---|---|
| PreinscripcionControlador.java | index.ts (rutas, orden de validacion) |
| PreinscripcionControladorAdvice.java | index.ts (setErrorHandler) + errores.ts (problemaDe) |
| PreinscripcionErrores.java | errores.ts |
| PreinscripcionServicio.java | servicio.ts |
| PreinscripcionDto.java | servicio.ts (tipos de vista) + index.ts (validacion de cuerpo) |
| Borrador.java | repositorio.ts (BorradorRow) |
| BorradorRepositorio.java | repositorio.ts |
| CampoPreinscripcion.java | reglas.ts |
| PasoPreinscripcion.java | reglas.ts (PASOS, pasoDesdeClave) |
| ReglasCampos.java | reglas.ts |

Migracion `V300__preinscripcion_borrador.sql`: no se porta; el esquema es la fuente unica compartida
(ADR 0016, punto 8) y los tests lo consumen con DATABASE_URL.

## Pendiente o no verificado

- Nada ejecutado: falta `npm install` del coordinador, `tsc --noEmit`, `vitest run` y PostgreSQL 17
  con V300 aplicada.
- CSRF y cookie de sesion: los tests Java los envian (`caccd38`). El plugin no valida CSRF; pertenece
  a acceso/plataforma (slots 08/09). Los tests Node no reproducen ese control.
- Sesion expirada (401, `d70d7e5`): responsabilidad de acceso; no probada aqui.
- Formato JSON de los instantes: se emite UTC ISO con microsegundos ("...Z") por to_char. El formato
  de Jackson para OffsetDateTime en el baseline NO fue verificado contra una respuesta Java real.
- Forma de error de PathVariable UUID invalido y de JSON mal formado: se asume 400 "Bad Request" /
  "Invalid request content."; no comparado contra Java.
- Orden de validacion: identidad primero (equivale al filtro de seguridad), luego UUID, cuerpo, paso.
- Zona de "hoy" (edad, anio limite, codigo PRE-AAAA): asumida America/Argentina/Buenos_Aires; en Java
  depende de la zona del bean Clock de comun, no verificada.
- Fecha con anio menor a 100 (p. ej. 0050): Date.UTC lo interpreta como 1950+, por lo que la fecha se
  rechaza con "Ingrese una fecha válida" donde Java llegaria a la regla de edad. Caso de borde, no cubierto.
- Dependencias: no se requieren paquetes nuevos (fastify, pg, vitest ya listados). Sin entradas nuevas en
  docs/swarm/deps-requests.md.
- `main.ts` no se registra el plugin: queda para el coordinador junto con acceso (`resolveTitular`).
