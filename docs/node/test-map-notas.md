# Mapa de pruebas: notas (Java -> Vitest)

Oraculo: `backend/src/test/java/ar/linsaftw/demo/notas/` (baseline tag `baseline-java-b1v1`).
Destino: `backend-node/tests/notas/`.

Estado: PORTADO, NO EJECUTADO. Se escribieron los tests con los asserts del Java, pero no hubo
`npm install`, compilacion, `tsc`, `vitest` ni PostgreSQL en esta sesion. Ningun test de este
mapa tiene resultado verde registrado.

## Pruebas Java (18 metodos @Test)

| Java (clase.metodo) | Vitest | Estado |
|---|---|---|
| ValorNotaTest.aceptaComaYPuntoComoSeparadorDecimal | valorNota.test.ts: `aceptaComaYPuntoComoSeparadorDecimal` | portado, no ejecutado |
| ValorNotaTest.devuelveSiempreLosDecimalesDeLaEscala | valorNota.test.ts: `devuelveSiempreLosDecimalesDeLaEscala` | portado, no ejecutado |
| ValorNotaTest.rechazaMasDecimalesQueLaEscala (2 casos) | valorNota.test.ts: `rechazaMasDecimalesQueLaEscala` (it.each) | portado, no ejecutado |
| ValorNotaTest.rechazaFueraDeRangoONegativos (4 casos) | valorNota.test.ts: `rechazaFueraDeRangoONegativos` (it.each) | portado, no ejecutado |
| ValorNotaTest.rechazaFormatosAmbiguosOCientificos (7 casos) | valorNota.test.ts: `rechazaFormatosAmbiguosOCientificos` (it.each) | portado, no ejecutado |
| ValorNotaTest.rechazaVacio | valorNota.test.ts: `rechazaVacio` | portado, no ejecutado |
| ValorNotaTest.formateaConComaOPunto | valorNota.test.ts: `formateaConComaOPunto` | portado, no ejecutado |
| ExportadorCsvTest.neutralizaFormulasConApostrofeYCitaLasComillas | exportadorCsv.test.ts: `neutralizaFormulasConApostrofeYCitaLasComillas` | portado, no ejecutado |
| ExportadorCsvTest.cubreTodosLosPrefijosPeligrosos | exportadorCsv.test.ts: `cubreTodosLosPrefijosPeligrosos` | portado, no ejecutado |
| ExportadorCsvTest.usaComaComoSeparadorSinComillasInnecesarias | exportadorCsv.test.ts: `usaComaComoSeparadorSinComillasInnecesarias` | portado, no ejecutado |
| ExportadorCsvTest.citaCeldasConSeparadorYSaltosDeLinea | exportadorCsv.test.ts: `citaCeldasConSeparadorYSaltosDeLinea` | portado, no ejecutado |
| NotasFlujoIntegracionTest.flujoCompletoCargaCierreExportacionEHistorial | flujo.db.test.ts (PostgreSQL) | portado, no ejecutado |
| NotasFlujoIntegracionTest.escalaInvalidaSeRechaza | flujo.db.test.ts (PostgreSQL) | portado, no ejecutado |
| NotasFlujoIntegracionTest.otroTenantRecibeNoEncontradoYNadaCambia | flujo.db.test.ts (PostgreSQL) | portado, no ejecutado |
| NotasFlujoIntegracionTest.rolesSinPermisoReciben403 | flujo.db.test.ts (PostgreSQL) | portado, no ejecutado |
| NotasFlujoIntegracionTest.correccionAuditadaYReaperturaQuedanEnHistorial | flujo.db.test.ts (PostgreSQL) | portado, no ejecutado |
| NotasFlujoIntegracionTest.historialEsInmutableEnLaBaseDeDatos | flujo.db.test.ts (PostgreSQL) | portado, no ejecutado |
| NotasFlujoIntegracionTest.cargasConcurrentesSobreUnActaSeSerializan | flujo.db.test.ts (PostgreSQL, 20 PUT en paralelo) | portado, no ejecutado |
| NotasFlujoIntegracionTest.exportacionNeutralizaInyeccionDeFormulas | flujo.db.test.ts (PostgreSQL) | portado, no ejecutado |
| NotasFlujoIntegracionTest.decimalInvalidoEnExportacionSeRechaza | flujo.db.test.ts (PostgreSQL) | portado, no ejecutado |
| NotasActaComisionIntegracionTest.actaPorComisionRespetaRolYAsignacionYExponeSeudonimos | comision.db.test.ts (PostgreSQL + seed demo de catalogo) | portado, no ejecutado |

Cobertura: 18 de 18 metodos Java con asserts portados. Los casos parametrizados de ValorNotaTest
(2 + 4 + 7 valores en `@ValueSource`) se expandieron con `it.each`.

## Auxiliares

- NotasIntegracionBase.java (MockMvc, CSRF, sesiones, crearEscala/crearActa) -> `tests/notas/db.ts`.
  La sesion de prueba viaja en la cabecera `x-sesion-test` (JSON). CSRF no aplica: lo resuelve
  la plataforma, no el modulo.

## Pruebas nuevas (sin equivalente Java directo)

- `tests/notas/decimal.test.ts`: Decimal exacto (compareTo, setScale UNNECESSARY, toPlainString),
  tenant UUID(0, institucion) y reglas de NotasActor (401/403). Cubre la base sin float.

## Requisitos de ejecucion (no ejecutado)

- `npm test` en backend-node: las pruebas `*.db.test.ts` se omiten sin `DATABASE_URL`.
- Con `DATABASE_URL`: PostgreSQL 17 con V500 aplicada (backend/src/main/resources/db/migration) y,
  para `comision.db.test.ts`, el seed demo del catalogo con comisiones asignadas a `docente.a`.
- `flujo.db.test.ts` usa `pg` directo; no requiere dependencias nuevas.

## Divergencias conocidas (verificar antes de dar por equivalente)

1. Numeros JSON: Java serializa BigDecimal como numero literal (p. ej. `4.00`). Node emite `4`
   en la vista por comision (`escala.*`). Verificar con el consumidor de la UI docente.
2. `historial.id` (BIGINT) se emite como numero JSON via Number; seguro hasta 2^53.
3. Orden de `ORDER BY nombre` e `ORDER BY inscripcion_id` depende del collation de PostgreSQL;
   Java usa comparacion de String. Puede diferir con mayusculas o acentos.
4. Decimales JSON: Node acepta numero o cadena decimal plana, no notacion cientifica (Jackson la acepta).
5. Instantes: Java toma `Instant.now()` en memoria; Node toma `Date` (milisegundos) y responde con
   los valores releidos de la base (microsegundos truncados a lo que guarda la columna).
6. Violaciones de integridad SQLSTATE 23xxx se responden 409 DUPLICADO_CONCURRENTE, como Spring.
7. Escala con decimales=0 y limites con centavos: Java falla con ArithmeticException (500) al formatear;
   Node lanza RangeError (500). Mismo status, no se verifico el cuerpo.
