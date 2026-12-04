import type { OperacionCompat } from '../../operaciones.js';
import { certificadoAlumno } from '../certificados.js';
import { crearHandlersInscripciones, type OverlayConvocatorias } from '../v1/inscripciones.js';
import { morosos, notificacionesPagos } from '../v1/propuestas.js';
import {
  actualizarCurso,
  alumnosDeCurso,
  asignarComision,
  borrarCurso,
  crearCurso,
  docentesDeComision,
  obtenerComision,
  obtenerCurso,
  quitarComision,
} from '../v1/cursos.js';
import {
  agendaPersona,
  comisionesDeDocente,
  listarDocentes,
  listarPersonas,
  mesasDeDocente,
  obtenerDocente,
} from '../v1/personas.js';
import type { HandlerCompat } from '../v1/tipos.js';
import { noEncontrado, parametro, problemaV2 } from './compartido-v2.js';
import { conDetalleJava, desdeV1, escrituraV1, validacionV1 } from './adaptadorV1.js';
import { definicionesAlumnosV2 } from './alumnosV2.js';
import {
  aspirantesConvocatoriaV2,
  definicionConvocatoriaV2,
  modificarConvocatoriaV2,
  reaperturaConvocatoriaV2,
} from './convocatoriasV2.js';
import {
  agendaPreinscriptoV2,
  convocatoriasV2,
  inscripcionesMesasV2,
  inscripcionesV2,
  preinscriptosV2,
} from './inscripcionesV2.js';
import {
  actividadesPlanVersionSintetica,
  cursosSintetico,
  datosAnaliticoSintetico,
  datosPersonalesSintetico,
  ofertaCursosSintetica,
  planesVersionesSintetico,
} from './sinteticoV2G21Handlers.js';
import type { ContextoV2, EstadoHandlerV2, RespuestaV2, SolicitudV2 } from './tipos.js';

/**
 * Operaciones v2 con respuesta real (sintetica). Clave: `${metodo} ${ruta}` tal como en operaciones.ts.
 * Las escrituras (POST/PUT/DELETE) no estan aqui: quedan como GAP en index.ts.
 */
type Ejecutor = (ctx: ContextoV2, req: SolicitudV2, op: OperacionCompat) => Promise<RespuestaV2>;

interface Definicion {
  readonly estado: EstadoHandlerV2;
  readonly nota: string;
  readonly ejecutar: Ejecutor;
}

/** Overlay de convocatorias compartido por las lecturas v2 (sin escrituras v2). Las escrituras v1 usan su propio overlay. */
const OVERLAY_V2: OverlayConvocatorias = new Map();
const insc = crearHandlersInscripciones(OVERLAY_V2);
const h = (nombre: string): HandlerCompat => insc[nombre] as HandlerCompat;

const NOTA_V1 = 'mismo controlador que v1 en Java; datos sinteticos compartidos; forma v2 no validada campo a campo';
const NOTA_INSC = `${NOTA_V1}; overlay de convocatorias separado de v1`;

const status: Definicion = {
  estado: 'real',
  nota: 'spec status: 200 Void si la API esta activa',
  ejecutar: async () => ({ status: 200, body: null }),
};

const info: Definicion = {
  estado: 'parcial',
  nota: 'schema info opcional; version Guarani no verificada, solo api_version y nombre demo',
  ejecutar: async () => ({
    status: 200,
    body: { nombre: 'Campus Abierto Demo (compat Guarani sintetica)', version: 'demo', api_version: '2', api_major: '2', api_minor: '0' },
  }),
};

/** Propuestas del seed Java AlmacenPropuestasGuarani (solo 1001 y 1002), forma comoV2. */
const PROPUESTAS_JAVA_V2: Readonly<Record<string, Readonly<Record<string, string | number>>>> = {
  '1001': { propuesta: 1001, propuesta_nombre_abreviado: 'TecDatos', plan: 3001, plan_cobrable: 'S', nro_transaccion: 9001 },
  '1002': { propuesta: 1002, propuesta_nombre_abreviado: 'Redes', plan: 3002, plan_cobrable: 'N', nro_transaccion: 9002 },
};

