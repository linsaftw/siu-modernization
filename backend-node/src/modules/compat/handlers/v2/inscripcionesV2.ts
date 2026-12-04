import type { ContextoV2, RespuestaV2, SolicitudV2 } from './tipos.js';
import { noEncontrado, problemaV2 } from './compartido-v2.js';

/**
 * Lecturas v2 del grupo convocatorias-preinscriptos-inscripciones. Port de ControladorInscripcionesGuarani
 * (GET listas, filtros por query) y de la agenda de ControladorConvocatoriasGuarani. Semilla exacta del
 * oraculo Java (2027), sin persistencia: las listas son estaticas como en Java.
 */

type Json = Record<string, unknown>;

const sec = (n: number, ancho: number): string => String(n).padStart(ancho, '0');

const CONVOCATORIAS: readonly Json[] = [1, 2, 3, 4].map((i) => ({ convocatoria: 100 + i, titulo: `Convocatoria sintetica ${i}` }));

const INSCRIPCIONES: readonly Json[] = [1, 2, 3, 4, 5, 6].map((i) => ({
  inscripcion: 5000 + i,
  nro_transaccion: 7000 + i,
  apellido: `Apellido${i}`,
  nombres: `Nombre${i}`,
  genero: i % 2 === 0 ? 'F' : 'M',
  nro_documento: sec(30000000 + i, 8),
  tipo_documento: 1,
  pais_documento: 80,
  email: `demo${i}@ejemplo.invalido`,
  telefono: `0000-${i}`,
  fecha_inscripcion: `2027-03-${sec(i, 2)}`,
  estado: i % 3 === 0 ? 'PENDIENTE' : 'CONFIRMADA',
  propuesta: 10 + (i % 2),
  id_actividad: 200 + i,
  id_comision: 300 + (i % 3),
  sq_token: `token-sintetico-${i}`,
}));

const INSCRIPCIONES_MESAS: readonly Json[] = [1, 2, 3].map((i) => ({
  inscripcion: 6000 + i,
  nro_transaccion: 8000 + i,
  apellido: `ApellidoMesa${i}`,
  nombres: `NombreMesa${i}`,
  genero: 'M',
  nro_documento: sec(40000000 + i, 8),
  tipo_documento: 1,
  pais_documento: 80,
  email: `mesa${i}@ejemplo.invalido`,
  telefono: `0000-m${i}`,
  fecha_inscripcion: `2027-06-${sec(i, 2)}`,
  estado: 'CONFIRMADA',
  llamado_mesa: 900 + i,
}));

const PREINSCRIPTOS: readonly Json[] = [1, 2, 3].map((i) => ({
  usuario: `usuario-sintetico-${i}`,
  id_preinscripcion: `pre-sintetica-${i}`,
}));

const LICENCIAS: readonly Json[] = [1, 2].map((i) => ({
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

/** Agenda por preinscripto (clave int). Orden: dias ascendentes (TreeMap de Java), turnos en orden. */
const AGENDA: Readonly<Record<number, readonly Json[]>> = {
  1: [
    { turno: 1, nombre: 'Entrevista de orientacion' },
    { turno: 2, nombre: 'Revision de documentos' },
    { turno: 1, nombre: 'Prueba de admision' },
  ],
  2: [{ turno: 3, nombre: 'Entrevista de orientacion' }],
};

const ENTERO = /^-?\d+$/;

function ok(body: unknown): RespuestaV2 {
  return { status: 200, body };
}

function filtrar(filas: readonly Json[], criterios: ReadonlyArray<readonly [string, string | undefined, (v: unknown, q: string) => boolean]>): Json[] {
  return filas.filter((f) => criterios.every(([campo, valor, coincide]) => valor === undefined || coincide(f[campo], valor)));
}

const igualTexto = (v: unknown, q: string): boolean => String(v) === q;

export async function convocatoriasV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  const titulo = req.query['titulo'];
  return ok(
    CONVOCATORIAS.filter((c) => titulo === undefined || String(c['titulo']).toLowerCase().includes(titulo.toLowerCase())),
  );
}

export async function inscripcionesV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  return ok(
    filtrar(INSCRIPCIONES, [
      ['id_comision', req.query['comision'], igualTexto],
      ['nro_transaccion', req.query['nro_transaccion'], igualTexto],
    ]),
  );
}

export async function inscripcionesMesasV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  return ok(
    filtrar(INSCRIPCIONES_MESAS, [
      ['llamado_mesa', req.query['llamado_mesa'], igualTexto],
      ['nro_transaccion', req.query['nro_transaccion'], igualTexto],
    ]),
  );
}

export async function preinscriptosV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  return ok(filtrar(PREINSCRIPTOS, [['usuario', req.query['usuario'], igualTexto]]));
}

export async function licenciasEstudiantilesV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  return ok(filtrar(LICENCIAS, [['persona', req.query['persona'], igualTexto]]));
}

export async function agendaPreinscriptoV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  const crudo = req.params['id_preinscripcion'] ?? '';
  if (!ENTERO.test(crudo)) {
    return {
      status: 400,
      body: problemaV2(400, 'COMPAT_PARAMETROS_INVALIDOS', 'id_preinscripcion debe ser entero', req),
    };
  }
  const agenda = AGENDA[Number(crudo)];
  if (agenda === undefined) return noEncontrado(req);
  return ok(agenda);
}
