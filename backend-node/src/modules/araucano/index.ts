/**
 * Modulo araucano (Slot 14) del backend Node. Sin plugin Fastify todavia: las rutas
 * /api/demo/v1/araucano/* (ver docs/node/routes.tsv) quedan pendientes y se registran aca cuando exista
 * el adaptador de persistencia (tablas de la migracion 600-699 y su U de rollback).
 *
 * Exporta dominio puro, tipos de DTO y fixtures sinteticos. Ver docs/node/test-map-araucano.md para
 * la correspondencia Java -> Vitest y los GAPS explicitos.
 */
export {
  ARCHIVOS,
  CODIFICACIONES,
  CODIGOS_ERROR,
  LAYOUT_VERSION,
  MAX_DETALLES_ERROR,
  NUMEROS_ARCHIVO,
  RANGO_PERIODO,
  AraucanoError,
  buscarArchivo,
  caracteresNoRepresentables,
  errorValidacion,
  exigirLayoutAutorizado,
  solicitudInvalida,
  validarCodificacion,
  validarInstitucionSolicitada,
  validarPeriodo,
} from './dominio.js';
export type {
  Codificacion,
  CodigoError,
  DefinicionArchivo,
  DetalleError,
  RespuestaError,
  VentanaPeriodo,
} from './dominio.js';

/** DTOs de la API propia (espejo de AraucanoDto.java). Sin datos nominales. */
export interface PaginaAraucano<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface InstitucionAraucano {
  codigo: string;
  nombre: string;
  activa: boolean;
}

export interface TituloAraucano {
  codigo: string;
  nombre: string;
  activo: boolean;
}

export interface ExportacionSolicitud {
  archivos: number[];
  codificacion: string;
  institucion?: string;
}

export interface ExportacionAraucano {
  id: number;
  periodoAnio: number;
  archivo: number;
  layoutVersion: string;
  codificacion: string;
  registros: number;
  sha256: string;
}

export interface SinteticoResultado {
  periodoAnio: number;
  catalogoInsertado: number;
  registrosInsertados: number;
  registrosExistentes: number;
  registrosPorArchivo: Record<string, number>;
}

export interface BorradoAraucano {
  periodoAnio: number;
  registrosBorrados: number;
  exportacionesBorradas: number;
}
