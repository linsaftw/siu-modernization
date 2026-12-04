# Mapa de tests: interop (Java -> Node/Vitest)

Slot 15 (interop y APIs de reportes). Estado: portado en codigo, NO verificado. No se corrio Vitest, tsc ni la base en esta sesion (regla de la unidad: sin compilar, sin npm install, sin Docker).
Oraculo Java: `backend/src/main/java/ar/linsaftw/demo/interop/` (el mandato indica el tag baseline-java-b1v1; no verificado en esta sesion).
Modulo Node: `backend-node/src/modules/interop/` (no registrado en `main.ts`: el registro lo hace el coordinador).

## Tests Java de reglas (ReglasCalidadTest.java)

| Test Java | Test Vitest | Archivo | Estado |
|---|---|---|---|
| alumnoValidoNoTieneMotivo | alumnoValidoNoTieneMotivo | tests/interop/reglas.test.ts | portado, no ejecutado |
| campoRequeridoFaltanteSeMarca | campoRequeridoFaltanteSeMarca | tests/interop/reglas.test.ts | portado, no ejecutado |
| formatoYRangoSeValidan | formatoYRangoSeValidan (mas casos de borde decimales) | tests/interop/reglas.test.ts | portado, no ejecutado |
| claveCanonicaNormalizaDocumentoYDependeDeInstitucion | claveCanonicaNormalizaDocumentoYDependeDeInstitucion | tests/interop/reglas.test.ts | portado, no ejecutado |
| huellaDeRegistroCambiaConElContenido | huellaDeRegistroCambiaConElContenido | tests/interop/reglas.test.ts | portado, no ejecutado |
| fuentesSoloAdmitenSusTipos | fuentesSoloAdmitenSusTipos | tests/interop/reglas.test.ts | portado, no ejecutado |
| adaptadorSinteticoEsDeterministicoYNumeraLineas | adaptadorSinteticoEsDeterministicoYNumeraLineas | tests/interop/sintetico.test.ts | portado, no ejecutado |

Casos nuevos en Node (no hay equivalente Java directo): fecha con dia inexistente (2027-02-30), periodo_mes invalido, JavaRandom contra el valor conocido de `new Random(42).nextInt()` (-1170105035), defectos controlados del sintetico, rango de documentos sinteticos, validacion de ConsultaOrigen.

## Tests Java de API y base (pendientes)

| Test Java | Estado | Motivo |
|---|---|---|
| InteropApiTest.fuentesListaLasCincoSinConectorReal | pendiente | Requiere plugin registrado en app y auth real; no hay test de ruta en Node |
| InteropApiTest.sinteticoCreaLoteYAgregadoNoSuprimeGruposGrandes | pendiente | Requiere PostgreSQL real |
| InteropApiTest.grupoPequenoSeSuprimeEnElAgregado | pendiente | Requiere PostgreSQL real |
| InteropApiTest.cargaManualConCuarentenaYReproceso | pendiente | Requiere PostgreSQL real |
| InteropApiTest.loteInexistenteDevuelveNoEncontrado | pendiente | Requiere PostgreSQL real (404 con cuerpo {error,detalle}) |
| InteropPostgresTest.sinteticoTodosLosRegistrosTerminanEnUnEstado | pendiente | Requiere PostgreSQL real |
| InteropPostgresTest.mismoContenidoEsIdempotente | pendiente | Requiere PostgreSQL real |
| InteropPostgresTest.conflictoDeduplicacionYDuplicadoExactoQuedanEnCuarentenaOLinaje | pendiente | Requiere PostgreSQL real |
| InteropPostgresTest.reprocesoDeCuarentenaEsIdempotenteSinCambioDeReglas | pendiente | Requiere PostgreSQL real |
| InteropPostgresTest.loteConTipoNoAdmitidoOLineaRepetidaSeRechaza | pendiente | Requiere PostgreSQL real |
| InteropPostgresTest.ingestasConcurrentesDelMismoLoteCreanUnaSolaVez | pendiente | Requiere PostgreSQL real; la unicidad la da `ON CONFLICT (fuente, institucion, periodo, hash_contenido)` |

## Rutas (docs/node/routes.tsv, filas 66-73)

Portadas en `src/modules/interop/index.ts`: GET fuentes, POST lotes/sinteticos, POST lotes, GET lotes/:id, GET lotes/:id/quarantine, POST lotes/:id/replay, GET entidades/:id/linaje, GET agregados. 8 de 8.

## Diferencias conocidas respecto del oraculo (a verificar)

- Cuerpo de error de validacion de Spring (`@Valid`, 400) se reemplaza por `{error:'entrada_invalida', detalle}`. No comparado contra Java.
- `ResponseStatusException` 403 de carga manual: Java devuelve cuerpo por defecto de Spring; Node devuelve `{error:'prohibido', detalle}`. No comparado.
- Autenticacion: Java la delega a la cadena de seguridad; Node usa `assertAuthenticated` (401 con cuerpo `{codigo, mensaje}` de la plataforma). El cuerpo 401 no es el de `{error, detalle}`.
- `semilla` del sintetico se acepta como entero seguro de JS (no Long completo). Valores fuera de 2^53 no son reproducibles en Node.
- `trim()` de JS quita mas espacios Unicode que `String.trim()` de Java (solo afecta claves con espacios no ASCII).
- Los BIGINT de pg se convierten con `Number()`: ids e importes de conteo fuera de 2^53 se perderian.
- Agregados: la supresion k<5 de Java se replica con `minimoGrupo` (por defecto 5). La supresion complementaria de planning (`informes/supresion.ts`) NO se aplica aqui; es una decision pendiente del slot 16 (tablero) y no de este modulo.

## Pendiente

- Registrar el plugin en `main.ts` (coordinador) con `pool`, `principal` y `cargasManualesHabilitadas` (default false).
- Tests de base PostgreSQL (`tests/interop/ingesta.db.test.ts`) con DATABASE_URL y migraciones V700-V799 del Java. No escritos.
- Verificar tipos con `tsc` (strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes) y Vitest en un gate posterior.
- Sin dependencias nuevas. No se toco `package.json` ni lockfiles.