/** Listado v2: forma PropuestaV2 del oraculo Java, ordenado por +propuesta_nombre (ControladorPropuestasGuarani.listarPropuestas). */
const NOMBRE_PROPUESTA_V2: Readonly<Record<string, string>> = {
  '1001': 'Tecnicatura sintetica en Datos',
  '1002': 'Curso sintetico de Redes',
};
const propuestasListar: Definicion = {
  estado: 'parcial',
  nota: 'forma PropuestaV2 del seed Java (1001 y 1002) ordenada por nombre; sin filtros del spec',
  ejecutar: async () => ({
    status: 200,
    body: Object.keys(PROPUESTAS_JAVA_V2)
      .sort((a, b) => ((NOMBRE_PROPUESTA_V2[a] ?? '') < (NOMBRE_PROPUESTA_V2[b] ?? '') ? -1 : 1))
      .map((k) => PROPUESTAS_JAVA_V2[k]),
  }),
};

const CODIGO_NO_EXISTE = 'COMPAT_RECURSO_NO_EXISTE';

/** 404 con mensaje especifico del oraculo Java (no el generico de noEncontrado). */
function noExisteJava(req: SolicitudV2, mensaje: string): RespuestaV2 {
  return { status: 404, body: problemaV2(404, CODIGO_NO_EXISTE, mensaje, req) };
}

/** 400 de validacion con el mensaje exacto de Java (ProblemDetail + codigo). */
function invalidaJava(req: SolicitudV2, mensaje: string): RespuestaV2 {
  return { status: 400, body: problemaV2(400, 'COMPAT_SOLICITUD_INVALIDA', mensaje, req) };
}

function cuerpoRegistro(cuerpo: unknown): Readonly<Record<string, unknown>> | undefined {
  return typeof cuerpo === 'object' && cuerpo !== null && !Array.isArray(cuerpo)
    ? (cuerpo as Readonly<Record<string, unknown>>)
    : undefined;
}

const propuestaPorId: Definicion = {
  estado: 'parcial',
  nota: 'seed Java AlmacenPropuestasGuarani (1001, 1002) con comoV2; otros ids 404 con mensaje Java',
  ejecutar: async (_ctx, req) => {
    const id = parametro(req.params, 'id_propuesta');
    const fila = id === undefined ? undefined : PROPUESTAS_JAVA_V2[id];
    if (fila === undefined) return noExisteJava(req, `La propuesta formativa ${id ?? ''} no existe.`);
    return { status: 200, body: fila };
  },
};

/** Alumnos del seed Java (DatosSinteticosPersonas, alumno=true): tipo 1 DNI, 2 pasaporte. */
const ALUMNOS_DOCUMENTO_JAVA: readonly { tipo: number; numero: string; email: string; telefono: string }[] = [
  { tipo: 1, numero: '30111222', email: 'lferrer@example.test', telefono: '+54 11 5550-0001' },
  { tipo: 1, numero: '28333444', email: 'cnavarro@example.test', telefono: '+54 11 5550-0003' },
  { tipo: 2, numero: 'AAB123456', email: 'jperez@example.test', telefono: '+595 21 555-0004' },
];

