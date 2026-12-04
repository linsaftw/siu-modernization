import type { OperacionCompat } from '../../operaciones.js';
import { noEncontrado, parametro } from './compartido-v2.js';
import type { ContextoV2, HandlerV2, RespuestaV2, SolicitudV2 } from './tipos.js';

/**
 * Operaciones v2 con respuesta real. Clave: `${metodo} ${ruta}` tal como en operaciones.ts.
 * Cada una es un handler independiente; las no listas aqui quedan como GAP en index.ts.
 */
type Ejecutor = (ctx: ContextoV2, req: SolicitudV2, op: OperacionCompat) => Promise<RespuestaV2>;

interface Definicion {
  readonly estado: 'real' | 'parcial';
  readonly nota: string;
  readonly ejecutar: Ejecutor;
}

/** GET /status: 200 si la API responde (spec: Void, 200). */
const status: Definicion = {
  estado: 'real',
  nota: 'spec status: 200 Void si la API esta activa',
  ejecutar: async () => ({ status: 200, body: null }),
};

/**
 * GET /info. El schema `info` (guarani_v2.json) tiene campos opcionales sin valores verificados.
 * Solo se publica el nombre de la demo y la version de API, no una version de Guarani inventada.
 */
const info: Definicion = {
  estado: 'parcial',
  nota: 'schema info opcional; version Guarani no verificada, solo api_version y nombre demo',
  ejecutar: async () => ({
    status: 200,
    body: { nombre: 'Campus Abierto Demo (compat v2 sintetica)', api_version: 'v2' },
  }),
};

/** GET /propuestas-formativas: lista desde compat_propuestas del tenant. Forma: datos sembrados tal cual. */
const propuestasListar: Definicion = {
  estado: 'parcial',
  nota: 'lista datos sembrados del tenant; forma Propuesta del spec no validada campo a campo',
  ejecutar: async (ctx) => {
    const filas = await ctx.propuestas.listar(ctx.tx, ctx.tenantId);
    return { status: 200, body: filas.map((f) => f.datos) };
  },
};

/** GET /propuestas-formativas/{id_propuesta}: 404 si el id no existe en el tenant. */
const propuestaPorId: Definicion = {
  estado: 'parcial',
  nota: 'devuelve datos sembrados; forma Propuesta del spec no validada campo a campo',
  ejecutar: async (ctx, req, op) => {
    const id = parametro(req.params, 'id_propuesta');
    if (id === undefined) return noEncontrado(op, 'id_propuesta vacio');
    const fila = await ctx.propuestas.obtener(ctx.tx, ctx.tenantId, id);
    if (fila === undefined) return noEncontrado(op, `propuesta ${id} inexistente`);
    return { status: 200, body: fila.datos };
  },
};

const DEFINICIONES: Readonly<Record<string, Definicion>> = {
  'GET /guarani/rest/v2/status': status,
  'GET /guarani/rest/v2/info': info,
  'GET /guarani/rest/v2/propuestas-formativas': propuestasListar,
  'GET /guarani/rest/v2/propuestas-formativas/{id_propuesta}': propuestaPorId,
};

export function definicionReal(op: OperacionCompat): Definicion | undefined {
  return DEFINICIONES[`${op.metodo} ${op.ruta}`];
}

export function handlerReal(op: OperacionCompat, def: Definicion): HandlerV2 {
  return {
    op,
    estado: def.estado,
    nota: def.nota,
    ejecutar: (ctx, req) => def.ejecutar(ctx, req, op),
  };
}
