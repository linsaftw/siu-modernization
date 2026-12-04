import { OPERACIONES_GUARANI, type OperacionCompat } from '../../operaciones.js';
import { noImplementado } from './compartido-v2.js';
import { definicionReal, handlerReal } from './operaciones-reales.js';
import type { HandlerV2 } from './tipos.js';

export type { ContextoV2, HandlerV2, RespuestaV2, SolicitudV2, EstadoHandlerV2 } from './tipos.js';

/** Motivo de GAP por familia de ruta v2. Sin fuente autorizada en el repo: no se inventa semantica. */
function motivoGap(op: OperacionCompat): string {
  const r = op.ruta;
  if (r.includes('/alumnos')) return 'sin fuente de datos de alumnos/calidades en el repo; pendiente de contrato autorizado';
  if (r.includes('/personas') || r.includes('/docentes')) {
    return 'sin fuente de personas/docentes persistida en compat; pendiente de contrato autorizado';
  }
  if (r.includes('/cursos') || r.includes('/comisiones') || r.includes('/oferta-cursos')) {
    return 'cursos/comisiones v2 sin store persistido en compat; semantica de deltas v1 no compartida aun';
  }
  if (r.includes('/convocatorias') || r.includes('/preinscriptos') || r.includes('/inscripciones') || r.includes('/reaperturas')) {
    return 'convocatorias/inscripciones v2 sin store persistido; escrituras no se simulan (no 2xx sin efecto real)';
  }
  if (r.includes('/planes-versiones')) return 'planes-versiones v2 sin store persistido; actividades sin fuente';
  if (r.includes('/notificaciones-pagos') || r.includes('/morosos')) {
    return 'notificaciones de pago y morosos requieren persistencia idempotente y fuente del proceso; no implementado';
  }
  return 'sin implementacion verificada';
}

function construir(op: OperacionCompat): HandlerV2 {
  const def = definicionReal(op);
  if (def !== undefined) return handlerReal(op, def);
  const motivo = motivoGap(op);
  return {
    op,
    estado: 'gap',
    nota: motivo,
    ejecutar: async (_ctx, req) => noImplementado(op, motivo, req),
  };
}

/** Un handler por operacion v2 de operaciones.ts (44). Orden estable: el de operaciones.ts. */
export const HANDLERS_V2: readonly HandlerV2[] = OPERACIONES_GUARANI.filter((op) => op.version === 'v2').map(construir);
