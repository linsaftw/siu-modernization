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
