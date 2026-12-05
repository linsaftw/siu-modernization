/**
 * Operaciones Guarani v1 de propuestas formativas, planes, notificaciones de pago y morosos
 * (port de ControladorPropuestasGuarani y AlmacenPropuestasGuarani). Las propuestas se leen desde
 * PostgreSQL (compat_propuestas, siembra idempotente desde datos sinteticos). Planes y actividades
 * son datos sinteticos de solo lectura.
 */
import type { TxClient } from '../../../../platform/db/pool.js';
import { crearPropuestasStore, type PropuestaCompat } from '../../store/propuestasStore.js';
import { PROPUESTAS, type Fila } from './datos.js';
import {
  ACTIVIDADES_PLAN_JAVA,
  PLANES_VERSIONES_JAVA,
  cumpleFiltroJava,
  enteroJava,
  filtroJava,
  problemaJava,
  type FiltroJava,
} from './datosOraculoG12.js';
import {
  CODIGO_CUERPO_ILEGIBLE,
  ErrorCompat,
  type HandlerCompat,
  filtrar,
  noExisteRecurso,
  OK,
  paginar,
  solicitudInvalida,
} from './tipos.js';

const propuestas = crearPropuestasStore();

/** Transacciones de inscripcion sinteticas (oraculo Java AlmacenPropuestasGuarani.TRANSACCIONES). */
const TRANSACCIONES_SINTETICAS: ReadonlySet<number> = new Set([9001, 9002, 9003, 9004, 9005]);

const FILTRO_PROPUESTAS = {
  propuesta_codigo: 'codigo',
  propuesta_nombre: 'nombre',
  ra_codigo: 'responsables_academicas.codigo',
  ra_nombre: 'responsables_academicas.nombre',
} as const;


/** Siembra idempotente de propuestas sinteticas dentro de la transaccion del request. */
async function sembrar(tx: TxClient, tenantId: string): Promise<void> {
  for (const p of PROPUESTAS) {
    await propuestas.sembrar(tx, tenantId, String(p['propuesta']), p);
  }
}

function aFila(p: PropuestaCompat): Fila {
  return p.datos;
}

/** GET /propuestas-formativas: lista desde compat_propuestas. */
export const listarPropuestas: HandlerCompat = async (ctx) => {
  for (const [parametro, valor] of Object.entries(ctx.query)) {
    if (parametro in FILTRO_PROPUESTAS && valor !== undefined && valor.includes(';')) {
      const filtro = filtroJava(valor);
      if (!filtro.valida) throw solicitudInvalida(`Condicion de filtro no soportada: ${filtro.condicion}`);
    }
  }
  const filas = await ctx.transaccion(async (tx) => {
    await sembrar(tx, ctx.tenantId);
    return propuestas.listar(tx, ctx.tenantId);
  });
  return OK(paginar(ordenarPropuestas(filtrar(filas.map(aFila), ctx.query, FILTRO_PROPUESTAS), ctx.query['order']), ctx.query));
};

/** Orden `+/-campo` de ControladorPropuestasGuarani.orden (defecto +propuesta_nombre); el "+" de un query string llega como espacio. */
function ordenarPropuestas(filas: readonly Fila[], order: string | undefined): Fila[] {
  const o = (order ?? '+propuesta_nombre').trim();
  const descendente = o.startsWith('-');
  const campo = o.startsWith('-') || o.startsWith('+') ? o.slice(1) : o;
  const clave = campo === 'propuesta_codigo' ? 'codigo' : campo === 'propuesta_nombre' ? 'nombre' : null;
  if (clave === null) throw solicitudInvalida(`Orden no soportado: ${order ?? ''}`);
  const valor = (f: Fila): string => (typeof f[clave] === 'string' ? f[clave] : '');
  const salida = [...filas].sort((a, b) => (valor(a) < valor(b) ? -1 : valor(a) > valor(b) ? 1 : 0));
  return descendente ? salida.reverse() : salida;
}

/** GET /propuestas-formativas/{id_propuesta}. */
export const obtenerPropuesta: HandlerCompat = async (ctx) => {
  const id = ctx.params['id_propuesta'] ?? '';
  if (!/^\d+$/.test(id)) throw solicitudInvalida('id_propuesta debe ser entero');
  const encontrada = await ctx.transaccion(async (tx) => {
    await sembrar(tx, ctx.tenantId);
    return propuestas.obtener(tx, ctx.tenantId, id);
  });
  if (encontrada === undefined) throw noExisteRecurso(`La propuesta formativa ${id} no existe.`);
  return OK(aFila(encontrada));
};

function textoDe(fila: Fila, campo: string): string | null {
  const valor = fila[campo];
  return typeof valor === 'string' ? valor : null;
}

function textoAnidado(fila: Fila, padre: string, campo: string): string | null {
  const hijo = fila[padre];
  if (typeof hijo !== 'object' || hijo === null) return null;
  const valor = (hijo as Readonly<Record<string, unknown>>)[campo];
  return typeof valor === 'string' ? valor : null;
}

