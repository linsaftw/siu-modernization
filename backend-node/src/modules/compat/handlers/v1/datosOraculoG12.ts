/**
 * Datos y reglas portados del oraculo Java para el lote g1-2 de compat Guarani v1: personas
 * (agenda, datosanalitico, datospersonales), inscripciones, preinscriptos (y su agenda),
 * planes-versiones (y actividades) y oferta-cursos.
 *
 * Fuentes (backend/src/main/java/ar/linsaftw/demo/adaptadores/): personas/DatosSinteticosPersonas.java,
 * personas/ControladorGuaraniPersonas.java, inscripciones/ControladorInscripcionesGuarani.java,
 * inscripciones/ModelosInscripcionesGuarani.java, convocatorias/DatosSinteticosConvocatorias.java,
 * propuestas/AlmacenPropuestasGuarani.java, propuestas/ControladorPropuestasGuarani.java,
 * cursos/AlmacenCursosGuarani.java, cursos/ControladorCursosGuarani.java.
 * Sintetico y deterministico. Es independiente de datos.ts (que sigue sirviendo al resto de las operaciones).
 */
import type { Fila } from './datos.js';
import type { RespuestaCompat } from './tipos.js';

const CABECERA_PROBLEMA = { 'content-type': 'application/problem+json' } as const;

/** Respuesta de error con la forma ProblemDetail del oraculo Java (detail, instance, status, title, codigo). */
export function problemaJava(
  status: 400 | 404,
  codigo: string,
  detalle: string,
  instancia: string,
): RespuestaCompat {
  return {
    status,
    cabeceras: CABECERA_PROBLEMA,
    cuerpo: {
      detail: detalle,
      instance: instancia,
      status,
      title: status === 404 ? 'Not Found' : 'Bad Request',
      codigo,
    },
  };
}

/** Mismo criterio que DatosSinteticosPersonas.registro: todas las claves, las ausentes quedan en null. */
export function registro(claves: readonly string[], valores: Fila): Record<string, unknown> {
  const salida: Record<string, unknown> = {};
  for (const clave of claves) salida[clave] = valores[clave] ?? null;
  return salida;
}

/** Entero como Integer.valueOf con trim: cualquier otra cosa es null (no existe). */
export function enteroJava(valor: string): number | null {
  const limpio = valor.trim();
  return /^[+-]?\d+$/.test(limpio) ? Number.parseInt(limpio, 10) : null;
}

// ---------------------------------------------------------------------------------------- personas

export interface PersonaJava {
  readonly id: number;
  readonly numeroDocumento: string;
  readonly apellido: string;
  readonly nombres: string;
  readonly genero: string;
  readonly fechaNacimiento: string;
  readonly pais: string;
  readonly legajo: string;
  readonly telefono: string;
  readonly email: string;
  readonly alumno: boolean;
}

export const PERSONAS_JAVA: readonly PersonaJava[] = [
  { id: 1, numeroDocumento: '30111222', apellido: 'Ferrer', nombres: 'Lucia', genero: 'F', fechaNacimiento: '1995-04-12', pais: 'AR', legajo: 'LEG-0001', telefono: '+54 11 5550-0001', email: 'lferrer@example.test', alumno: true },
  { id: 2, numeroDocumento: '31222333', apellido: 'Rios', nombres: 'Martin', genero: 'M', fechaNacimiento: '1993-09-30', pais: 'AR', legajo: 'LEG-0002', telefono: '+54 11 5550-0002', email: 'mrios@example.test', alumno: false },
  { id: 3, numeroDocumento: '28333444', apellido: 'Navarro', nombres: 'Carla', genero: 'F', fechaNacimiento: '1988-01-21', pais: 'AR', legajo: 'LEG-0003', telefono: '+54 11 5550-0003', email: 'cnavarro@example.test', alumno: true },
  { id: 4, numeroDocumento: 'AAB123456', apellido: 'Perez', nombres: 'Javier', genero: 'M', fechaNacimiento: '2001-07-05', pais: 'PY', legajo: 'LEG-0004', telefono: '+595 21 555-0004', email: 'jperez@example.test', alumno: true },
];

