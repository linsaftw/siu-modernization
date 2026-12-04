/**
 * Operaciones Guarani v1 de personas, alumnos y docentes (port de ControladorGuaraniPersonas /
 * ControladorGuaraniAlumnos). Lectura sobre datos sinteticos deterministicos.
 */
import {
  ALUMNOS,
  MESAS_DOCENTE,
  PERSONAS,
  type Fila,
} from './datos.js';
import {
  COMISIONES_DOCENTE_JAVA,
  DOCENTES_JAVA,
  responsabilidadDocenteJava,
} from './datosOraculoR1.js';
import {
  AGENDA_PERSONA_JAVA,
  CLAVES_AGENDA_JAVA,
  CLAVES_HISTORIA_V1_JAVA,
  CLAVES_PERSONA_JAVA,
  HISTORIAL_PERSONA_JAVA,
  PERSONAS_JAVA,
  type PersonaJava,
  datosPersonalesJava,
  enteroJava,
  problemaJava,
  registro,
} from './datosOraculoG12.js';
import { type HandlerCompat, type RespuestaCompat, filtrar, OK, paginar } from './tipos.js';

const FILTRO_PERSONAS = {
  usuario: 'usuario',
  pais: 'pais_documento',
  tipo_documento: 'tipo_documento',
  numero_documento: 'numero_documento',
} as const;

const FILTRO_DOCENTES = {
  apellido: 'apellido',
  nombres: 'nombres',
  tipo_documento: 'tipo_documento',
  nro_documento: 'nro_documento',
} as const;

/** Docente del oraculo por id entero (Java docentePorPath); cualquier otra cosa no existe. */
function docente(id: string): Fila | undefined {
  const numero = enteroJava(id);
  return numero === null ? undefined : DOCENTES_JAVA.find((d) => d['docente'] === numero);
}

/** GET /personas: con filtros usuario, pais, tipo_documento, numero_documento. */
export const listarPersonas: HandlerCompat = async (ctx) =>
  OK(paginar(filtrar(PERSONAS, ctx.query, FILTRO_PERSONAS), ctx.query));

const FECHA_JAVA = /^\d{4}-\d{2}-\d{2}$/;
const CODIGO_PARAMETROS_JAVA = 'COMPAT_PARAMETROS_INVALIDOS';
const CODIGO_NO_ENCONTRADO_JAVA = 'COMPAT_NO_ENCONTRADO';
const DETALLE_NO_EXISTE_JAVA = 'El recurso no existe en la demo sintetica.';

/** Persona del oraculo Java (ids 1..4); la ruta se valida como entero, si no existe responde 404 ProblemDetail. */
function personaJavaPorRuta(ctx: { params: Readonly<Record<string, string>> }, instancia: string): PersonaJava | RespuestaCompat {
  const persona = enteroJava(ctx.params['persona'] ?? '');
  const encontrada = persona === null ? undefined : PERSONAS_JAVA.find((p) => p.id === persona);
  return encontrada ?? problemaJava(404, CODIGO_NO_ENCONTRADO_JAVA, DETALLE_NO_EXISTE_JAVA, instancia);
}

/** GET /personas/{persona}/agenda (ControladorGuaraniPersonas.agenda): filtros fecha y modalidad. */
export const agendaPersona: HandlerCompat = async (ctx) => {
  const instancia = `/guarani/rest/v1/personas/${ctx.params['persona'] ?? ''}/agenda`;
  const p = personaJavaPorRuta(ctx, instancia);
  if (!('id' in p)) return p;
  const fecha = ctx.query['fecha'];
  const modalidad = ctx.query['modalidad'];
  if (fecha !== undefined && !FECHA_JAVA.test(fecha)) {
    return problemaJava(400, CODIGO_PARAMETROS_JAVA, 'fecha debe tener formato AAAA-MM-DD', instancia);
  }
  if (modalidad !== undefined && modalidad.toLowerCase() !== 'true' && modalidad.toLowerCase() !== 'false') {
    return problemaJava(400, CODIGO_PARAMETROS_JAVA, 'modalidad debe ser true o false', instancia);
  }
  const salida = (AGENDA_PERSONA_JAVA[p.id] ?? [])
    .filter((a) => fecha === undefined || String(a['horario']).startsWith(fecha))
    .map((a) =>
      registro(CLAVES_AGENDA_JAVA, {
        ...a,
        tipo_persona: p.alumno ? 'ALUMNO' : 'DOCENTE',
        legajo: p.legajo,
      }),
    );
  return OK(salida);
};

