/**
 * Operaciones Guarani v1 de cursos, comisiones y oferta (port de ControladorCursosGuarani y
 * AlmacenCursosGuarani). Los cursos viven en PostgreSQL (compat_cursos, por tenant, con
 * optimistic locking por version). Comisiones y oferta son datos sinteticos de solo lectura.
 */
import { crearCursosStore, type CursoCompat } from '../../store/cursosStore.js';
import type { Fila } from './datos.js';
import { COMISIONES_JAVA, comisionJavaRespuesta, ofertaDeJava } from './datosOraculoG12.js';
import {
  type ContextoCompat,
  ErrorCompat,
  type HandlerCompat,
  filtrar,
  noExisteRecurso,
  OK,
  paginar,
  SIN_CONTENIDO,
  solicitudInvalida,
} from './tipos.js';

const cursos = crearCursosStore();

const ENTERO = /^\d+$/;

/** Id de ruta: entero positivo; cualquier otra cosa no existe (Java idNumerico). Devuelve undefined. */
function idRuta(valor: string | undefined): number | undefined {
  if (valor === undefined || !ENTERO.test(valor)) return undefined;
  const n = Number(valor);
  return n > 0 ? n : undefined;
}

function esEntero(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor);
}

/** Valida plataforma e id_curso_externo del cuerpo con los mensajes del oraculo Java. */
function escrituraCurso(cuerpo: unknown): { plataforma: number; externo: number } {
  const objeto: Record<string, unknown> =
    typeof cuerpo === 'object' && cuerpo !== null && !Array.isArray(cuerpo) ? (cuerpo as Record<string, unknown>) : {};
  const plataforma = objeto['plataforma'];
  const externo = objeto['id_curso_externo'];
  if (plataforma === undefined || plataforma === null || externo === undefined || externo === null) {
    throw solicitudInvalida('Faltan plataforma o id_curso_externo.');
  }
  if (!esEntero(plataforma) || !esEntero(externo) || plataforma <= 0 || externo <= 0) {
    throw solicitudInvalida('plataforma e id_curso_externo deben ser enteros positivos.');
  }
  return { plataforma, externo };
}

function noExisteCurso(valor: string | undefined): ErrorCompat {
  return noExisteRecurso(`El curso ${valor ?? ''} no existe.`);
}

function noExisteComision(valor: string | undefined): ErrorCompat {
  return noExisteRecurso(`La comision ${valor ?? ''} no existe.`);
}

/** Id de curso de ruta; si no es entero positivo responde 404 con el mensaje de Java. */
function idCursoRuta(ctx: ContextoCompat): number {
  const valor = ctx.params['id_curso'];
  const id = idRuta(valor);
  if (id === undefined) throw noExisteCurso(valor);
  return id;
}

function idComisionRuta(ctx: ContextoCompat): number {
  const valor = ctx.params['id_comision'];
  const id = idRuta(valor);
  if (id === undefined) throw noExisteComision(valor);
  return id;
}

const PLATAFORMAS: Record<number, string> = { 1: 'Plataforma sintetica A', 2: 'Plataforma sintetica B' };

function objetoPlataforma(valor: unknown): unknown {
  if (typeof valor !== 'number') return valor ?? null;
  const nombre = PLATAFORMAS[valor];
  return nombre === undefined ? valor : { id: valor, nombre };
}