/** Agenda por persona: tipo_actividad, actividad, horario (AAAA-MM-DD al inicio), ubicacion, modalidad. */
export const AGENDA_PERSONA_JAVA: Readonly<Record<number, readonly Fila[]>> = {
  1: [
    { tipo_actividad: 'CURSADA', actividad: 'Analisis Matematico I', horario: '2027-03-10 08:00-10:00', ubicacion: 'Aula 12', modalidad: 'PRESENCIAL' },
    { tipo_actividad: 'CURSADA', actividad: 'Fisica I', horario: '2027-03-11 14:00-16:00', ubicacion: 'Campus virtual', modalidad: 'VIRTUAL' },
  ],
  3: [{ tipo_actividad: 'CURSADA', actividad: 'Programacion I', horario: '2027-03-10 18:00-20:00', ubicacion: 'Lab 3', modalidad: 'PRESENCIAL' }],
  4: [{ tipo_actividad: 'EXAMEN', actividad: 'Algebra', horario: '2027-03-12 09:00-11:00', ubicacion: 'Aula 5', modalidad: 'PRESENCIAL' }],
};

/** Historial academico sintetico por persona (ya con la forma de historialDe de Java). */
export const HISTORIAL_PERSONA_JAVA: Readonly<Record<number, readonly Fila[]>> = {
  1: [
    { titulo_araucano: 'TIT-SINT-001', titulo_nombre: 'Analista Universitario en Sistemas', tipo: 'ACTIVIDAD', actividad_codigo: 'ACT-101', actividad_nombre: 'Analisis Matematico I', nota: '8.00', resultado: 'Aprobado', fecha: '2027-02-20' },
    { titulo_araucano: 'TIT-SINT-001', titulo_nombre: 'Analista Universitario en Sistemas', tipo: 'ACTIVIDAD', actividad_codigo: 'ACT-102', actividad_nombre: 'Fisica I', nota: '7.00', resultado: 'Aprobado', fecha: '2027-02-27' },
  ],
  3: [
    { titulo_araucano: 'TIT-SINT-002', titulo_nombre: 'Tecnicatura en Desarrollo', tipo: 'ACTIVIDAD', actividad_codigo: 'ACT-201', actividad_nombre: 'Programacion I', nota: '9.00', resultado: 'Aprobado', fecha: '2027-03-01' },
  ],
};

export const CLAVES_AGENDA_JAVA: readonly string[] = [
  'tipo_actividad', 'tipo_persona', 'legajo', 'actividad', 'horario', 'ubicacion', 'modalidad',
];

export const CLAVES_HISTORIA_V1_JAVA: readonly string[] = [
  'titulo_araucano', 'titulo_nombre', 'responsable_academica', 'propuesta', 'propuesta_nombre', 'plan_alumno',
  'titulo_esta_cumplido', 'nro_resolucion_ministerial', 'nro_resolucion_coneau', 'nro_resolucion_spu',
  'nro_disposicion_spu', 'nro_resolucion_institucion', 'fecha_ingreso', 'fecha_egreso', 'tiene_sanciones',
  'titulo_anterior_nivel', 'titulo_anterior_origen', 'titulo_anterior_nacionalidad',
  'titulo_anterior_institucion', 'titulo_anterior_denominacion', 'titulo_anterior_revalidado',
  'titulo_anterior_nro_resolucion', 'titulo_apto_ejercicio', 'plan_vigente', 'tipo', 'actividad_nombre',
  'actividad_codigo', 'creditos', 'fecha', 'nota', 'resultado', 'folio_fisico', 'acta_resolucion',
  'promedio', 'promedio_sin_aplazos', 'forma_aprobacion', 'es_optativa',
];

