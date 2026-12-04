/**
 * Operaciones Guarani v1 de personas, alumnos y docentes (port de ControladorGuaraniPersonas /
 * ControladorGuaraniAlumnos). Lectura sobre datos sinteticos deterministicos.
 */
import {
  ALUMNOS,
  AGENDA_PERSONA,
  COMISIONES,
  DATOS_ANALITICO,
  DATOS_PERSONALES,
  DOCENTES,
  MESAS_DOCENTE,
  PERSONAS,
  type Fila,
} from './datos.js';
import { type HandlerCompat, filtrar, noEncontrado, OK, paginar } from './tipos.js';

const FILTRO_PERSONAS = {
  usuario: 'usuario',
  pais: 'pais_documento',
  tipo_documento: 'tipo_documento',
  numero_documento: 'numero_documento',
} as const;

const FILTRO_ALUMNOS = {
  tipo_documento: 'tipo_documento',
  numero_documento: 'numero_documento',
} as const;

const FILTRO_DOCENTES = {
  apellido: 'apellido',
  nombres: 'nombres',
  tipo_documento: 'tipo_documento',
  nro_documento: 'nro_documento',
} as const;

function persona(id: string): Fila | undefined {
  return PERSONAS.find((p) => String(p['persona']) === id);
}

function docente(id: string): Fila | undefined {
  return DOCENTES.find((d) => String(d['docente']) === id);
}

/** GET /personas: con filtros usuario, pais, tipo_documento, numero_documento. */
export const listarPersonas: HandlerCompat = async (ctx) =>
  OK(paginar(filtrar(PERSONAS, ctx.query, FILTRO_PERSONAS), ctx.query));

/** GET /personas/{persona}/agenda: agenda de la persona; 404 si la persona no existe. */
export const agendaPersona: HandlerCompat = async (ctx) => {
  const id = ctx.params['persona'] ?? '';
  if (persona(id) === undefined) throw noEncontrado('Persona');
  return OK(AGENDA_PERSONA[id] ?? []);
};

/** GET /personas/{persona}/datosanalitico. */
export const datosAnalitico: HandlerCompat = async (ctx) => {
  const id = ctx.params['persona'] ?? '';
  if (persona(id) === undefined) throw noEncontrado('Persona');
  return OK(DATOS_ANALITICO[id] ?? []);
};

/** GET /personas/{persona}/datospersonales. */
export const datosPersonales: HandlerCompat = async (ctx) => {
  const id = ctx.params['persona'] ?? '';
  if (persona(id) === undefined) throw noEncontrado('Persona');
  return OK(DATOS_PERSONALES[id] ?? []);
};

/** GET /alumnos: filtros tipo_documento, numero_documento. */
export const listarAlumnos: HandlerCompat = async (ctx) =>
  OK(paginar(filtrar(ALUMNOS, ctx.query, FILTRO_ALUMNOS), ctx.query));

/** GET /docentes: filtros apellido, nombres, tipo_documento, nro_documento. */
export const listarDocentes: HandlerCompat = async (ctx) =>
  OK(paginar(filtrar(DOCENTES, ctx.query, FILTRO_DOCENTES), ctx.query));

/** GET /docentes/{id_docente}. */
export const obtenerDocente: HandlerCompat = async (ctx) => {
  const encontrado = docente(ctx.params['id_docente'] ?? '');
  if (encontrado === undefined) throw noEncontrado('Docente');
  return OK(encontrado);
};

/** GET /docentes/{id_docente}/comisiones: comisiones donde figura el docente con su responsabilidad. */
export const comisionesDeDocente: HandlerCompat = async (ctx) => {
  const id = ctx.params['id_docente'] ?? '';
  if (docente(id) === undefined) throw noEncontrado('Docente');
  const filas = COMISIONES.flatMap((c) => {
    const asignaciones = (c['docentes'] as readonly Fila[]).filter((d) => String(d['docente']) === id);
    return asignaciones.map((d) => ({ comision: c['comision'], nombre: c['nombre'], responsabilidad: d['responsabilidad'] }));
  });
  return OK(filas);
};

/** GET /docentes/{id_docente}/mesas. */
export const mesasDeDocente: HandlerCompat = async (ctx) => {
  const id = ctx.params['id_docente'] ?? '';
  if (docente(id) === undefined) throw noEncontrado('Docente');
  return OK(MESAS_DOCENTE[id] ?? []);
};
