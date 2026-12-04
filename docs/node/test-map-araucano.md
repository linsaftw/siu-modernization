# Mapa de tests: araucano (Java -> Node/Vitest)

Slot 14. Oraculo: `backend/src/test/java/ar/linsaftw/demo/araucano/`. Modulo: `backend-node/src/modules/araucano/`.
Estado: **parcial, sin verificar** (no se compilo, no se corrio Vitest, no hay Docker ni Postgres).

## Cobertura Java -> Vitest

| Test Java (metodo) | Archivo Java | Estado Node | Destino |
|---|---|---|---|
| periodoVaDeAbrilAMarzoDelAnioSiguiente | AraucanoUnitTest | portado | dominio.test.ts "periodo" |
| periodoFueraDeRangoFalla / periodoFueraDeRangoEsError400Accionable | AraucanoUnitTest / Integration | portado (unit) | dominio.test.ts "periodo"; HTTP pendiente |
| archivoNoSoportadoSeRechaza | AraucanoUnitTest | portado | dominio.test.ts "archivos" |
| codificacionDesconocidaSeRechaza | AraucanoUnitTest | portado | dominio.test.ts "codificacion" |
| codificacionIso88591RechazaCaracteresFueraDeSuRepertorio | AraucanoUnitTest | portado (regla simple ISO-8859-1 = U+0000..U+00FF) | dominio.test.ts "codificacion" |
| codificacionRechazaCaracteresNoRepresentablesYUtf8LosAcepta | AraucanoIntegrationTest | parcial (solo la regla de dominio) | HTTP pendiente |
| validacionDevuelveErroresAccionablesYNoPersisteNada | AraucanoIntegrationTest | parcial (forma de error y tope 200) | "no persiste" requiere adaptador |
| validacionMarcaCatalogoInexistenteYSeparadorEnElValor | AraucanoUnitTest | GAP | falta portar la validacion de fuente |
| fechaFueraDePeriodoSeMarca | AraucanoUnitTest | GAP | falta validador de fecha por periodo |
| institucionSolicitadaQueNoCoincideConLaSesionEsProhibida | AraucanoIntegrationTest | portado (regla) | dominio.test.ts "validacion y errores" |
| institucionAjenaEnElParametroResponde403 | AraucanoIntegrationTest | GAP HTTP | requiere plugin + sesion |
| institucionPropiaEnElParametroEsAceptada | AraucanoIntegrationTest | GAP HTTP | requiere plugin + sesion |
| sinLayoutVerificadoNoSeExporta | AraucanoUnitTest / Integration | portado (regla 409) | dominio.test.ts "layout no verificado" |
| cadaInstitucionSoloExportaSusPropiosRegistros | AraucanoIntegrationTest | GAP | requiere Postgres (tenant) |
| exportacionAjenaNoSeConsultaNiDescarga | AraucanoIntegrationTest | GAP | requiere Postgres + sesion |
| catalogoDeTituloEsDelTenantDeLaSesion | AraucanoIntegrationTest | GAP | requiere Postgres |
| catalogoUpsertEsIdempotente | AraucanoIntegrationTest | GAP | requiere Postgres |
| catalogoRechazaCodigoInvalidoConAccion | AraucanoIntegrationTest | GAP (regla de codigo pendiente de portar) | dominio |
| sinteticoEsIdempotenteYReiniciable | AraucanoIntegrationTest | GAP | requiere Postgres + fuente sintetica |
| exportacionEsIdempotenteYArchivo0ExcluyeAlumnosSinOferta | AraucanoIntegrationTest | GAP | requiere export real (bloqueado por layout) |
| sintesisDeterministaMismoResultadoEnCadaCorrida | AraucanoUnitTest | GAP | fuente sintetica (AraucanoFuenteSintetica.java) no portada |
| rolCruzadoRecibeProhibidoConCodigoDeRol | AraucanoIntegrationTest | GAP | requiere sesion/RBAC (acceso) |
| AraucanoAislamientoLoginRealIntegracionTest (todos) | AraucanoAislamientoLoginRealIntegracionTest | GAP | login real: fuera de alcance sin credenciales sinteticas autorizadas |

## Gaps explicitos (no inventados)

1. **Layout real de Araucano**: no publico. `LAYOUT_VERSION = 'PROVISIONAL-V0'`. Export oficial bloqueado (409 ARAU-409-LAYOUT-NO-VERIFICADO). No se fijan separador, orden, longitud ni encoding reales.
2. **Columnas por archivo**: solo las provisionales de `ArchivoAraucano.java`.
3. **Codificaciones**: la lista completa del oraculo no se leyo en este slot; solo `UTF-8` e `ISO-8859-1` (por nombre de test). Confirmar contra `AraucanoExportService.java` antes de dar por cerrado.
4. **Rutas HTTP** `/api/demo/v1/araucano/*` (ver `docs/node/routes.tsv`, 14 filas): sin plugin Fastify. Pendiente.
5. **Persistencia** (tablas de la migracion 600-699 y su `U` de rollback): sin adaptador Node.
6. **Fuente sintetica** (`AraucanoFuenteSintetica.java`, 187 lineas): no portada; sin esto no hay test de idempotencia ni de sintesis deterministica.
7. **Sesion y RBAC** (`AraucanoSesion.java`): solo la regla de institucion; roles ADMIN/ANALISTA sin portar.
8. **Validacion de fuente** (`AraucanoExportService.java`, 380 lineas): sin portar salvo el tope de errores.

## Ejecucion

- No ejecutado. Requiere `npm test` en `backend-node` (Vitest) segun el gate del proyecto; prohibido en este slot (sin npm install, sin compilar).
- Los tests de Postgres (Testcontainers) no tienen equivalente todavia.