export const CLAVES_PERSONA_JAVA: readonly string[] = [
  'apellido', 'nombres', 'nombres_elegido', 'apellido_nombres_ley', 'genero', 'fecha_nacimiento', 'nacionalidad',
  'legajo', 'pais_origen', 'codigo_pais_procedencia', 'nombre_pais_procedencia', 'codigo_provincia_procedencia',
  'nombre_provincia_procedencia', 'codigo_localidad_procedencia', 'nombre_localidad_procedencia',
  'direccion_procedencia', 'telefono_fijo', 'telefono_celular', 'mail', 'documento',
];

/** Forma de datospersonales de Java (mapa con los campos que el oraculo llena). */
export function datosPersonalesJava(p: PersonaJava): Fila {
  return {
    apellido: p.apellido,
    nombres: p.nombres,
    genero: p.genero,
    fecha_nacimiento: p.fechaNacimiento,
    nacionalidad: p.pais,
    legajo: p.legajo,
    pais_origen: p.pais,
    telefono_celular: p.telefono,
    mail: p.email,
    documento: p.numeroDocumento,
  };
}

// ------------------------------------------------------------------------------------ inscripciones

/** Filas sinteticas de ControladorInscripcionesGuarani.INSCRIPCIONES (6 filas, orden de declaracion). */
export const INSCRIPCIONES_LISTA_JAVA: readonly Fila[] = Array.from({ length: 6 }, (_, k) => {
  const i = k + 1;
  return {
    inscripcion: 5000 + i,
    nro_transaccion: 7000 + i,
    apellido: `Apellido${i}`,
    nombres: `Nombre${i}`,
    genero: i % 2 === 0 ? 'F' : 'M',
    nro_documento: String(30000000 + i).padStart(8, '0'),
    tipo_documento: 1,
    pais_documento: 80,
    email: `demo${i}@ejemplo.invalido`,
    telefono: `0000-${i}`,
    fecha_inscripcion: `2027-03-${String(i).padStart(2, '0')}`,
    estado: i % 3 === 0 ? 'PENDIENTE' : 'CONFIRMADA',
    propuesta: 10 + (i % 2),
    id_actividad: 200 + i,
    id_comision: 300 + (i % 3),
    sq_token: `token-sintetico-${i}`,
  };
});

/** Preinscriptos de ControladorInscripcionesGuarani.PREINSCRIPTOS (3 filas). */
export const PREINSCRIPTOS_JAVA: readonly Fila[] = [1, 2, 3].map((i) => ({
  usuario: `usuario-sintetico-${i}`,
  id_preinscripcion: `pre-sintetica-${i}`,
}));

/** Filas sinteticas de ControladorInscripcionesGuarani.INSCRIPCIONES_MESAS (3 filas, orden de declaracion). */
export const INSCRIPCIONES_MESAS_JAVA: readonly Fila[] = [1, 2, 3].map((i) => ({
  inscripcion: 6000 + i,
  nro_transaccion: 8000 + i,
  apellido: `ApellidoMesa${i}`,
  nombres: `NombreMesa${i}`,
  genero: 'M',
  nro_documento: String(40000000 + i).padStart(8, '0'),
  tipo_documento: 1,
  pais_documento: 80,
  email: `mesa${i}@ejemplo.invalido`,
  telefono: `0000-m${i}`,
  fecha_inscripcion: `2027-06-${String(i).padStart(2, '0')}`,
  estado: 'CONFIRMADA',
  llamado_mesa: 900 + i,
}));

/** DatosSinteticosConvocatorias.AGENDA: dia (AAAA-MM-DD) -> turnos, en orden de dia. Solo ids 1 y 2. */
export const AGENDA_PREINSCRIPTO_JAVA: Readonly<Record<number, readonly (readonly [string, readonly Fila[]])[]>> = {
  1: [
    ['2027-03-10', [{ turno: 1, nombre: 'Entrevista de orientacion' }, { turno: 2, nombre: 'Revision de documentos' }]],
    ['2027-03-11', [{ turno: 1, nombre: 'Prueba de admision' }]],
  ],
  2: [['2027-03-10', [{ turno: 3, nombre: 'Entrevista de orientacion' }]]],
};

