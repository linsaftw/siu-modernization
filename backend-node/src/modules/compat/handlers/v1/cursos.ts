/**
 * Operaciones Guarani v1 de cursos, comisiones y oferta (port de ControladorCursosGuarani y
 * AlmacenCursosGuarani). Los cursos viven en PostgreSQL (compat_cursos, por tenant, con
 * optimistic locking por version). Comisiones y oferta son datos sinteticos de solo lectura.
 */
import { crearCursosStore, type CursoCompat } from '../../store/cursosStore.js';
import { COMISIONES, OFERTA_CURSOS, type Fila } from './datos.js';
import {
  ErrorCompat,
  type HandlerCompat,
  cuerpoObjeto,
  filtrar,
  noEncontrado,
  OK,
  paginar,
  SIN_CONTENIDO,
  solicitudInvalida,
} from './tipos.js';

const cursos = crearCursosStore();

const ENTERO = /^\d+$/;

function idEntero(valor: string | undefined, recurso: string): number {
  if (valor === undefined || !ENTERO.test(valor)) throw solicitudInvalida(`${recurso} debe ser entero`);
  return Number(valor);
}

function enteroOpcional(valor: unknown, campo: string): number | undefined {
  if (valor === undefined) return undefined;
  if (typeof valor !== 'number' || !Number.isInteger(valor)) throw solicitudInvalida(`${campo} debe ser entero`);
  return valor;
}

function vistaCurso(c: CursoCompat): Fila {
  return {
    id_curso: Number(c.id),
    plataforma: c.datos['plataforma'] ?? null,
    id_curso_externo: c.datos['id_curso_externo'] ?? null,
    comisiones: c.datos['comisiones'] ?? [],
  };
}

function etag(c: CursoCompat): Record<string, string> {
  return { etag: `"${c.version}"` };
}

/** Comisiones asignadas al curso (lista de { comision }). */
function comisionesDe(c: CursoCompat): { comision: number }[] {
  const lista = c.datos['comisiones'];
  return Array.isArray(lista) ? (lista as { comision: number }[]) : [];
}

const FILTRO_CURSOS = { plataforma: 'plataforma' } as const;
const FILTRO_COMISIONES = {
  nombre: 'nombre',
  actividad_codigo: 'actividad.codigo',
  actividad: 'actividad.nombre',
} as const;

/** GET /cursos. */
export const listarCursos: HandlerCompat = async (ctx) => {
  const filas = await ctx.transaccion((tx) => cursos.listar(tx, ctx.tenantId));
  const vistas = filas.map(vistaCurso);
  return OK(paginar(filtrar(vistas, ctx.query, FILTRO_CURSOS), ctx.query));
};

/** POST /cursos: id asignado como maximo numerico + 1 dentro de la transaccion. */
export const crearCurso: HandlerCompat = async (ctx) => {
  const cuerpo = cuerpoObjeto(ctx.cuerpo);
  const plataforma = enteroOpcional(cuerpo['plataforma'], 'plataforma');
  const externo = enteroOpcional(cuerpo['id_curso_externo'], 'id_curso_externo');
  if (plataforma === undefined || externo === undefined) {
    throw solicitudInvalida('plataforma e id_curso_externo son obligatorios');
  }
  const datos = { plataforma, id_curso_externo: externo, comisiones: [] };
  const creado = await ctx.transaccion(async (tx) => {
    const existentes = await cursos.listar(tx, ctx.tenantId);
    const maximo = existentes.reduce((m, c) => Math.max(m, Number(c.id)), 0);
    return cursos.crear(tx, ctx.tenantId, String(maximo + 1), datos);
  });
  return { status: 201, cabeceras: { location: `/guarani/rest/v1/cursos/${creado.id}`, ...etag(creado) } };
};

/** GET /cursos/{id_curso}. */
export const obtenerCurso: HandlerCompat = async (ctx) => {
  const id = idEntero(ctx.params['id_curso'], 'id_curso');
  const curso = await ctx.transaccion((tx) => cursos.obtener(tx, ctx.tenantId, String(id)));
  if (curso === undefined) throw noEncontrado('Curso');
  return { status: 200, cuerpo: vistaCurso(curso), cabeceras: etag(curso) };
};

/** PUT /cursos/{id_curso}: If-Match opcional con la version; sin cabecera usa la version leida. */
export const actualizarCurso: HandlerCompat = async (ctx) => {
  const id = idEntero(ctx.params['id_curso'], 'id_curso');
  const cuerpo = cuerpoObjeto(ctx.cuerpo);
  const plataforma = enteroOpcional(cuerpo['plataforma'], 'plataforma');
  const externo = enteroOpcional(cuerpo['id_curso_externo'], 'id_curso_externo');
  if (plataforma === undefined || externo === undefined) {
    throw solicitudInvalida('plataforma e id_curso_externo son obligatorios');
  }
  if (ctx.ifMatch !== undefined && !ENTERO.test(ctx.ifMatch)) throw solicitudInvalida('If-Match invalido');
  await ctx.transaccion(async (tx) => {
    const actual = await cursos.obtener(tx, ctx.tenantId, String(id));
    if (actual === undefined) throw noEncontrado('Curso');
    const esperada = ctx.ifMatch === undefined ? actual.version : Number(ctx.ifMatch);
    const datos = { plataforma, id_curso_externo: externo, comisiones: comisionesDe(actual) };
    const nuevo = await cursos.actualizar(tx, ctx.tenantId, String(id), esperada, datos);
    if (nuevo === undefined) throw new ErrorCompat(412, 'COMPAT_VERSION_NO_COINCIDE', 'El curso cambio; reintente con la version vigente');
  });
  return SIN_CONTENIDO;
};

