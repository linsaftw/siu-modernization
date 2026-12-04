/**
 * Operaciones Guarani v1 de convocatorias, inscripciones y preinscriptos (port de
 * ControladorInscripcionesGuarani y ControladorConvocatoriasGuarani). Datos sinteticos.
 *
 * PUT /convocatorias/{id}: los cambios se guardan en un overlay en memoria del plugin (no en
 * PostgreSQL). Queda como GAP PARCIAL hasta que exista store persistente para convocatorias.
 */
import {
  CONVOCATORIAS,
  DEFINICIONES_CONVOCATORIA,
  INSCRIPCIONES,
  type Fila,
} from './datos.js';
import {
  AGENDA_PREINSCRIPTO_JAVA,
  INSCRIPCIONES_LISTA_JAVA,
  INSCRIPCIONES_MESAS_JAVA,
  PREINSCRIPTOS_JAVA,
  enteroJava,
  problemaJava,
} from './datosOraculoG12.js';
import { ASPIRANTES_JAVA } from './datosOraculoR1.js';
import {
  ErrorCompat,
  type HandlerCompat,
  filtrar,
  noEncontrado,
  OK,
  paginar,
  SIN_CONTENIDO,
  solicitudInvalida,
} from './tipos.js';

const FILTRO_CONVOCATORIAS = { titulo: 'titulo' } as const;