/** GET /guarani/rest/v2/alumnos (ControladorGuaraniPersonas.alumnos): {email, telefono} o 404/400 como Java. */
const alumnoPorDocumentoV2: Definicion = {
  estado: 'parcial',
  nota: 'seed de alumnos Java (DatosSinteticosPersonas) por tipo y numero de documento; cuerpo {email,telefono} como Java',
  ejecutar: async (_ctx, req) => {
    const tipoTxt = req.query['tipo_documento'];
    const numero = req.query['numero_documento'];
    if (tipoTxt === undefined || numero === undefined) {
      return { status: 400, body: problemaV2(400, 'COMPAT_PARAMETROS_INVALIDOS', 'tipo_documento y numero_documento son obligatorios', req) };
    }
    if (!/^[+-]?\d+$/.test(tipoTxt.trim())) {
      return { status: 400, body: problemaV2(400, 'COMPAT_PARAMETROS_INVALIDOS', 'tipo_documento debe ser entero', req) };
    }
    const tipo = Number(tipoTxt.trim());
    const fila = ALUMNOS_DOCUMENTO_JAVA.find((a) => a.tipo === tipo && a.numero === numero);
    if (fila === undefined) return noEncontrado(req);
    return { status: 200, body: { email: fila.email, telefono: fila.telefono } };
  },
};

/** Comisiones del seed Java (AlmacenCursosGuarani): forma v2 de ControladorCursosGuarani.listarComisiones. */
const COMISIONES_JAVA_V2: readonly { id: number; nombre: string; codigo: string; actividad: string; turno: string }[] = [
  { id: 101, nombre: 'Comision A-1', codigo: 'IP01', actividad: 'Introduccion a la programacion', turno: 'MANANA' },
  { id: 102, nombre: 'Comision A-2', codigo: 'IP01', actividad: 'Introduccion a la programacion', turno: 'TARDE' },
  { id: 103, nombre: 'Comision B-1', codigo: 'AM01', actividad: 'Analisis matematico', turno: 'NOCHE' },
  { id: 104, nombre: 'Comision C-1', codigo: 'HC01', actividad: 'Historia contemporanea', turno: 'MANANA' },
];

const LIMITE_DEFECTO_JAVA = 20;
const LIMITE_MAXIMO_JAVA = 100;

/** Integer.parseInt de Java: entero con signo opcional; undefined si no parsea. */
function enteroParseInt(valor: string): number | undefined {
  return /^[+-]?\d+$/.test(valor) ? Number(valor) : undefined;
}

function horarioDeTurnoJava(turno: string): { dia: string; desde: string; hasta: string } {
  if (turno === 'TARDE') return { dia: 'MARTES', desde: '14:00', hasta: '16:00' };
  if (turno === 'NOCHE') return { dia: 'JUEVES', desde: '19:00', hasta: '21:00' };
  return { dia: 'LUNES', desde: '08:00', hasta: '10:00' };
}

