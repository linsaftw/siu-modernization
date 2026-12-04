import { ErrorCompat, type HandlerCompat } from '../v1/tipos.js';
import type { OperacionCompat } from '../../operaciones.js';
import { DETALLE_404_V2, noImplementado, problemaV2 } from './compartido-v2.js';
import type { ContextoV2, RespuestaV2, SolicitudV2 } from './tipos.js';

export type Adaptado = (ctx: ContextoV2, req: SolicitudV2, op: OperacionCompat) => Promise<RespuestaV2>;

/**
 * Cursos y comisiones v2 del oraculo Java (ControladorCursosGuarani) responden cada 404 con un detalle
 * especifico que incluye los ids del path y el codigo COMPAT_RECURSO_NO_EXISTE. Envuelve un adaptador
 * y reemplaza solo el cuerpo de los 404.
 */
export function conDetalleJava(a: Adaptado, detalle: (req: SolicitudV2) => string): Adaptado {
  return async (ctx, req, op) => {
    const r = await a(ctx, req, op);
    if (r.status !== 404) return r;
    return { status: 404, body: problemaV2(404, 'COMPAT_RECURSO_NO_EXISTE', detalle(req), req) };
  };
}

/** Traduce un ErrorCompat de v1 al cuerpo de error v2 (detalle generico en 404 como en Java). */
function errorDesdeV1(error: ErrorCompat, req: SolicitudV2): RespuestaV2 {
  const detalle = error.status === 404 ? DETALLE_404_V2 : error.message;
  return {
    status: error.status as 400 | 404 | 409 | 412,
    body: problemaV2(error.status, error.codigo, detalle, req),
  };
}

function ejecutarV1(h: HandlerCompat, ctx: ContextoV2, req: SolicitudV2) {
  return h({
    tenantId: ctx.tenantId,
    params: req.params,
    query: req.query,
    cuerpo: req.body,
    ifMatch: undefined,
    transaccion: (fn) => fn(ctx.tx),
  });
}

/**
 * Reusa un handler de lectura v1 para la misma operacion v2. El Java de guarani_v2 comparte controlador
 * con v1 en estas rutas (ControladorGuaraniPersonas, ControladorCursosGuarani, etc.), asi que la logica y
 * los datos sinteticos son los mismos. La forma v2 no se valido campo a campo: el handler declara `parcial`.
 */
export function desdeV1(h: HandlerCompat): Adaptado {
  return async (ctx, req, op) => {
    try {
      const r = await ejecutarV1(h, ctx, req);
      // Los handlers v1 devuelven el 404 como respuesta (no lanzan): se traduce igual que un ErrorCompat.
      if (r.status === 404) return errorDesdeV1(new ErrorCompat(404, 'COMPAT_NO_ENCONTRADO', ''), req);
      if (r.status === 400) {
        const cuerpo = r.cuerpo as { detail?: unknown; codigo?: unknown } | undefined;
        const detalle = typeof cuerpo?.detail === 'string' ? cuerpo.detail : '';
        const codigo = typeof cuerpo?.codigo === 'string' ? cuerpo.codigo : 'COMPAT_PARAMETROS_INVALIDOS';
        return errorDesdeV1(new ErrorCompat(400, codigo, detalle), req);
      }
      if (r.status !== 200) {
        return { status: 500, body: problemaV2(500, 'ERROR_INTERNO', `${op.metodo} ${op.ruta}: estado v1 no previsto`, req) };
      }
      return { status: 200, body: r.cuerpo ?? null };
    } catch (error) {
      if (error instanceof ErrorCompat) return errorDesdeV1(error, req);
      throw error;
    }
  };
}

/**
 * Escritura v2 sobre un handler v1 que persiste en PostgreSQL (mismo client de la transaccion).
 * Propaga el estado de exito real (200/201/204).
 */
export function escrituraV1(h: HandlerCompat): Adaptado {
  return async (ctx, req) => {
    try {
      const r = await ejecutarV1(h, ctx, req);
      if (r.status === 201) return { status: 201 };
      if (r.status === 204) return { status: 204 };
      return { status: 200, body: r.cuerpo ?? null };
    } catch (error) {
      if (error instanceof ErrorCompat) return errorDesdeV1(error, req);
      throw error;
    }
  };
}

/**
 * Escritura v2 que el handler v1 no persiste (solo valida). Los errores de validacion de v1 se
 * devuelven tal cual; un exito de v1 NO se devuelve como 2xx sin efecto: queda 501.
 */
export function validacionV1(h: HandlerCompat, motivo: string): Adaptado {
  return async (ctx, req, op) => {
    try {
      await ejecutarV1(h, ctx, req);
      return noImplementado(op, `${motivo}; la validacion pasa pero no hay persistencia v2`, req);
    } catch (error) {
      if (error instanceof ErrorCompat) return errorDesdeV1(error, req);
      throw error;
    }
  };
}