/** GET /personas/{persona}/datosanalitico: historial academico; v1 (sin campos v2). */
export const datosAnalitico: HandlerCompat = async (ctx) => {
  const instancia = `/guarani/rest/v1/personas/${ctx.params['persona'] ?? ''}/datosanalitico`;
  const p = personaJavaPorRuta(ctx, instancia);
  if (!('id' in p)) return p;
  const codigoTitulo = ctx.query['codigo_titulo_araucano'];
  const salida = (HISTORIAL_PERSONA_JAVA[p.id] ?? [])
    .filter((h) => codigoTitulo === undefined || h['titulo_araucano'] === codigoTitulo)
    .map((h) => registro(CLAVES_HISTORIA_V1_JAVA, h));
  return OK(salida);
};

/** GET /personas/{persona}/datospersonales (lista con un elemento). */
export const datosPersonales: HandlerCompat = async (ctx) => {
  const instancia = `/guarani/rest/v1/personas/${ctx.params['persona'] ?? ''}/datospersonales`;
  const p = personaJavaPorRuta(ctx, instancia);
  if (!('id' in p)) return p;
  return OK([registro(CLAVES_PERSONA_JAVA, datosPersonalesJava(p))]);
};

/** GET /alumnos (ControladorGuaraniPersonas.alumnos): busqueda exacta por documento, un registro {email, telefono}. */
export const listarAlumnos: HandlerCompat = async (ctx) => {
  const instancia = '/guarani/rest/v1/alumnos';
  const tipo = ctx.query['tipo_documento'];
  const numero = ctx.query['numero_documento'];
  if (tipo === undefined || numero === undefined) {
    return problemaJava(400, CODIGO_PARAMETROS_JAVA, 'tipo_documento y numero_documento son obligatorios', instancia);
  }
  const tipoEntero = enteroJava(tipo);
  if (tipoEntero === null) return problemaJava(400, CODIGO_PARAMETROS_JAVA, 'tipo_documento debe ser entero', instancia);
  const alumno = ALUMNOS.find((a) => a['tipo_documento'] === tipoEntero && String(a['numero_documento']) === numero);
  if (alumno === undefined) return problemaJava(404, CODIGO_NO_ENCONTRADO_JAVA, DETALLE_NO_EXISTE_JAVA, instancia);
  return OK({ email: alumno['email'], telefono: alumno['telefono'] });
};

/** GET /docentes: filtros apellido, nombres, tipo_documento, nro_documento (DatosSinteticosPersonas.docentes). */
export const listarDocentes: HandlerCompat = async (ctx) =>
  OK(paginar(filtrar(DOCENTES_JAVA, ctx.query, FILTRO_DOCENTES), ctx.query));

/** 404 ProblemDetail del oraculo Java (ControladorGuaraniPersonas.noExiste) para un docente inexistente. */
function docenteNoExiste(instancia: string): RespuestaCompat {
  return problemaJava(404, CODIGO_NO_ENCONTRADO_JAVA, DETALLE_NO_EXISTE_JAVA, instancia);
}

/** GET /docentes/{id_docente}. */
export const obtenerDocente: HandlerCompat = async (ctx) => {
  const id = ctx.params['id_docente'] ?? '';
  const encontrado = docente(id);
  if (encontrado === undefined) return docenteNoExiste(`/guarani/rest/v1/docentes/${id}`);
  return OK(encontrado);
};

/** GET /docentes/{id_docente}/comisiones (ControladorGuaraniPersonas.docenteComisiones): responsabilidad y comision. */
export const comisionesDeDocente: HandlerCompat = async (ctx) => {
  const id = ctx.params['id_docente'] ?? '';
  const encontrado = docente(id);
  if (encontrado === undefined) return docenteNoExiste(`/guarani/rest/v1/docentes/${id}/comisiones`);
  const salida = (COMISIONES_DOCENTE_JAVA[Number(encontrado['docente'])] ?? []).map(responsabilidadDocenteJava);
  return OK(salida);
};

/** GET /docentes/{id_docente}/mesas. */
export const mesasDeDocente: HandlerCompat = async (ctx) => {
  const id = ctx.params['id_docente'] ?? '';
  if (docente(id) === undefined) return docenteNoExiste(`/guarani/rest/v1/docentes/${id}/mesas`);
  return OK(MESAS_DOCENTE[id] ?? []);
};