function cmpTexto(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

type ComisionJava = (typeof COMISIONES_JAVA_V2)[number];
type CriterioComision = (a: ComisionJava, b: ComisionJava) => number;
const CRITERIOS_COMISION_JAVA: Readonly<Record<string, CriterioComision>> = {
  actividad: (a, b) => cmpTexto(a.actividad, b.actividad),
  comision: (a, b) => a.id - b.id,
};

/** GET /guarani/rest/v2/comisiones (ControladorCursosGuarani.listarComisiones): filtros, orden, paginacion y forma Java. */
const listarComisionesV2: Definicion = {
  estado: 'parcial',
  nota: 'seed de comisiones Java (AlmacenCursosGuarani) con forma v2 del controlador Java; filtros, orden y paginacion portados',
  ejecutar: async (_ctx, req) => {
    const q = req.query;
    const terminos = (q['order'] ?? '+actividad').split(',').map((t) => t.trim()).filter((t) => t.length > 0);
    const criterios: CriterioComision[] = [];
    for (const termino of terminos) {
      const desc = termino.startsWith('-');
      const campo = termino.slice(1);
      const criterio = CRITERIOS_COMISION_JAVA[campo];
      if (criterio === undefined) return invalidaJava(req, `Campo de orden no soportado: ${campo}`);
      criterios.push(desc ? (a, b) => criterio(b, a) : criterio);
    }
    const filtradas = COMISIONES_JAVA_V2
      .filter((c) => q['nombre'] === undefined || c.nombre.toLowerCase().includes(q['nombre'].toLowerCase()))
      .filter((c) => q['actividad'] === undefined || c.actividad.toLowerCase().includes(q['actividad'].toLowerCase()))
      .filter((c) => q['actividad_codigo'] === undefined || c.codigo === q['actividad_codigo'])
      .sort((a, b) => {
        for (const cr of criterios) {
          const r = cr(a, b);
          if (r !== 0) return r;
        }
        return 0;
      });
    const limitTxt = q['limit'];
    const pageTxt = q['page'];
    const tamanio = limitTxt === undefined ? LIMITE_DEFECTO_JAVA : enteroParseInt(limitTxt);
    if (tamanio === undefined) return invalidaJava(req, 'El parametro limit debe ser entero.');
    const pagina = pageTxt === undefined ? 0 : enteroParseInt(pageTxt);
    if (pagina === undefined) return invalidaJava(req, 'El parametro page debe ser entero.');
    if (tamanio < 1 || tamanio > LIMITE_MAXIMO_JAVA) return invalidaJava(req, `limit debe estar entre 1 y ${LIMITE_MAXIMO_JAVA}.`);
    if (pagina < 0) return invalidaJava(req, 'page no puede ser negativo.');
    const conHorarios = q['con_horarios'] === '1';
    const conDocentes = q['con_docentes'] === '1';
    const salida = filtradas.slice(pagina * tamanio, pagina * tamanio + tamanio).map((c) => ({
      comision: c.id,
      nombre: c.nombre,
      catedra: `Catedra sintetica ${c.codigo}`,
      modalidades: ['PRESENCIAL'],
      instancias: ['2027-1C'],
      turno: { id: 1, nombre: c.turno },
      ubicacion: { id: 1, nombre: 'Sede sintetica' },
      actividad: { codigo: c.codigo, nombre: c.actividad },
      periodo_lectivo: { id: 1, nombre: '2027 C1' },
      horarios: conHorarios ? [horarioDeTurnoJava(c.turno)] : [],
      docentes: conDocentes
        ? [{
            responsabilidad: 'TITULAR',
            docente: 5000 + c.id,
            legajo: `D-${c.id}`,
            documento: `2${String(c.id).padStart(7, '0')}`,
            apellido: 'Docente',
            nombres: `Sintetico ${c.id}`,
          }]
        : [],
    }));
    return { status: 200, body: salida };
  },
};

const NOTA_SEMILLA_G21 ='semilla Java copiada del oraculo (ids y forma exactos para las personas 1-4 y planes 2001-2002); fuera de la semilla 404 como Java; filtros de query no portados';

/** Lectura v2 con datos sinteticos de la semilla Java (sinteticoV2G21Handlers.ts). */
const sintetica = (nota: string, ejecutar: Ejecutor): Definicion => ({ estado: 'parcial', nota, ejecutar });

/** Lectura v1 reusada: nota fija del mismo controlador Java. */
const reusada = (handler: HandlerCompat, nota = NOTA_V1): Definicion => ({
  estado: 'parcial',
  nota,
  ejecutar: desdeV1(handler),
});

/** Detalle 404 de cursos v2 (ControladorCursosGuarani.noExiste con el id del path). */
const cursoNoExiste = (req: SolicitudV2): string => `El curso ${req.params['id_curso']} no existe.`;

/** Validaciones previas con el orden y los mensajes de ControladorPropuestasGuarani (Java). */
const notificacionesPagosV2 = validacionV1(notificacionesPagos, 'notificaciones de pago sin persistencia idempotente');
const morososV2 = validacionV1(morosos, 'morosos sin fuente del proceso');

const pagoV2: Ejecutor = async (ctx, req, op) => {
  const c = cuerpoRegistro(req.body);
  if (c === undefined || c['transaccion'] === undefined || c['transaccion'] === null) {
    return invalidaJava(req, 'Falta el campo transaccion.');
  }
  if (c['estado'] !== 'P' && c['estado'] !== 'V') return invalidaJava(req, 'El estado debe ser P o V.');
  if (c['concepto'] !== 'C' && c['concepto'] !== 'P') return invalidaJava(req, 'El concepto debe ser C o P.');
  return notificacionesPagosV2(ctx, req, op);
};

/** Fecha AAAA-MM-DD estricta (como LocalDate.parse de Java): rechaza 2026-02-30. */
function fechaIsoValida(fecha: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (m === null) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

const moroso: Ejecutor = async (ctx, req, op) => {
  const c = cuerpoRegistro(req.body);
  const fecha = c?.['fecha'];
  if (fecha === undefined || fecha === null || (typeof fecha === 'string' && fecha.trim() === '')) {
    return invalidaJava(req, 'Falta el campo fecha.');
  }
  if (typeof fecha !== 'string' || !fechaIsoValida(fecha)) {
    return invalidaJava(req, 'La fecha debe tener formato AAAA-MM-DD.');
  }
  const txs = c?.['transacciones'];
  if (!Array.isArray(txs) || txs.length === 0 || txs.some((t) => typeof t !== 'number' || !Number.isInteger(t) || t <= 0)) {
    return invalidaJava(req, 'transacciones debe ser una lista de enteros positivos.');
  }
  return morososV2(ctx, req, op);
};

/** Validacion previa de plataforma e id_curso_externo (ControladorCursosGuarani.validarEscritura). */
function escrituraCursoV2(ejecutar: Ejecutor): Ejecutor {
  return async (ctx, req, op) => {
    const c = cuerpoRegistro(req.body);
    const plataforma = c?.['plataforma'];
    const externo = c?.['id_curso_externo'];
    if (c === undefined || plataforma === undefined || plataforma === null || externo === undefined || externo === null) {
      return invalidaJava(req, 'Faltan plataforma o id_curso_externo.');
    }
    if (typeof plataforma === 'number' && typeof externo === 'number' && (plataforma <= 0 || externo <= 0)) {
      return invalidaJava(req, 'plataforma e id_curso_externo deben ser enteros positivos.');
    }
    return ejecutar(ctx, req, op);
  };
}

/** Escritura de comision: el 404 combinado de Java (curso o comision inexistente). */
function asignacionComisionV2(ejecutar: Ejecutor): Ejecutor {
  return async (ctx, req, op) => {
    const r = await ejecutar(ctx, req, op);
    if (r.status !== 404) return r;
    const curso = parametro(req.params, 'id_curso') ?? '';
    const comision = parametro(req.params, 'id_comision') ?? '';
    return noExisteJava(req, `El curso ${curso} o la comision ${comision} no existe.`);
  };
}

const DEFINICIONES: Readonly<Record<string, Definicion>> = {
  'GET /guarani/rest/v2/status': status,
  'GET /guarani/rest/v2/info': info,
  'GET /guarani/rest/v2/propuestas-formativas': propuestasListar,
  'GET /guarani/rest/v2/propuestas-formativas/{id_propuesta}': propuestaPorId,
  'GET /guarani/rest/v2/alumnos': { estado: 'parcial', nota: 'seed de alumnos Java por documento; cuerpo {email,telefono} como Java', ejecutar: alumnoPorDocumentoV2.ejecutar },
  'GET /guarani/rest/v2/alumnos-cambios-calidades': { estado: 'parcial', nota: 'datos sinteticos del oraculo Java (DatosSinteticosAlumnos); forma verificada contra spec', ejecutar: definicionesAlumnosV2.cambiosCalidades },
  'GET /guarani/rest/v2/alumnos-no-regulares': { estado: 'parcial', nota: 'datos sinteticos del oraculo Java (DatosSinteticosAlumnos); forma verificada contra spec', ejecutar: definicionesAlumnosV2.noRegulares },
  'GET /guarani/rest/v2/alumnos-pasivos': { estado: 'parcial', nota: 'datos sinteticos del oraculo Java (DatosSinteticosAlumnos); fecha_desde/fecha_hasta obligatorios (400)', ejecutar: definicionesAlumnosV2.pasivos },
  'GET /guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}': { estado: 'parcial', nota: 'regla sintetica (certificado par = cumple), no la de Guarani; forma AlumnoCertificado verificada', ejecutar: desdeV1(certificadoAlumno) },
  'GET /guarani/rest/v2/licencias-estudiantiles': { estado: 'parcial', nota: 'licencias sinteticas del oraculo Java (2 filas, filtro persona)', ejecutar: definicionesAlumnosV2.licencias },
  'GET /guarani/rest/v2/comisiones': listarComisionesV2,
  'GET /guarani/rest/v2/comisiones/{id_comision}': { estado: 'parcial', nota: NOTA_V1, ejecutar: conDetalleJava(desdeV1(obtenerComision), (req) => `La comision ${req.params['id_comision']} no existe.`) },
  'GET /guarani/rest/v2/comisiones/{id_comision}/docentes': { estado: 'parcial', nota: NOTA_V1, ejecutar: conDetalleJava(desdeV1(docentesDeComision), (req) => `La comision ${req.params['id_comision']} no existe.`) },
  'GET /guarani/rest/v2/convocatorias': { estado: 'real', nota: 'semilla exacta de ControladorInscripcionesGuarani (Java v2)', ejecutar: convocatoriasV2 },
  'GET /guarani/rest/v2/convocatorias/{id_convocatoria}/aspirantes': { estado: 'real', nota: 'aspirantes sinteticos Java v2 (con reaperturas)', ejecutar: aspirantesConvocatoriaV2 },
  'GET /guarani/rest/v2/convocatorias/{id_convocatoria}/definicion': { estado: 'real', nota: 'definicion sintetica Java v2 (21 claves del spec v2)', ejecutar: definicionConvocatoriaV2 },
  'GET /guarani/rest/v2/cursos': sintetica(NOTA_SEMILLA_G21, async () => cursosSintetico()),
  'GET /guarani/rest/v2/cursos/{id_curso}': { estado: 'parcial', nota: NOTA_V1, ejecutar: conDetalleJava(desdeV1(obtenerCurso), cursoNoExiste) },
  'GET /guarani/rest/v2/cursos/{id_curso}/alumnos': { estado: 'parcial', nota: NOTA_V1, ejecutar: conDetalleJava(desdeV1(alumnosDeCurso), cursoNoExiste) },
  'GET /guarani/rest/v2/docentes': reusada(listarDocentes),
  'GET /guarani/rest/v2/docentes/{id_docente}': reusada(obtenerDocente),
  'GET /guarani/rest/v2/docentes/{id_docente}/comisiones': reusada(comisionesDeDocente),
  'GET /guarani/rest/v2/docentes/{id_docente}/mesas': reusada(mesasDeDocente),
  'GET /guarani/rest/v2/inscripciones': { estado: 'real', nota: 'semilla exacta de ControladorInscripcionesGuarani (Java v2)', ejecutar: inscripcionesV2 },
  'GET /guarani/rest/v2/inscripciones-mesas': { estado: 'real', nota: 'semilla exacta de ControladorInscripcionesGuarani (Java v2)', ejecutar: inscripcionesMesasV2 },
  'GET /guarani/rest/v2/inscripciones/{id_inscripcion}': reusada(h('inscripcionPorId'), NOTA_INSC),
  'GET /guarani/rest/v2/oferta-cursos': sintetica(NOTA_SEMILLA_G21, async () => ofertaCursosSintetica()),
  'GET /guarani/rest/v2/personas': reusada(listarPersonas),
  'GET /guarani/rest/v2/personas/{persona}/agenda': reusada(agendaPersona),
  'GET /guarani/rest/v2/personas/{persona}/datosanalitico': sintetica(NOTA_SEMILLA_G21, async (ctx, req) => datosAnaliticoSintetico(ctx, req)),
  'GET /guarani/rest/v2/personas/{persona}/datospersonales': sintetica(NOTA_SEMILLA_G21, async (ctx, req) => datosPersonalesSintetico(ctx, req)),
  'GET /guarani/rest/v2/planes-versiones': sintetica(NOTA_SEMILLA_G21, async () => planesVersionesSintetico()),
  'GET /guarani/rest/v2/planes-versiones/{id_plan_version}/actividades': sintetica(NOTA_SEMILLA_G21, async (ctx, req) => actividadesPlanVersionSintetica(ctx, req)),
  'GET /guarani/rest/v2/preinscriptos': { estado: 'real', nota: 'semilla exacta de ControladorInscripcionesGuarani (Java v2)', ejecutar: preinscriptosV2 },
  'GET /guarani/rest/v2/preinscriptos/{id_preinscripcion}/agenda': { estado: 'real', nota: 'agenda sintetica de ControladorConvocatoriasGuarani (ids 1 y 2)', ejecutar: agendaPreinscriptoV2 },
  // Escrituras: cursos y comisiones persisten en compat_cursos (mismo store que v1).
  'POST /guarani/rest/v2/cursos': { estado: 'parcial', nota: `${NOTA_V1}; alta persistida en compat_cursos; validacion previa con mensajes Java`, ejecutar: escrituraCursoV2(escrituraV1(crearCurso)) },
  'PUT /guarani/rest/v2/cursos/{id_curso}': { estado: 'parcial', nota: `${NOTA_V1}; actualizacion persistida en compat_cursos; validacion previa con mensajes Java`, ejecutar: escrituraCursoV2(escrituraV1(actualizarCurso)) },
  'DELETE /guarani/rest/v2/cursos/{id_curso}': { estado: 'parcial', nota: `${NOTA_V1}; baja persistida en compat_cursos`, ejecutar: conDetalleJava(escrituraV1(borrarCurso), cursoNoExiste) },
  'PUT /guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}': { estado: 'parcial', nota: `${NOTA_V1}; asignacion persistida en compat_cursos; 404 con mensaje Java`, ejecutar: asignacionComisionV2(escrituraV1(asignarComision)) },
  'DELETE /guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}': { estado: 'parcial', nota: `${NOTA_V1}; quita persistida en compat_cursos`, ejecutar: conDetalleJava(escrituraV1(quitarComision), (req) => `La comision ${req.params['id_comision']} no esta vinculada al curso ${req.params['id_curso']}.`) },
  // Escritura en overlay de convocatorias (proceso), igual que el v1 de Node.
  'PUT /guarani/rest/v2/convocatorias/{id_convocatoria}': { estado: 'parcial', nota: 'definicion mutable en almacen de proceso (semilla Java v2)', ejecutar: modificarConvocatoriaV2 },
  'POST /guarani/rest/v2/reaperturas-convocatorias': { estado: 'parcial', nota: 'reapertura en almacen de proceso; 422 si ya existe (semilla Java v2)', ejecutar: reaperturaConvocatoriaV2 },
  // Solo validacion: el v1 no persiste; un exito queda 501 (no 2xx sin efecto).
  'POST /guarani/rest/v2/notificaciones-pagos': { estado: 'gap', nota: 'validacion de notificaciones con mensajes Java; sin persistencia idempotente', ejecutar: pagoV2 },
  'POST /guarani/rest/v2/morosos': { estado: 'gap', nota: 'validacion de morosos con mensajes Java; sin fuente del proceso', ejecutar: moroso },
};

export function definicionReal(op: OperacionCompat): Definicion | undefined {
  return DEFINICIONES[`${op.metodo} ${op.ruta}`];
}

export function handlerReal(op: OperacionCompat, def: Definicion) {
  return {
    op,
    estado: def.estado,
    nota: def.nota,
    ejecutar: (ctx: ContextoV2, req: SolicitudV2) => def.ejecutar(ctx, req, op),
  };
}
