# Mapa de tests: araucano (Java -> Node/Vitest)

Slot 14. Oraculo: `backend/src/test/java/ar/linsaftw/demo/araucano/` y `backend/src/main/java/ar/linsaftw/demo/araucano/`.
Modulo: `backend-node/src/modules/araucano/`. Tests: `backend-node/tests/araucano/`.
Estado: **plugin completo sin verificar contra PostgreSQL**. `tsc --noEmit` limpio; Vitest sin base: 47 pasan, 2 omitidos
(`api.db.test.ts`, requiere `DATABASE_URL` con V600-V602 y una fila en `acc_institucion`).

## Rutas

El Java define **9 endpoints** en `AraucanoController.java`; `docs/node/routes.tsv` lista esas mismas 9 (ids 49-57).
La tarea hablaba de 14 rutas: no existen 14 filas araucano en el inventario. Se portaron las 9. Ver GAP-R1.

| Ruta (routes.tsv) | Metodo Java | Node | Test |
|---|---|---|---|
| GET /instituciones | instituciones | portado | api.test.ts "catalogos", "sesion y RBAC" |
| PUT /instituciones/{codigo} | guardarInstitucion | portado | api.test.ts "catalogos" |
| GET /titulos | titulos | portado | api.test.ts "catalogos" |
| PUT /titulos/{codigo} | guardarTitulo | portado | api.test.ts "catalogos" |
| POST /periodos/{anio}/exportaciones | exportar | portado (gate 409 por defecto) | api.test.ts "exportacion" |
| GET /exportaciones/{id} | consultarExportacion | portado | api.test.ts "exportacion" (404, 400 id) |
| GET /exportaciones/{id}/contenido | contenido | portado | api.test.ts "exportacion"; api.db.test.ts (hash) |
| POST /fuente-sintetica/{anio} | sembrar | portado | api.db.test.ts (idempotencia); api.test.ts (403 bandera) |
| DELETE /fuente-sintetica/{anio} | borrar | portado | api.test.ts (confirmacion); api.db.test.ts |

## Cobertura Java -> Vitest

