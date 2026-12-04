/**
 * Operaciones Guarani v1 de convocatorias, inscripciones y preinscriptos (port de
 * ControladorInscripcionesGuarani y ControladorConvocatoriasGuarani). Datos sinteticos.
 *
 * PUT /convocatorias/{id}: los cambios se guardan en un overlay en memoria del plugin (no en
 * PostgreSQL). Queda como GAP PARCIAL hasta que exista store persistente para convocatorias.
 */
import {
  AGENDA_PREINSCRIPTO,
  ASPIRANTES,
  CONVOCATORIAS,
  DEFINICIONES_CONVOCATORIA,
  INSCRIPCIONES,
  INSCRIPCIONES_MESAS,
  PREINSCRIPTOS,
  type Fila,
} from './datos.js';
import {
  type HandlerCompat,
  cuerpoObjeto,
  filtrar,
  noEncontrado,
  OK,
  paginar,
  SIN_CONTENIDO,
  solicitudInvalida,
} from './tipos.js';

const FILTRO_CONVOCATORIAS = { titulo: 'titulo' } as const;
const FILTRO_INSCRIPCIONES = {
  comision: 'id_comision',
  nro_transaccion: 'nro_transaccion',
  estado_inscripcion: 'estado',
} as const;
const FILTRO_INSCRIPCIONES_MESAS = {
  nro_transaccion: 'nro_transaccion',
  llamado_mesa: 'llamado_mesa',
} as const;
const FILTRO_PREINSCRIPTOS = {
  usuario: 'usuario',
  pais: 'pais',
  tipo_documento: 'tipo_documento',
  numero_documento: 'numero_documento',
} as const;

const CAMPOS_FECHA_PUT = ['fecha_desde', 'fecha_hasta', 'fecha_evaluacion_ha_desde', 'fecha_evaluacion_ha', 'descripcion'] as const;

/** Overlay de definiciones de convocatoria, por instancia de plugin (no persistido). */
export type OverlayConvocatorias = Map<string, Fila>;

export function crearHandlersInscripciones(overlay: OverlayConvocatorias): Readonly<Record<string, HandlerCompat>> {
  function definicion(id: string): Fila | undefined {
    const base = DEFINICIONES_CONVOCATORIA[id];
    if (base === undefined) return undefined;
    return overlay.get(id) ?? base;
  }

  const listarConvocatorias: HandlerCompat = async (ctx) =>
    OK(paginar(filtrar(CONVOCATORIAS, ctx.query, FILTRO_CONVOCATORIAS), ctx.query));

  const listarInscripciones: HandlerCompat = async (ctx) =>
    OK(paginar(filtrar(INSCRIPCIONES, ctx.query, FILTRO_INSCRIPCIONES), ctx.query));

  const listarInscripcionesMesas: HandlerCompat = async (ctx) =>
    OK(paginar(filtrar(INSCRIPCIONES_MESAS, ctx.query, FILTRO_INSCRIPCIONES_MESAS), ctx.query));

  const listarPreinscriptos: HandlerCompat = async (ctx) =>
    OK(paginar(filtrar(PREINSCRIPTOS, ctx.query, FILTRO_PREINSCRIPTOS), ctx.query));

  const actualizarConvocatoria: HandlerCompat = async (ctx) => {
    const id = ctx.params['id_convocatoria'] ?? '';
    const base = DEFINICIONES_CONVOCATORIA[id];
    if (base === undefined) throw noEncontrado('Convocatoria');
    const cuerpo = cuerpoObjeto(ctx.cuerpo);
    const cambios: Record<string, unknown> = {};
    for (const campo of CAMPOS_FECHA_PUT) {
      const valor = cuerpo[campo];
      if (valor === undefined) continue;
      if (typeof valor !== 'string') throw solicitudInvalida(`${campo} debe ser texto`);
      cambios[campo] = valor;
    }
    overlay.set(id, { ...(overlay.get(id) ?? base), ...cambios });
    return SIN_CONTENIDO;
  };

  const definicionConvocatoria: HandlerCompat = async (ctx) => {
    const actual = definicion(ctx.params['id_convocatoria'] ?? '');
    if (actual === undefined) throw noEncontrado('Convocatoria');
    return OK([actual]);
  };

  const aspirantesConvocatoria: HandlerCompat = async (ctx) => {
    const id = ctx.params['id_convocatoria'] ?? '';
    if (DEFINICIONES_CONVOCATORIA[id] === undefined) throw noEncontrado('Convocatoria');
    return OK(ASPIRANTES[id] ?? []);
  };

  const agendaPreinscripto: HandlerCompat = async (ctx) => {
    const id = ctx.params['id_preinscripcion'] ?? '';
    if (!PREINSCRIPTOS.some((p) => p['id_preinscripcion'] === id)) throw noEncontrado('Preinscripto');
    const fecha = ctx.query['fecha'];
    const agenda = (AGENDA_PREINSCRIPTO[id] ?? []).filter((a) => fecha === undefined || a['fecha'] === fecha);
    return OK(agenda);
  };

  const inscripcionPorId: HandlerCompat = async (ctx) => {
    const id = ctx.params['id_inscripcion'] ?? '';
    const encontrada = INSCRIPCIONES.find((i) => String(i['inscripcion']) === id);
    if (encontrada === undefined) throw noEncontrado('Inscripcion');
    return OK(encontrada);
  };

  return {
    listarConvocatorias,
    listarInscripciones,
    listarInscripcionesMesas,
    listarPreinscriptos,
    actualizarConvocatoria,
    definicionConvocatoria,
    aspirantesConvocatoria,
    agendaPreinscripto,
    inscripcionPorId,
  };
}
