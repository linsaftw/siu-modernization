/**
 * Modulo araucano (Slot 14) del backend Node. Sin plugin Fastify todavia: las rutas
 * /api/demo/v1/araucano/* (ver docs/node/routes.tsv) quedan pendientes y se registran aca cuando exista
 * el adaptador de persistencia (tablas de la migracion 600-699 y su U de rollback).
 *
 * Exporta dominio puro, tipos de DTO y fixtures sinteticos. Ver docs/node/test-map-araucano.md para
 * la correspondencia Java -> Vitest y los GAPS explicitos.
 */
export { ARCHIVOS, CODIFICACIONES, CODIGOS_ERROR, LAYOUT_VERSION, MAX_DETALLES_ERROR, NUMEROS_ARCHIVO, RANGO_PERIODO, AraucanoError, buscarArchivo, caracteresNoRepresentables, errorValidacion, exigirLayoutAutorizado, solicitudInvalida, validarCodificacion, validarInstitucionSolicitada, validarPeriodo, } from './dominio.js';
//# sourceMappingURL=index.js.map