| Test Java (metodo) | Archivo Java | Estado Node | Destino |
|---|---|---|---|
| periodoVaDeAbrilAMarzoDelAnioSiguiente | AraucanoUnitTest | portado | dominio.test.ts "periodo" |
| periodoFueraDeRangoFalla / periodoFueraDeRangoEsError400Accionable | AraucanoUnitTest / Integration | portado | dominio.test.ts; api.test.ts "exportacion" (400 PERIODO) |
| archivoNoSoportadoSeRechaza | AraucanoUnitTest | portado | dominio.test.ts "archivos"; api.test.ts (ARCHIVO 400) |
| codificacionDesconocidaSeRechaza | AraucanoUnitTest | portado (solo UTF-8 e ISO-8859-1, ver GAP-R3) | dominio.test.ts; api.test.ts (EBCDIC) |
| codificacionIso88591RechazaCaracteresFueraDeSuRepertorio | AraucanoUnitTest | portado | dominio.test.ts; exportacion.test.ts |
| codificacionRechazaCaracteresNoRepresentablesYUtf8LosAcepta | AraucanoIntegrationTest | portado (regla pura + render) | exportacion.test.ts "codificarArchivo" |
| validacionDevuelveErroresAccionablesYNoPersisteNada | AraucanoIntegrationTest | portado (422 y transaccion revertida por ROLLBACK) | exportacion.test.ts; api.db.test.ts pendiente de ejecutar |
| validacionMarcaCatalogoInexistenteYSeparadorEnElValor | AraucanoUnitTest | portado | exportacion.test.ts "validarFuente" |
| fechaFueraDePeriodoSeMarca | AraucanoUnitTest | portado | exportacion.test.ts "validarFuente" |
| institucionSolicitadaQueNoCoincideConLaSesionEsProhibida | AraucanoIntegrationTest | portado | dominio.test.ts; api.test.ts (403 mismatch) |
| institucionAjenaEnElParametroResponde403 | AraucanoIntegrationTest | portado | api.test.ts "exportacion" |
| institucionPropiaEnElParametroEsAceptada | AraucanoIntegrationTest | portado (ruta sintetica/borrar) | api.db.test.ts pendiente de ejecutar |
| sinLayoutVerificadoNoSeExporta | AraucanoUnitTest / Integration | portado (409 por defecto) | api.test.ts "exportacion" |
| cadaInstitucionSoloExportaSusPropiosRegistros | AraucanoIntegrationTest | parcial: todas las consultas filtran por tenant; falta prueba con dos tenants | GAP-T1 |
| exportacionAjenaNoSeConsultaNiDescarga | AraucanoIntegrationTest | parcial: filtro por institucion en consulta y contenido; sin prueba con 2 tenants | GAP-T1 |
| catalogoDeTituloEsDelTenantDeLaSesion | AraucanoIntegrationTest | parcial (consulta con tenant verificada en stub) | GAP-T1 |
| catalogoUpsertEsIdempotente | AraucanoIntegrationTest | portado en SQL (ON CONFLICT DO UPDATE); sin ejecutar contra pg | GAP-DB |
| catalogoRechazaCodigoInvalidoConAccion | AraucanoIntegrationTest | portado | api.test.ts "catalogos" |
| sinteticoEsIdempotenteYReiniciable | AraucanoIntegrationTest | portado | api.db.test.ts (pendiente de ejecutar) |
| exportacionEsIdempotenteYArchivo0ExcluyeAlumnosSinOferta | AraucanoIntegrationTest | portado (filtro EXISTS en SQL_FUENTE_ALUMNOS; regla de 10% sin oferta en fuenteSintetica.test.ts) | api.db.test.ts pendiente de ejecutar |
| sintesisDeterministaMismoResultadoEnCadaCorrida | AraucanoUnitTest | portado | fuenteSintetica.test.ts; javaRandom.test.ts (paridad con java.util.Random) |
| rolCruzadoRecibeProhibidoConCodigoDeRol | AraucanoIntegrationTest | portado (ARAU-403-ROL) | api.test.ts "sesion y RBAC" |
| AraucanoAislamientoLoginRealIntegracionTest (todos) | AraucanoAislamientoLoginRealIntegracionTest | GAP-L1 | login real: sin credenciales sinteticas autorizadas |

## Gaps explicitos (no inventados)

- **GAP-R1 Rutas**: el enunciado pedia 14 rutas; `docs/node/routes.tsv` y `AraucanoController.java` tienen 9. Se portaron las 9.
- **GAP-R2 Layout**: el layout real de SIU-Araucano no es publico. Export solo con `layoutProvisionalPermitido` (equivale a `araucano.export.permitir-layout-provisional`). Sin bandera: 409 ARAU-409-LAYOUT-NO-VERIFICADO.
- **GAP-R3 Codificaciones**: el Java acepta `windows-1252`; Node acepta solo `UTF-8` e `ISO-8859-1` (`dominio.ts`). Buffer de Node no codifica windows-1252 sin iconv; no se agrega dependencia.
- **GAP-R4 Rango de periodo**: el Java acepta 1900-2999 (`AraucanoPeriodo.java`, tambien CHECK de V600). `dominio.ts` (`RANGO_PERIODO`) usa 2000-2100 y su test exige rechazar 1999 y 2101. Se respeto `dominio.ts` sin cambiarlo; decision pendiente del dueno del dominio.
- **GAP-R5 Fuente sintetica**: `java.util.Random` portado en `javaRandom.ts` y verificado con dos valores de referencia (semilla 42). La secuencia completa de `generarFuente` no se comparo fila a fila con el Java ejecutado.
- **GAP-T1 Aislamiento entre tenants**: no hay prueba con dos instituciones reales; el helper de DB reutiliza el primer `acc_institucion`.
- **GAP-DB**: `api.db.test.ts` y las consultas SQL no se ejecutaron contra PostgreSQL 17 en esta sesion (sin `DATABASE_URL`). Las migraciones V600-V602 no se duplican en Node (mismo criterio que notas).
- **GAP-L1**: login real fuera de alcance.
- **GAP-S1 Sesion**: roles `ADMIN` / `ANALISTA` sin prefijo `ROLE_` (convencion de notas). La plataforma `acceso` debe mapear sus roles a estos nombres.