// ------------------------------------------------------------------------------ planes-versiones

/** PROPUESTAS del almacen Java, en la forma que usa planes-versiones (propuesta y tipo anidados). */
const PROPUESTA_PV_1 = { propuesta: 1001, codigo: 'PF-SIN-01', nombre: 'Tecnicatura sintetica en Datos', tipo: 'Pregrado sintetico' };
const PROPUESTA_PV_2 = { propuesta: 1002, codigo: 'PF-SIN-02', nombre: 'Curso sintetico de Redes', tipo: 'Curso sintetico' };
const PLAN_PV_1 = { plan: 3001, codigo: 'PLN-SIN-1', nombre: 'Plan sintetico 2027', estado: 'V' };
const PLAN_PV_2 = { plan: 3002, codigo: 'PLN-SIN-2', nombre: 'Plan sintetico de Redes', estado: 'V' };

/** Planes-versiones del almacen Java (orden de declaracion). */
export const PLANES_VERSIONES_JAVA: readonly Fila[] = [
  {
    plan_version: 2001, codigo: 'PV-SIN-1', nombre: 'Version sintetica 2027', estado: 'A',
    fecha_entrada_vigencia: '2027-02-01', propuesta: PROPUESTA_PV_1, plan: PLAN_PV_1,
  },
  {
    plan_version: 2002, codigo: 'PV-SIN-2', nombre: 'Version sintetica 2026', estado: 'N',
    fecha_entrada_vigencia: '2026-02-01', propuesta: PROPUESTA_PV_2, plan: PLAN_PV_2,
  },
];

/** Actividades por plan-version (ACTIVIDADES del almacen Java). */
export const ACTIVIDADES_PLAN_JAVA: Readonly<Record<number, readonly Fila[]>> = {
  2001: [
    { codigo: 'ACT-SIN-1', nombre: 'Algebra sintetica', optativa: false },
    { codigo: 'ACT-SIN-2', nombre: 'Optativa sintetica', optativa: true },
  ],
  2002: [{ codigo: 'ACT-SIN-3', nombre: 'Redes sintetica', optativa: false }],
};

/** Mismo criterio que ControladorPropuestasGuarani.Filtro: "condicion;valor", por defecto es_igual_a. */
export interface FiltroJava {
  readonly condicion: string;
  readonly valor: string;
  /** false: Java lanza SolicitudInvalida "Condicion de filtro no soportada". */
  readonly valida: boolean;
}

const CONDICIONES_JAVA: readonly string[] = [
  'es_igual_a', 'es_distinto_de', 'contiene', 'no_contiene', 'comienza_con', 'termina_con',
];

export function filtroJava(crudo: string): FiltroJava {
  const corte = crudo.indexOf(';');
  const condicion = corte < 0 ? 'es_igual_a' : crudo.slice(0, corte);
  const valor = corte < 0 ? crudo : crudo.slice(corte + 1);
  return { condicion, valor, valida: CONDICIONES_JAVA.includes(condicion) };
}

export function cumpleFiltroJava(filtro: FiltroJava, campo: string | null | undefined): boolean {
  const v = (campo ?? '').toLowerCase();
  const ref = filtro.valor.toLowerCase();
  switch (filtro.condicion) {
    case 'es_igual_a': return v === ref;
    case 'es_distinto_de': return v !== ref;
    case 'contiene': return v.includes(ref);
    case 'no_contiene': return !v.includes(ref);
    case 'comienza_con': return v.startsWith(ref);
    case 'termina_con': return v.endsWith(ref);
    default: return false;
  }
}

// --------------------------------------------------------------------------------- oferta-cursos

export interface ComisionJava {
  readonly id: number;
  readonly nombre: string;
  readonly actividadCodigo: string;
  readonly actividad: string;
  readonly turno: string;
  readonly vigente: boolean;
  readonly cupoMinimo: number;
  readonly cupoMaximo: number;
}

