# Mapa de tests: catalogo (Java -> Vitest)

Estado: slice 1 (oferta). Parcial. Ver "Pendiente" al final. No hay ejecucion verde declarada: no se corrio Vitest en esta sesion.

## Tests Java de oferta (OfertaIntegrationTest.java)

| Test Java | Test Vitest | Archivo | Estado |
|---|---|---|---|
| rechazaPeriodoConFechasInvertidas | periodo: fechas invertidas (400) | tests/catalogo/dominio.test.ts | portado (regla pura) |
| validaComisionContraCuatrimestreHorasYDias: C1 en C2 -> 422 | materia C1 en periodo C2 responde 422 | tests/catalogo/dominio.test.ts | portado (regla pura) |
| ... horaFin == horaInicio -> 400 | horaFin igual a horaInicio responde 400 | tests/catalogo/dominio.test.ts | portado (regla pura) |
| ... dia XX -> 400 | dia XX responde 400 | tests/catalogo/dominio.test.ts | portado (regla pura) |
| ... ok.cupoDisponible == 10, dias LU,MI | dias LU y MI se normalizan | tests/catalogo/dominio.test.ts | portado parcial: cupoDisponible se verifica solo en DB (pendiente) |
| reservaYLiberaSinSobrepasarCupoNiBajarDeCero | reserva y libera sin sobrepasar cupo ni bajar de cero | tests/catalogo/oferta.db.test.ts | portado; requiere DATABASE_URL con migraciones |
| concurrenciaNoSobrevendeCupos (60 peticiones, cupo 5) | 60 peticiones concurrentes por cupo de 5 no sobrevenden | tests/catalogo/oferta.db.test.ts | portado; requiere DATABASE_URL |

Nota: la aserción `ok.cupoDisponible == 10` del test Java de comision valida el DTO del servicio; en Vitest se cubre en la prueba de DB de reserva (cupo 2), no en la de validacion pura. Pendiente agregar la asercion exacta de 10 en oferta.db.test.ts.

## Slice 2 (curricula): codigo portado, tests NO portados

Codigo: `curricula.ts` (rutas + servicio), `curricula-dominio.ts` (validaciones @Valid, ciclos, evaluacion de cursada),
`curricula-repositorio.ts` (SQL parametrizado). Portado de CurriculaController.java (9 rutas) y CurriculaService.java.
Sin verificar: no se corrio tsc ni Vitest. CurriculaIntegrationTest.java (195 lineas) NO tiene equivalente Vitest todavia.
Diferencia conocida: `evaluarCursada` omite (en vez de NPE) una arista cuyo requiere no este en el plan; no ocurre con datos validos.

## Pendiente (no portado en este slice)

- CurriculaIntegrationTest (195 lineas): pendiente de portar a Vitest (las aserciones estan en el Java; el codigo ya existe).
- CertificadoIntegrationTest (97 lineas) y CertificadoController/Service: verificacion de certificado.
- CatalogoDocenteComisionesIntegracionTest (74 lineas): GET /catalogo/docentes/me/comisiones. El handler esta portado en index.ts, pero el test no.
- SeedDemoIntegrationTest (82 lineas) y CatalogoSeeder: no portado.
- ReglasCamposTest y similares de preinscripcion: ver docs/node/test-map-preinscripcion.md (pendiente).

## Rutas

Java catalogo: 9 de OfertaController portadas (turnos, periodos GET/POST, comisiones de periodo, comision por id, reservas, liberaciones, docentes/me) de 19 rutas del catalogo (OfertaController 9, CurriculaController 9, CertificadoController 1). Ver docs/node/routes.tsv.