/** Parametro de planes-versiones y el campo que compara (ControladorPropuestasGuarani.planes-versiones). */
const REGLAS_PLANES_JAVA: ReadonlyArray<readonly [string, (fila: Fila) => string | null]> = [
  ['propuesta_nombre', (f) => textoAnidado(f, 'propuesta', 'nombre')],
  ['propuesta_codigo', (f) => textoAnidado(f, 'propuesta', 'codigo')],
  ['plan_nombre', (f) => textoAnidado(f, 'plan', 'nombre')],
  ['plan_codigo', (f) => textoAnidado(f, 'plan', 'codigo')],
  ['version_nombre', (f) => textoDe(f, 'nombre')],
  ['version_codigo', (f) => textoDe(f, 'codigo')],
  // titulo_araucano no tiene campo propio en el modelo sintetico: el oraculo compara con el nombre de la version.
  ['titulo_araucano', (f) => textoDe(f, 'nombre')],
];

/** GET /planes-versiones: filtros con condicion (ver filtroJava), sin paginar (ControladorPropuestasGuarani). */
export const listarPlanesVersiones: HandlerCompat = async (ctx) => {
  const instancia = '/guarani/rest/v1/planes-versiones';
  const filtros: Array<readonly [FiltroJava, (fila: Fila) => string | null]> = [];
  for (const [parametro, campo] of REGLAS_PLANES_JAVA) {
    const crudo = ctx.query[parametro];
    if (crudo === undefined) continue;
    const filtro = filtroJava(crudo);
    if (!filtro.valida) {
      return problemaJava(400, 'COMPAT_SOLICITUD_INVALIDA', `Condicion de filtro no soportada: ${filtro.condicion}`, instancia);
    }
    filtros.push([filtro, campo]);
  }
  return OK(PLANES_VERSIONES_JAVA.filter((v) => filtros.every(([f, campo]) => cumpleFiltroJava(f, campo(v)))));
};

/** GET /planes-versiones/{id_plan_version}/actividades (id no entero o inexistente: 404 ProblemDetail). */
export const actividadesPlanVersion: HandlerCompat = async (ctx) => {
  const id = ctx.params['id_plan_version'] ?? '';
  const instancia = `/guarani/rest/v1/planes-versiones/${id}/actividades`;
  const numero = enteroJava(id);
  const existe = numero !== null && PLANES_VERSIONES_JAVA.some((v) => v['plan_version'] === numero);
  if (numero === null || !existe) {
    return problemaJava(404, 'COMPAT_RECURSO_NO_EXISTE', `El plan version ${id} no existe.`, instancia);
  }
  return OK(ACTIVIDADES_PLAN_JAVA[numero] ?? []);
};

/**
 * POST /notificaciones-pagos: valida transaccion (entero) y estado (texto). Solo acepta la
 * notificacion; no hay store de pagos compat, por lo que no se persiste ni se concilia.
 */
export const notificacionesPagos: HandlerCompat = async (ctx) => {
  const crudo = ctx.cuerpo;
  if (crudo !== undefined && crudo !== null && (typeof crudo !== 'object' || Array.isArray(crudo))) {
    throw new ErrorCompat(400, CODIGO_CUERPO_ILEGIBLE, 'cuerpo no mapeable');
  }
  const cuerpo = cuerpoObjetoOpcional(ctx.cuerpo);
  const transaccion = cuerpo['transaccion'];
  if (transaccion === undefined || transaccion === null) throw solicitudInvalida('Falta el campo transaccion.');
  if (typeof transaccion === 'boolean' || (typeof transaccion === 'object' && transaccion !== null)
    || (typeof transaccion === 'string' && !/^\s*-?\d+\s*$/.test(transaccion))) {
    throw new ErrorCompat(400, CODIGO_CUERPO_ILEGIBLE, 'transaccion no mapeable');
  }
  if (typeof transaccion !== 'number' || !Number.isInteger(transaccion)) {
    throw solicitudInvalida('transaccion debe ser entero');
  }
  if (cuerpo['estado'] !== 'P' && cuerpo['estado'] !== 'V') throw solicitudInvalida('El estado debe ser P o V.');
  if (cuerpo['concepto'] !== 'C' && cuerpo['concepto'] !== 'P') throw solicitudInvalida('El concepto debe ser C o P.');
  if (!TRANSACCIONES_SINTETICAS.has(transaccion)) {
    throw noExisteRecurso(`La inscripcion con Nº transaccion ${transaccion} no existe.`);
  }
  return { status: 201 };
};

/** POST /morosos: valida fecha (AAAA-MM-DD) y transacciones (enteros positivos); no se persiste. */
export const morosos: HandlerCompat = async (ctx) => {
  const cuerpo = cuerpoObjetoOpcional(ctx.cuerpo);
  const fecha = cuerpo['fecha'];
  if (typeof fecha !== 'string' || fecha.trim() === '') throw solicitudInvalida('Falta el campo fecha.');
  if (!esFechaIso(fecha)) throw solicitudInvalida('La fecha debe tener formato AAAA-MM-DD.');
  const transacciones = cuerpo['transacciones'];
  if (
    !Array.isArray(transacciones) ||
    transacciones.length === 0 ||
    transacciones.some((t) => typeof t !== 'number' || !Number.isInteger(t) || t <= 0)
  ) {
    throw solicitudInvalida('transacciones debe ser una lista de enteros positivos.');
  }
  return { status: 201 };
};

/** Cuerpo ausente o no objeto se trata como objeto vacio (Java: campo faltante). */
function cuerpoObjetoOpcional(cuerpo: unknown): Record<string, unknown> {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) return {};
  return cuerpo as Record<string, unknown>;
}

function esFechaIso(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}