/** Comisiones del almacen Java (AlmacenCursosGuarani), en orden de insercion. */
export const COMISIONES_JAVA: readonly ComisionJava[] = [
  { id: 101, nombre: 'Comision A-1', actividadCodigo: 'IP01', actividad: 'Introduccion a la programacion', turno: 'MANANA', vigente: true, cupoMinimo: 10, cupoMaximo: 40 },
  { id: 102, nombre: 'Comision A-2', actividadCodigo: 'IP01', actividad: 'Introduccion a la programacion', turno: 'TARDE', vigente: true, cupoMinimo: 10, cupoMaximo: 40 },
  { id: 103, nombre: 'Comision B-1', actividadCodigo: 'AM01', actividad: 'Analisis matematico', turno: 'NOCHE', vigente: false, cupoMinimo: 5, cupoMaximo: 30 },
  { id: 104, nombre: 'Comision C-1', actividadCodigo: 'HC01', actividad: 'Historia contemporanea', turno: 'MANANA', vigente: true, cupoMinimo: 5, cupoMaximo: 25 },
];

function horarioDeTurno(turno: string): Fila {
  switch (turno) {
    case 'TARDE': return { dia: 'MARTES', desde: '14:00', hasta: '16:00' };
    case 'NOCHE': return { dia: 'JUEVES', desde: '19:00', hasta: '21:00' };
    default: return { dia: 'LUNES', desde: '08:00', hasta: '10:00' };
  }
}

function docenteTitular(comision: number): Fila {
  return {
    responsabilidad: 'TITULAR',
    docente: 5000 + comision,
    legajo: `D-${comision}`,
    documento: `2${String(comision).padStart(7, '0')}`,
    apellido: 'Docente',
    nombres: `Sintetico ${comision}`,
  };
}

/** ControladorCursosGuarani.ofertaDe, con las claves en el orden del record OfertaCursosRespuesta. */
/** Respuesta v1 de comision (ControladorCursosGuarani.comisionRespuesta): horarios y docentes opcionales. */
export function comisionJavaRespuesta(c: ComisionJava, conHorarios: boolean, conDocentes: boolean): Fila {
  return {
    comision: c.id,
    nombre: c.nombre,
    catedra: `Catedra sintetica ${c.actividadCodigo}`,
    modalidades: ['PRESENCIAL'],
    instancias: ['2027-1C'],
    turno: { id: 1, nombre: c.turno },
    ubicacion: { id: 1, nombre: 'Sede sintetica' },
    actividad: { codigo: c.actividadCodigo, nombre: c.actividad },
    periodo_lectivo: { id: 1, nombre: '2027 C1' },
    horarios: conHorarios ? [horarioDeTurno(c.turno)] : [],
    docentes: conDocentes ? [docenteTitular(c.id)] : [],
  };
}

export function ofertaDeJava(c: ComisionJava): Fila {
  return {
    propuesta: c.id + 900,
    propuesta_nombre: `Propuesta sintetica ${c.actividadCodigo}`,
    actividad: c.id + 800,
    actividad_nombre: c.actividad,
    comision: c.id,
    comision_nombre: c.nombre,
    ubicacion_nombre: 'Sede sintetica',
    periodo_lectivo_nombre: '2027 C1',
    es_inscripcion_cerrada: c.vigente ? 'N' : 'S',
    cupo_minimo: c.cupoMinimo,
    cupo_maximo: c.cupoMaximo,
    modalidades_cursada: ['PRESENCIAL'],
    horarios: [horarioDeTurno(c.turno)],
    es_cobrable: 'N',
    costos: [],
    estado: 'ACTIVA',
    docentes: [docenteTitular(c.id)],
    periodo_inscripcion: { inicio: '2027-02-01', fin: '2027-03-15' },
    periodo_dictado: { inicio: '2027-03-16', fin: '2027-06-30' },
  };
}
