/**
 * Operaciones v2 de alumnos y licencias sin handler v1 (port de ControladorGuaraniAlumnos y
 * DatosSinteticosAlumnos; licencias de ControladorInscripcionesGuarani). Datos SINTETICOS y deterministas.
 * Forma: docs/inventory/specs/guarani_v2.json. No son alumnos ni movimientos reales.
 */
import { toProblemDetail } from '../../../../platform/http/errors.js';
import type { OperacionCompat } from '../../operaciones.js';
import type { RespuestaV2, SolicitudV2 } from './tipos.js';
import type { ContextoV2 } from './tipos.js';

interface Historial { readonly [clave: string]: string | number | readonly unknown[] }
interface AlumnoConHistorial { readonly persona: number; readonly propuesta: number; readonly propuesta_nombre_abreviado: string; readonly plan: number; readonly plan_cobrable: string; readonly nro_transaccion: number; readonly historial: readonly Historial[] }

const CAMBIOS_CALIDADES: readonly AlumnoConHistorial[] = [
  { persona: 1, propuesta: 101, propuesta_nombre_abreviado: 'TSP-SINT', plan: 1001, plan_cobrable: 'S', nro_transaccion: 5001, historial: [
    { fecha: '2027-02-03 10:00:00', calidad: 'Activo', motivo_calidad: 1, motivo_calidad_nombre: 'Alta Alumno', motivo_calidad_descripcion: 'Alta del alumno en la propuesta' },
    { fecha: '2027-05-20 09:30:00', calidad: 'Pasivo', motivo_calidad: 3, motivo_calidad_nombre: 'Pasivo', motivo_calidad_descripcion: 'Pasa a pasivo por inactividad' },
  ] },
  { persona: 2, propuesta: 102, propuesta_nombre_abreviado: 'LIC-SINT', plan: 1002, plan_cobrable: 'N', nro_transaccion: 5002, historial: [
    { fecha: '2027-04-11 08:45:00', calidad: 'Activo', motivo_calidad: 1, motivo_calidad_nombre: 'Alta Alumno', motivo_calidad_descripcion: 'Alta del alumno en la propuesta' },
    { fecha: '2027-08-02 14:10:00', calidad: 'Egresado', motivo_calidad: 2, motivo_calidad_nombre: 'Egreso', motivo_calidad_descripcion: 'Egreso por finalizacion de la propuesta' },
  ] },
  { persona: 3, propuesta: 101, propuesta_nombre_abreviado: 'TSP-SINT', plan: 1001, plan_cobrable: 'S', nro_transaccion: 5003, historial: [
    { fecha: '2026-11-30 11:00:00', calidad: 'Activo', motivo_calidad: 1, motivo_calidad_nombre: 'Alta Alumno', motivo_calidad_descripcion: 'Alta del alumno en la propuesta' },
  ] },
];

const NO_REGULARES: readonly AlumnoConHistorial[] = [
  { persona: 4, propuesta: 102, propuesta_nombre_abreviado: 'LIC-SINT', plan: 1002, plan_cobrable: 'S', nro_transaccion: 5004, historial: [
    { fecha_perdida_regularidad: '2027-03-15', fecha_readmision: '2027-06-01', causas: [{ causa: 1, causa_nombre: 'Falta de cursadas aprobadas' }] },
  ] },
  { persona: 1, propuesta: 101, propuesta_nombre_abreviado: 'TSP-SINT', plan: 1001, plan_cobrable: 'S', nro_transaccion: 5005, historial: [
    { fecha_perdida_regularidad: '2027-07-10', fecha_readmision: '2027-09-01', causas: [
      { causa: 2, causa_nombre: 'Vencimiento de regularidad' },
      { causa: 3, causa_nombre: 'Sin inscripcion a examen' },
    ] },
  ] },
];

const PASIVOS: readonly AlumnoConHistorial[] = [
  { persona: 1, propuesta: 101, propuesta_nombre_abreviado: 'TSP-SINT', plan: 1001, plan_cobrable: 'S', nro_transaccion: 5006, historial: [
    { fecha_pasivo: '2027-05-20', fecha_activo: '2027-09-14', motivo_calidad: 3, motivo_calidad_nombre: 'Pasivo', motivo_calidad_descripcion: 'Pasa a pasivo por inactividad' },
  ] },
  { persona: 3, propuesta: 103, propuesta_nombre_abreviado: 'PROF-SINT', plan: 1003, plan_cobrable: 'N', nro_transaccion: 5007, historial: [
    { fecha_pasivo: '2027-01-18', fecha_activo: '2027-02-02', motivo_calidad: 4, motivo_calidad_nombre: 'Abandono', motivo_calidad_descripcion: 'Abandono de la propuesta' },
  ] },
];

interface Filtros {
  readonly desde: string;
  readonly hasta: string;
  readonly persona: number | undefined;
  readonly propuesta: number | undefined;
  readonly plan: number | undefined;
  readonly cobrable: string | undefined;
  readonly nroTransaccion: number | undefined;
  readonly motivo: number | undefined;
}

class ParametroInvalido extends Error {}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function fecha(q: Readonly<Record<string, string | undefined>>, nombre: string): string {
  const v = q[nombre];
  if (v === undefined || !FECHA.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) {
    throw new ParametroInvalido(`${nombre} es obligatorio y debe tener formato AAAA-MM-DD`);
  }
  return v;
}

