import type { TxClient } from '../../../../platform/db/pool.js';
import { cuerpoIlegibleV2, problemaV2 } from './compartido-v2.js';
import type { ContextoV2, RespuestaV2, SolicitudV2 } from './tipos.js';

/**
 * Notificaciones v2 de pagos y morosos (oraculo Java ControladorPropuestasGuarani + AlmacenPropuestasGuarani).
 * Java: pago inexistente -> 404; exito -> 201 sin cuerpo; persistencia idempotente (put por clave).
 * Tabla compat_notificaciones (V1520), filtrada por tenant_id; todo SQL parametrizado.
 */

/** Transacciones de inscripcion sinteticas (oraculo Java AlmacenPropuestasGuarani.TRANSACCIONES). */
const TRANSACCIONES_SINTETICAS: ReadonlySet<number> = new Set([9001, 9002, 9003, 9004, 9005]);

const COMPAT_SOLICITUD_INVALIDA = 'COMPAT_SOLICITUD_INVALIDA';
const COMPAT_RECURSO_NO_EXISTE = 'COMPAT_RECURSO_NO_EXISTE';

export function cuerpoObjeto(cuerpo: unknown): Record<string, unknown> | undefined {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) return undefined;
  return cuerpo as Record<string, unknown>;
}

function invalida(req: SolicitudV2, mensaje: string): RespuestaV2 {
  return { status: 400, body: problemaV2(400, COMPAT_SOLICITUD_INVALIDA, mensaje, req) };
}

/**
 * Valor que Jackson no puede convertir a Integer: booleano, objeto, arreglo o texto no numerico.
 * Texto numerico ("5") Jackson lo acepta por coercion: queda en el camino ProblemDetail (pendiente).
 */
function noMapeaAEntero(valor: unknown): boolean {
  if (typeof valor === 'boolean') return true;
  if (typeof valor === 'object' && valor !== null) return true;
  return typeof valor === 'string' && !/^\s*-?\d+\s*$/.test(valor);
}

/** Fecha AAAA-MM-DD estricta (como LocalDate.parse de Java): rechaza 2026-02-30. */
export function fechaIsoValida(fecha: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (m === null) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/** Validacion de pago en el mismo orden que Java. Devuelve la respuesta de error o undefined si pasa. */
/** Cuerpo escalar o arreglo donde Java espera un objeto: Jackson no lo mapea al record. */
function cuerpoNoObjeto(req: SolicitudV2): boolean {
  const b = req.body;
  return b !== undefined && b !== null && cuerpoObjeto(b) === undefined;
}

export function validarPagoV2(req: SolicitudV2): RespuestaV2 | undefined {
  if (cuerpoNoObjeto(req)) return cuerpoIlegibleV2(req);
  const c = cuerpoObjeto(req.body);
  if (c === undefined || c['transaccion'] === undefined || c['transaccion'] === null) {
    return invalida(req, 'Falta el campo transaccion.');
  }
  if (noMapeaAEntero(c['transaccion'])) return cuerpoIlegibleV2(req);
  if (typeof c['transaccion'] !== 'number' || !Number.isInteger(c['transaccion'])) {
    return invalida(req, 'transaccion debe ser entero');
  }
  if (c['estado'] !== 'P' && c['estado'] !== 'V') return invalida(req, 'El estado debe ser P o V.');
  if (c['concepto'] !== 'C' && c['concepto'] !== 'P') return invalida(req, 'El concepto debe ser C o P.');
  return undefined;
}

/** Validacion de morosos en el mismo orden que Java. */
export function validarMorosoV2(req: SolicitudV2): RespuestaV2 | undefined {
  if (cuerpoNoObjeto(req)) return cuerpoIlegibleV2(req);
  const c = cuerpoObjeto(req.body);
  const fecha = c?.['fecha'];
  if (fecha === undefined || fecha === null || (typeof fecha === 'string' && fecha.trim() === '')) {
    return invalida(req, 'Falta el campo fecha.');
  }
  if (typeof fecha !== 'string' || !fechaIsoValida(fecha)) {
    return invalida(req, 'La fecha debe tener formato AAAA-MM-DD.');
  }
  const txs = c?.['transacciones'];
  if (txs !== undefined && txs !== null && !Array.isArray(txs)) return cuerpoIlegibleV2(req);
  if (Array.isArray(txs) && txs.some(noMapeaAEntero)) return cuerpoIlegibleV2(req);
  if (!Array.isArray(txs) || txs.length === 0 || txs.some((t) => typeof t !== 'number' || !Number.isInteger(t) || t <= 0)) {
    return invalida(req, 'transacciones debe ser una lista de enteros positivos.');
  }
  return undefined;
}

export async function persistirPagoV2(ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  const invalido = validarPagoV2(req);
  if (invalido !== undefined) return invalido;
  const c = cuerpoObjeto(req.body) as Record<string, unknown>;
  const transaccion = c['transaccion'] as number;
  if (!TRANSACCIONES_SINTETICAS.has(transaccion)) {
    return {
      status: 404,
      body: problemaV2(404, COMPAT_RECURSO_NO_EXISTE, `La inscripcion con Nº transaccion ${transaccion} no existe.`, req),
    };
  }
  await upsertNotificacion(ctx.tx, ctx.tenantId, 'pago', String(transaccion), { estado: c['estado'], concepto: c['concepto'] });
  return { status: 201 };
}

export async function persistirMorosoV2(ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  const invalido = validarMorosoV2(req);
  if (invalido !== undefined) return invalido;
  const c = cuerpoObjeto(req.body) as Record<string, unknown>;
  const fecha = c['fecha'] as string;
  const transacciones = c['transacciones'] as number[];
  for (const t of transacciones) {
    await upsertNotificacion(ctx.tx, ctx.tenantId, 'moroso', String(t), { fecha });
  }
  return { status: 201 };
}

async function upsertNotificacion(
  tx: TxClient,
  tenantId: string,
  tipo: 'pago' | 'moroso',
  clave: string,
  datos: Record<string, unknown>,
): Promise<void> {
  await tx.query(
    `INSERT INTO compat_notificaciones (tenant_id, tipo, clave, datos)
     VALUES ($1, $2, $3, $4::jsonb)
     ON CONFLICT (tenant_id, tipo, clave)
     DO UPDATE SET datos = EXCLUDED.datos, updated_at = now()`,
    [tenantId, tipo, clave, JSON.stringify(datos)],
  );
}
