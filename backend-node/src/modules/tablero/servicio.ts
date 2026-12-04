/**
 * Casos de uso del tablero W02: consulta de indicador, agregados de retencion y export CSV.
 * Cada respuesta pasa por la misma decision de supresion (gruposOcultos) antes de publicarse.
 * CSV y JSON comparten la vista cruda: los decimales conservan su escala en CSV ("0.5000") y pasan
 * a numero solo en JSON.
 */
import {
  ESPEC_AGREGADOS,
  ESPEC_COBERTURA,
  ESPEC_DEDICACIONES,
  ESPEC_OFERTA,
  ESPEC_RETENCION,
  construirVista,
  gruposOcultos,
  type FilaSalida,
  type Valor,
} from './agregacion.js';
import { generarCsv } from './csv.js';
import { type CodigoIndicador, type Filtros } from './dominio.js';
import { validarK } from './supresion.js';
import { filasDedicacion, filasOferta, filasRetencion, type ConsultaDb } from './repositorio.js';

export interface ParametrosTablero {
  readonly db: ConsultaDb;
  /** Umbral k de supresion; nunca menor que 5 (validarK). */
  readonly k: number;
}

export interface FilaJson {
  readonly dimensiones: Readonly<Record<string, string>>;
  readonly metricas: Readonly<Record<string, number | string | null>>;
  readonly suprimido: boolean;
}

export interface RespuestaIndicador {
  readonly indicador: string;
  readonly institucion: string;
  readonly periodo: string | null;
  readonly k: number;
  readonly dimensiones: readonly string[];
  readonly metricas: readonly string[];
  readonly filas: readonly FilaJson[];
}

export interface FilaAgregadaJson {
  readonly grupo: string | null;
  readonly poblacion: number | null;
  readonly retenidos: number | null;
  readonly suprimido: boolean;
}

interface VistaCruda {
  readonly dimensiones: readonly string[];
  readonly metricas: readonly string[];
  readonly decimales: ReadonlySet<string>;
  readonly filas: readonly FilaSalida[];
}

/** Decimales (texto de escala fija) pasan a numero en JSON; enteros y nulos no cambian. */
function aJson(valor: Valor, esDecimal: boolean): number | string | null {
  if (valor === null) {
    return null;
  }
  if (esDecimal && typeof valor === 'string') {
    return Number(valor);
  }
  return valor;
}

function aRespuesta(base: Omit<RespuestaIndicador, 'dimensiones' | 'metricas' | 'filas'>, vista: VistaCruda): RespuestaIndicador {
  return {
    ...base,
    dimensiones: vista.dimensiones,
    metricas: vista.metricas,
    filas: vista.filas.map((fila) => {
      const metricas: Record<string, number | string | null> = {};
      for (const [nombre, valor] of Object.entries(fila.metricas)) {
        metricas[nombre] = aJson(valor, vista.decimales.has(nombre));
      }
      return { dimensiones: fila.dimensiones, metricas, suprimido: fila.suprimido };
    }),
  };
}

function periodoRequerido(filtros: Filtros): string {
  if (filtros.periodo === null) {
    throw new Error('periodo requerido para este indicador (validado antes de llegar aqui)');
  }
  return filtros.periodo;
}

async function vistaIndicador(params: ParametrosTablero, codigo: CodigoIndicador, filtros: Filtros): Promise<VistaCruda> {
  const k = validarK(params.k);
  const { db } = params;
  switch (codigo) {
    case 'oferta': {
      const universo = await filasOferta(db, filtros.institucion, periodoRequerido(filtros));
      const ocultos = gruposOcultos(universo, ESPEC_OFERTA, k);
      return {
        dimensiones: ESPEC_OFERTA.dimensiones,
        metricas: ESPEC_OFERTA.metricas,
        decimales: ESPEC_OFERTA.decimales,
        filas: construirVista(universo, ESPEC_OFERTA, filtros, ocultos, k),
      };
    }
    case 'cobertura': {
      const universo = await filasOferta(db, filtros.institucion, periodoRequerido(filtros));
      const ocultos = gruposOcultos(universo, ESPEC_COBERTURA, k);
      return {
        dimensiones: ESPEC_COBERTURA.dimensiones,
        metricas: ESPEC_COBERTURA.metricas,
        decimales: ESPEC_COBERTURA.decimales,
        filas: construirVista(universo, ESPEC_COBERTURA, filtros, ocultos, k),
      };
    }
    case 'retencion': {
      // Universo = toda la institucion: el filtro de periodo solo elige filas, no cambia la supresion.
      const universo = await filasRetencion(db, filtros.institucion, null);
      const ocultos = gruposOcultos(universo, ESPEC_RETENCION, k);
      return {
        dimensiones: ESPEC_RETENCION.dimensiones,
        metricas: ESPEC_RETENCION.metricas,
        decimales: ESPEC_RETENCION.decimales,
        filas: construirVista(universo, ESPEC_RETENCION, filtros, ocultos, k),
      };
    }
    case 'dedicaciones': {
      const universo = await filasDedicacion(db, filtros.institucion, periodoRequerido(filtros));
      const ocultos = gruposOcultos(universo, ESPEC_DEDICACIONES, k);
      return {
        dimensiones: ESPEC_DEDICACIONES.dimensiones,
        metricas: ESPEC_DEDICACIONES.metricas,
        decimales: ESPEC_DEDICACIONES.decimales,
        filas: construirVista(universo, ESPEC_DEDICACIONES, filtros, ocultos, k),
      };
    }
  }
}

export async function consultarIndicador(
  params: ParametrosTablero,
  codigo: CodigoIndicador,
  filtros: Filtros,
): Promise<RespuestaIndicador> {
  const vista = await vistaIndicador(params, codigo, filtros);
  return aRespuesta(
    { indicador: codigo, institucion: filtros.institucion, periodo: filtros.periodo, k: validarK(params.k) },
    vista,
  );
}

export async function exportarCsv(params: ParametrosTablero, codigo: CodigoIndicador, filtros: Filtros): Promise<string> {
  const vista = await vistaIndicador(params, codigo, filtros);
  return generarCsv(vista.dimensiones, vista.metricas, vista.filas);
}

export async function agregadosRetencion(
  params: ParametrosTablero,
  institucion: string,
  periodo: string,
  carrera: string | null,
): Promise<FilaAgregadaJson[]> {
  const k = validarK(params.k);
  const universo = await filasRetencion(params.db, institucion, periodo);
  // TableroService.agregados() (oraculo Java) suprime solo el grupo con poblacion < k:
  // no hereda de subgrupos ni agrega supresion complementaria. construirVista ya lo aplica.
  const ocultos = new Set<string>();
  const filtros: Filtros = { institucion, periodo, carrera, turno: null, cohorte: null };
  return construirVista(universo, ESPEC_AGREGADOS, filtros, ocultos, k).map((fila) => ({
    grupo: fila.dimensiones['carrera'] ?? null,
    poblacion: numeroONulo(fila.metricas['poblacion']),
    retenidos: numeroONulo(fila.metricas['retenidos']),
    suprimido: fila.suprimido,
  }));
}

function numeroONulo(valor: Valor | undefined): number | null {
  return typeof valor === 'number' ? valor : null;
}