function entero(q: Readonly<Record<string, string | undefined>>, nombre: string): number | undefined {
  const v = q[nombre];
  if (v === undefined) return undefined;
  const t = v.trim();
  if (!/^[+-]?\d+$/.test(t)) throw new ParametroInvalido(`${nombre} debe ser entero`);
  return Number(t);
}

function filtros(q: Readonly<Record<string, string | undefined>>, conMotivo: boolean): Filtros {
  const desde = fecha(q, 'fecha_desde');
  const hasta = fecha(q, 'fecha_hasta');
  if (desde > hasta) throw new ParametroInvalido('fecha_desde no puede ser posterior a fecha_hasta');
  let cobrable: string | undefined = q['plan_cobrable'];
  if (cobrable !== undefined) {
    cobrable = cobrable.trim().toUpperCase();
    if (cobrable !== 'S' && cobrable !== 'N') throw new ParametroInvalido('plan_cobrable debe ser S o N');
  }
  return {
    desde,
    hasta,
    persona: entero(q, 'persona'),
    propuesta: entero(q, 'propuesta'),
    plan: entero(q, 'plan'),
    cobrable,
    nroTransaccion: entero(q, 'nro_transaccion'),
    motivo: conMotivo ? entero(q, 'motivo_calidad') : undefined,
  };
}

function enRango(f: Filtros, valor: string): boolean {
  const dia = valor.slice(0, 10);
  return dia >= f.desde && dia <= f.hasta;
}

function coincideAlumno(f: Filtros, a: AlumnoConHistorial): boolean {
  return (f.persona === undefined || f.persona === a.persona)
    && (f.propuesta === undefined || f.propuesta === a.propuesta)
    && (f.plan === undefined || f.plan === a.plan)
    && (f.cobrable === undefined || f.cobrable === a.plan_cobrable)
    && (f.nroTransaccion === undefined || f.nroTransaccion === a.nro_transaccion);
}

type Criterio = (f: Filtros, h: Historial) => boolean;

function filtrarLista(lista: readonly AlumnoConHistorial[], f: Filtros, criterio: Criterio): AlumnoConHistorial[] {
  const salida: AlumnoConHistorial[] = [];
  for (const a of lista) {
    if (!coincideAlumno(f, a)) continue;
    const historial = a.historial.filter((h) => criterio(f, h));
    if (historial.length > 0) salida.push({ ...a, historial });
  }
  return salida;
}

const motivoOk = (f: Filtros, h: Historial): boolean => f.motivo === undefined || f.motivo === h['motivo_calidad'];

const cambiosCriterio: Criterio = (f, h) => enRango(f, String(h['fecha'])) && motivoOk(f, h);
const noRegularesCriterio: Criterio = (f, h) =>
  enRango(f, String(h['fecha_perdida_regularidad'])) || enRango(f, String(h['fecha_readmision']));
const pasivosCriterio: Criterio = (f, h) =>
  (enRango(f, String(h['fecha_pasivo'])) || enRango(f, String(h['fecha_activo']))) && motivoOk(f, h);

/** Error de parametros: 400 con codigo COMPAT_PARAMETROS_INVALIDOS, como el oraculo Java. */
function invalido(op: OperacionCompat, e: unknown): RespuestaV2 {
  if (!(e instanceof ParametroInvalido)) throw e;
  const cuerpo = toProblemDetail(400, 'COMPAT_PARAMETROS_INVALIDOS', `${op.ruta}: ${e.message}`);
  return { status: 400, body: cuerpo };
}

function lista(
  lista: readonly AlumnoConHistorial[],
  criterio: Criterio,
  conMotivo: boolean,
): (ctx: ContextoV2, req: SolicitudV2, op: OperacionCompat) => Promise<RespuestaV2> {
  return async (_ctx, req, op) => {
    try {
      return { status: 200, body: filtrarLista(lista, filtros(req.query, conMotivo), criterio) };
    } catch (e) {
      return invalido(op, e);
    }
  };
}

/** Licencias estudiantiles (LICENCIAS de ControladorInscripcionesGuarani): 2 sinteticas, filtro persona. */
const LICENCIAS = [1, 2].map((i) => ({
  licencia: 700 + i,
  persona: 3000 + i,
  licencia_financiera: 'N',
  permite_rendir_examen: 'S',
  alcance: 1,
  alcance_descr: 'Alcance sintetico',
  fecha_desde: `2027-04-0${i}`,
  fecha_hasta: `2027-04-3${i}`,
  estado: 'VIGENTE',
  motivo: 2,
  motivo_descr: 'Motivo sintetico',
  observaciones: `Observacion sintetica ${i}`,
  propuestas: [10 + i],
}));

export const definicionesAlumnosV2 = {
  cambiosCalidades: lista(CAMBIOS_CALIDADES, cambiosCriterio, true),
  noRegulares: lista(NO_REGULARES, noRegularesCriterio, false),
  pasivos: lista(PASIVOS, pasivosCriterio, true),
  licencias: (async (_ctx, req) => {
    const persona = req.query['persona'];
    const filas = LICENCIAS.filter((l) => persona === undefined || String(l.persona) === persona);
    return { status: 200, body: filas };
  }) as (ctx: ContextoV2, req: SolicitudV2, op: OperacionCompat) => Promise<RespuestaV2>,
};