/** DELETE /cursos/{id_curso}. */
export const borrarCurso: HandlerCompat = async (ctx) => {
  const id = idEntero(ctx.params['id_curso'], 'id_curso');
  const borrado = await ctx.transaccion((tx) => cursos.borrar(tx, ctx.tenantId, String(id)));
  if (!borrado) throw noEncontrado('Curso');
  return SIN_CONTENIDO;
};

/** GET /cursos/{id_curso}/alumnos: sin inscripciones de cursos en la base sintetica, lista vacia si existe. */
export const alumnosDeCurso: HandlerCompat = async (ctx) => {
  const id = idEntero(ctx.params['id_curso'], 'id_curso');
  const curso = await ctx.transaccion((tx) => cursos.obtener(tx, ctx.tenantId, String(id)));
  if (curso === undefined) throw noEncontrado('Curso');
  return OK([]);
};

/** PUT /cursos/{id_curso}/comisiones/{id_comision}: asigna la comision al curso (idempotente). */
export const asignarComision: HandlerCompat = async (ctx) => {
  const idCurso = idEntero(ctx.params['id_curso'], 'id_curso');
  const idComision = idEntero(ctx.params['id_comision'], 'id_comision');
  if (!COMISIONES.some((c) => c['comision'] === idComision)) throw noEncontrado('Comision');
  await ctx.transaccion(async (tx) => {
    const actual = await cursos.obtener(tx, ctx.tenantId, String(idCurso));
    if (actual === undefined) throw noEncontrado('Curso');
    if (comisionesDe(actual).some((c) => c.comision === idComision)) return;
    const comisiones = [...comisionesDe(actual), { comision: idComision }];
    const nuevo = await cursos.actualizar(tx, ctx.tenantId, String(idCurso), actual.version, {
      ...actual.datos,
      comisiones,
    });
    if (nuevo === undefined) throw new ErrorCompat(412, 'COMPAT_VERSION_NO_COINCIDE', 'El curso cambio; reintente');
  });
  return SIN_CONTENIDO;
};

/** DELETE /cursos/{id_curso}/comisiones/{id_comision}. */
export const quitarComision: HandlerCompat = async (ctx) => {
  const idCurso = idEntero(ctx.params['id_curso'], 'id_curso');
  const idComision = idEntero(ctx.params['id_comision'], 'id_comision');
  await ctx.transaccion(async (tx) => {
    const actual = await cursos.obtener(tx, ctx.tenantId, String(idCurso));
    if (actual === undefined) throw noEncontrado('Curso');
    const restantes = comisionesDe(actual).filter((c) => c.comision !== idComision);
    if (restantes.length === comisionesDe(actual).length) throw noEncontrado('Comision asignada');
    const nuevo = await cursos.actualizar(tx, ctx.tenantId, String(idCurso), actual.version, {
      ...actual.datos,
      comisiones: restantes,
    });
    if (nuevo === undefined) throw new ErrorCompat(412, 'COMPAT_VERSION_NO_COINCIDE', 'El curso cambio; reintente');
  });
  return SIN_CONTENIDO;
};

/** GET /comisiones: filtros nombre, actividad, actividad_codigo; con_horarios/con_docentes booleanos. */
export const listarComisiones: HandlerCompat = async (ctx) => {
  let filas = filtrar(COMISIONES, ctx.query, FILTRO_COMISIONES);
  if (ctx.query['con_horarios'] === 'true') filas = filas.filter((c) => (c['horarios'] as unknown[]).length > 0);
  if (ctx.query['con_docentes'] === 'true') filas = filas.filter((c) => (c['docentes'] as unknown[]).length > 0);
  return OK(paginar(filas, ctx.query));
};

function comisionPorId(id: string): Fila | undefined {
  return COMISIONES.find((c) => String(c['comision']) === id);
}

/** GET /comisiones/{id_comision}. */
export const obtenerComision: HandlerCompat = async (ctx) => {
  const encontrada = comisionPorId(ctx.params['id_comision'] ?? '');
  if (encontrada === undefined) throw noEncontrado('Comision');
  return OK(encontrada);
};

/** GET /comisiones/{id_comision}/docentes. */
export const docentesDeComision: HandlerCompat = async (ctx) => {
  const encontrada = comisionPorId(ctx.params['id_comision'] ?? '');
  if (encontrada === undefined) throw noEncontrado('Comision');
  return OK(encontrada['docentes'] ?? []);
};

/** GET /oferta-cursos: oferta sintetica de comisiones. */
export const ofertaCursos: HandlerCompat = async (ctx) => OK(paginar(OFERTA_CURSOS, ctx.query));