/** Campos modificables por PUT convocatorias (oraculo Java ControladorConvocatoriasGuarani.CAMPOS_PUT). */
const CAMPOS_PUT: readonly string[] = [
  'fecha_desde',
  'fecha_hasta',
  'fecha_evaluacion_ha_desde',
  'fecha_evaluacion_ha_hasta',
  'descripcion',
];
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const DETALLE_NO_EXISTE_DEMO = 'El recurso no existe en la demo sintetica.';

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

  /** ControladorInscripcionesGuarani.inscripciones: solo filtra comision y nro_transaccion (igualdad exacta), sin paginar. */
  const listarInscripciones: HandlerCompat = async (ctx) => {
    const comision = ctx.query['comision'];
    const nroTransaccion = ctx.query['nro_transaccion'];
    return OK(
      INSCRIPCIONES_LISTA_JAVA.filter(
        (i) =>
          (comision === undefined || String(i['id_comision']) === comision) &&
          (nroTransaccion === undefined || String(i['nro_transaccion']) === nroTransaccion),
      ),
    );
  };

  /** ControladorInscripcionesGuarani.inscripcionesMesas: filtros llamado_mesa y nro_transaccion (igualdad exacta), sin paginar. */
  const listarInscripcionesMesas: HandlerCompat = async (ctx) => {
    const llamado = ctx.query['llamado_mesa'];
    const nroTransaccion = ctx.query['nro_transaccion'];
    return OK(
      INSCRIPCIONES_MESAS_JAVA.filter(
        (m) =>
          (llamado === undefined || String(m['llamado_mesa']) === llamado) &&
          (nroTransaccion === undefined || String(m['nro_transaccion']) === nroTransaccion),
      ),
    );
  };

  /** ControladorInscripcionesGuarani.preinscriptos: filtro usuario exacto, sin paginar. */
  const listarPreinscriptos: HandlerCompat = async (ctx) => {
    const usuario = ctx.query['usuario'];
    return OK(PREINSCRIPTOS_JAVA.filter((p) => usuario === undefined || p['usuario'] === usuario));
  };

  const actualizarConvocatoria: HandlerCompat = async (ctx) => {
    const id = ctx.params['id_convocatoria'] ?? '';
    if (!/^\d+$/.test(id)) throw solicitudInvalida('id_convocatoria debe ser entero');
    const actual = definicion(id);
    if (actual === undefined) throw new ErrorCompat(404, 'COMPAT_NO_ENCONTRADO', DETALLE_NO_EXISTE_DEMO);
    const cuerpo = ctx.cuerpo;
    if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
      throw solicitudInvalida('el cuerpo de la convocatoria es obligatorio');
    }
    const cambios: Record<string, unknown> = {};
    for (const [campo, valor] of Object.entries(cuerpo as Record<string, unknown>)) {
      if (!CAMPOS_PUT.includes(campo)) continue;
      if (typeof valor !== 'string') throw solicitudInvalida(`${campo} debe ser texto`);
      if (campo.startsWith('fecha_') && !FECHA_ISO.test(valor)) {
        throw solicitudInvalida(`${campo} debe tener formato AAAA-MM-DD`);
      }
      cambios[campo] = valor;
    }
    overlay.set(id, { ...actual, ...cambios });
    return SIN_CONTENIDO;
  };

  const definicionConvocatoria: HandlerCompat = async (ctx) => {
    const actual = definicion(ctx.params['id_convocatoria'] ?? '');
    if (actual === undefined) throw noEncontrado('Convocatoria');
    return OK([actual]);
  };

  /** ControladorConvocatoriasGuarani.aspirantes v1: id entero; convocatorias del oraculo 1 y 2. */
  const aspirantesConvocatoria: HandlerCompat = async (ctx) => {
    const crudo = ctx.params['id_convocatoria'] ?? '';
    const instancia = `/guarani/rest/v1/convocatorias/${crudo}/aspirantes`;
    const id = enteroJava(crudo);
    if (id === null) {
      return problemaJava(400, 'COMPAT_PARAMETROS_INVALIDOS', 'id_convocatoria debe ser entero', instancia);
    }
    const clave = String(id);
    if (ASPIRANTES_JAVA[clave] === undefined) {
      return problemaJava(404, 'COMPAT_NO_ENCONTRADO', 'El recurso no existe en la demo sintetica.', instancia);
    }
    return OK(ASPIRANTES_JAVA[clave]);
  };

  /** ControladorConvocatoriasGuarani.agendaPreinscripto: id entero; dias de DatosSinteticosConvocatorias.AGENDA. */
  const agendaPreinscripto: HandlerCompat = async (ctx) => {
    const instancia = `/guarani/rest/v1/preinscriptos/${ctx.params['id_preinscripcion'] ?? ''}/agenda`;
    const id = enteroJava(ctx.params['id_preinscripcion'] ?? '');
    if (id === null) {
      return problemaJava(400, 'COMPAT_PARAMETROS_INVALIDOS', 'id_preinscripcion debe ser entero', instancia);
    }
    const dias = AGENDA_PREINSCRIPTO_JAVA[id];
    if (dias === undefined) {
      return problemaJava(404, 'COMPAT_NO_ENCONTRADO', 'El recurso no existe en la demo sintetica.', instancia);
    }
    const fecha = ctx.query['fecha'];
    if (fecha !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return problemaJava(400, 'COMPAT_PARAMETROS_INVALIDOS', 'fecha debe tener formato AAAA-MM-DD', instancia);
    }
    const salida = dias.flatMap(([dia, turnos]) => (fecha === undefined || dia === fecha ? turnos : []));
    return OK(salida.map((t) => ({ ...t })));
  };

  /** ControladorConvocatoriasGuarani.inscripcion: id entero (400 si no lo es), 404 ProblemDetail del oraculo si no existe. */
  const inscripcionPorId: HandlerCompat = async (ctx) => {
    const instancia = `/guarani/rest/v1/inscripciones/${ctx.params['id_inscripcion'] ?? ''}`;
    const id = enteroJava(ctx.params['id_inscripcion'] ?? '');
    if (id === null) {
      return problemaJava(400, 'COMPAT_PARAMETROS_INVALIDOS', 'id_inscripcion debe ser entero', instancia);
    }
    const encontrada = INSCRIPCIONES.find((i) => i['inscripcion'] === id);
    if (encontrada === undefined) {
      return problemaJava(404, 'COMPAT_NO_ENCONTRADO', DETALLE_NO_EXISTE_DEMO, instancia);
    }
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