function vistaCurso(c: CursoCompat): Fila {
  return {
    id_curso: Number(c.id),
    plataforma: objetoPlataforma(c.datos['plataforma']),
    id_curso_externo: c.datos['id_curso_externo'] ?? null,
    comisiones: comisionesDe(c).map((x) => x.comision),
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

/** GET /cursos. */
export const listarCursos: HandlerCompat = async (ctx) => {
  const filas = await ctx.transaccion((tx) => cursos.listar(tx, ctx.tenantId));
  const crudas = filas.map((c) => ({ ...vistaCurso(c), plataforma: c.datos['plataforma'] ?? null }));
  const filtradas = filtrar(crudas, ctx.query, FILTRO_CURSOS).map((v) => ({ ...v, plataforma: objetoPlataforma(v['plataforma']) }));
  return OK(paginar(filtradas, ctx.query));
};

/** POST /cursos: id asignado como maximo numerico + 1 dentro de la transaccion. */
export const crearCurso: HandlerCompat = async (ctx) => {
  const { plataforma, externo } = escrituraCurso(ctx.cuerpo);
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
  const id = idCursoRuta(ctx);
  const curso = await ctx.transaccion((tx) => cursos.obtener(tx, ctx.tenantId, String(id)));
  if (curso === undefined) throw noExisteCurso(ctx.params['id_curso']);
  return { status: 200, cuerpo: vistaCurso(curso), cabeceras: etag(curso) };
};

/** PUT /cursos/{id_curso}: If-Match opcional con la version; sin cabecera usa la version leida. */
export const actualizarCurso: HandlerCompat = async (ctx) => {
  const id = idCursoRuta(ctx);
  const { plataforma, externo } = escrituraCurso(ctx.cuerpo);
  if (ctx.ifMatch !== undefined && !ENTERO.test(ctx.ifMatch)) throw solicitudInvalida('If-Match invalido');
  await ctx.transaccion(async (tx) => {
    const actual = await cursos.obtener(tx, ctx.tenantId, String(id));
    if (actual === undefined) throw noExisteCurso(ctx.params['id_curso']);
    const esperada = ctx.ifMatch === undefined ? actual.version : Number(ctx.ifMatch);
    const datos = { plataforma, id_curso_externo: externo, comisiones: comisionesDe(actual) };
    const nuevo = await cursos.actualizar(tx, ctx.tenantId, String(id), esperada, datos);
    if (nuevo === undefined) throw new ErrorCompat(412, 'COMPAT_VERSION_NO_COINCIDE', 'El curso cambio; reintente con la version vigente');
  });
  return SIN_CONTENIDO;
};

/** DELETE /cursos/{id_curso}. */
export const borrarCurso: HandlerCompat = async (ctx) => {
  const id = idCursoRuta(ctx);
  const borrado = await ctx.transaccion((tx) => cursos.borrar(tx, ctx.tenantId, String(id)));
  if (!borrado) throw noExisteCurso(ctx.params['id_curso']);
  return SIN_CONTENIDO;
};

/** GET /cursos/{id_curso}/alumnos: sin inscripciones de cursos en la base sintetica, lista vacia si existe. */
export const alumnosDeCurso: HandlerCompat = async (ctx) => {
  const id = idCursoRuta(ctx);
  const curso = await ctx.transaccion((tx) => cursos.obtener(tx, ctx.tenantId, String(id)));
  if (curso === undefined) throw noExisteCurso(ctx.params['id_curso']);
  return OK([]);
};

/** PUT /cursos/{id_curso}/comisiones/{id_comision}: asigna la comision al curso (idempotente). */
export const asignarComision: HandlerCompat = async (ctx) => {
  const idCurso = idCursoRuta(ctx);
  const idComision = idComisionRuta(ctx);
  const mensajeConjunto = `El curso ${ctx.params['id_curso']} o la comision ${ctx.params['id_comision']} no existe.`;
  if (!COMISIONES_JAVA.some((c) => c.id === idComision)) throw noExisteRecurso(mensajeConjunto);
  await ctx.transaccion(async (tx) => {
    const actual = await cursos.obtener(tx, ctx.tenantId, String(idCurso));
    if (actual === undefined) throw noExisteRecurso(mensajeConjunto);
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
  const idCurso = idCursoRuta(ctx);
  const idComision = idComisionRuta(ctx);
  await ctx.transaccion(async (tx) => {
    const actual = await cursos.obtener(tx, ctx.tenantId, String(idCurso));
    // Java (AlmacenCursosGuarani.desvincular): curso inexistente o vinculo inexistente dan el mismo 404.
    const enlazada = actual !== undefined && comisionesDe(actual).some((c) => c.comision === idComision);
    if (actual === undefined || !enlazada) {
      throw noExisteRecurso(`La comision ${ctx.params['id_comision']} no esta vinculada al curso ${ctx.params['id_curso']}.`);
    }
    const restantes = comisionesDe(actual).filter((c) => c.comision !== idComision);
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
  const nombre = ctx.query['nombre'];
  const actividad = ctx.query['actividad'];
  const codigo = ctx.query['actividad_codigo'];
  const conHorarios = ctx.query['con_horarios'] === '1';
  const conDocentes = ctx.query['con_docentes'] === '1';
  const filas = COMISIONES_JAVA
    .filter((c) => nombre === undefined || c.nombre.toLowerCase().includes(nombre.toLowerCase()))
    .filter((c) => actividad === undefined || c.actividad.toLowerCase().includes(actividad.toLowerCase()))
    .filter((c) => codigo === undefined || c.actividadCodigo === codigo);
  const ordenadas = ordenarComisiones(filas, ctx.query['order']);
  return OK(paginar(ordenadas, ctx.query).map((c) => comisionJavaRespuesta(c, conHorarios, conDocentes)));
};

/** Orden de ControladorCursosGuarani.ordenComisiones: "+actividad" por defecto; campos actividad y comision. */
function ordenarComisiones<T extends { readonly id: number; readonly actividad: string }>(
  filas: readonly T[],
  order: string | undefined,
): T[] {
  const criterios = (order ?? '+actividad').split(',').map((termino) => {
    const t = termino.trim();
    if (t === '') throw solicitudInvalida('order contiene un termino vacio.');
    const signo = t.startsWith('-') ? -1 : 1;
    const campo = t.replace(/^[+-]/, '');
    if (campo !== 'actividad' && campo !== 'comision') throw solicitudInvalida(`Campo de orden no soportado: ${campo}`);
    const valorDe = (f: T): string | number => (campo === 'actividad' ? f.actividad : f.id);
    return (a: T, b: T): number => {
      const va = valorDe(a);
      const vb = valorDe(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * signo;
    };
  });
  return [...filas].sort((a, b) => {
    for (const comparar of criterios) {
      const r = comparar(a, b);
      if (r !== 0) return r;
    }
    return 0;
  });
}

function comisionPorId(id: string): (typeof COMISIONES_JAVA)[number] | undefined {
  return ENTERO.test(id) ? COMISIONES_JAVA.find((c) => c.id === Number(id)) : undefined;
}

/** GET /comisiones/{id_comision}. */
export const obtenerComision: HandlerCompat = async (ctx) => {
  const encontrada = comisionPorId(ctx.params['id_comision'] ?? '');
  if (encontrada === undefined) throw noExisteComision(ctx.params['id_comision']);
  return OK(comisionJavaRespuesta(encontrada, true, true));
};

/** GET /comisiones/{id_comision}/docentes. */
export const docentesDeComision: HandlerCompat = async (ctx) => {
  const encontrada = comisionPorId(ctx.params['id_comision'] ?? '');
  if (encontrada === undefined) throw noExisteComision(ctx.params['id_comision']);
  return OK(comisionJavaRespuesta(encontrada, false, true)['docentes'] ?? []);
};

/** GET /oferta-cursos: oferta sintetica de comisiones. */
/** Sin paginar (ControladorCursosGuarani.ofertaCursos). inscripcion_vigente ausente => solo comisiones vigentes. */
export const ofertaCursos: HandlerCompat = async (ctx) => {
  const inscripcionVigente = ctx.query['inscripcion_vigente'];
  const vigentes = inscripcionVigente === undefined || inscripcionVigente === '1';
  return OK(COMISIONES_JAVA.filter((c) => c.vigente === vigentes).map(ofertaDeJava));
};
