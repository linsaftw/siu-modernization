import { assertAuthenticated } from '../../platform/auth/index.js';
import { AppError, cuerpoSpringDefault, errorToResponse } from '../../platform/http/errors.js';
import { diccionarioCompleto, camposDe } from './diccionario.js';
import { resolverIndicador, validarFiltros } from './dominio.js';
import { agregadosRetencion, consultarIndicador, exportarCsv } from './servicio.js';
import { codigoInstitucion } from './repositorio.js';
import { K_MINIMO_NORMATIVO } from './supresion.js';
export const TABLERO_PREFIJO = '/api/demo/v1/tablero';
const ROLES_LECTURA = ['ROLE_ANALISTA', 'ROLE_ADMIN'];
const PREFIJO_INSTITUCION = 'INSTITUCION_';
function exigirLectura(principal) {
    if (!principal.roles.some((rol) => ROLES_LECTURA.includes(rol))) {
        throw new AppError(403, 'PROHIBIDO', 'se requiere rol analista o administrador');
    }
}
/** Parametro de consulta simple: texto, ausente o null. Repetido (array) es solicitud invalida. */
function parametro(query, nombre) {
    const valor = query[nombre];
    if (valor === undefined || valor === null) {
        return null;
    }
    if (typeof valor !== 'string') {
        throw new AppError(400, 'SOLICITUD_INVALIDA', `el parametro ${nombre} debe aparecer una sola vez`);
    }
    return valor;
}
async function institucionDeSesion(db, principal) {
    const ids = principal.roles.filter((rol) => rol.startsWith(PREFIJO_INSTITUCION));
    const sinInstitucion = () => new AppError(403, 'PROHIBIDO', 'la sesion no tiene institucion asignada');
    if (ids.length !== 1) {
        throw sinInstitucion();
    }
    const idTexto = (ids[0] ?? '').slice(PREFIJO_INSTITUCION.length);
    if (!/^\d+$/.test(idTexto)) {
        throw sinInstitucion();
    }
    const codigo = await codigoInstitucion(db, Number(idTexto));
    if (codigo === null) {
        throw sinInstitucion();
    }
    return codigo;
}
/** Institucion efectiva: la de la sesion. Si el cliente envia otra, 403 sin datos de otra institucion. */
async function institucionEfectiva(db, solicitada, principal) {
    const propia = await institucionDeSesion(db, principal);
    if (solicitada !== null && solicitada !== propia) {
        throw new AppError(403, 'PROHIBIDO', 'la institucion solicitada no pertenece a la sesion');
    }
    return propia;
}
export default async function tableroPlugin(app, opciones) {
    const { db, principal } = opciones;
    const k = opciones.kAnonimato ?? K_MINIMO_NORMATIVO;
    const parametros = { db, k };
    function sesion(request) {
        const actual = principal(request);
        assertAuthenticated(actual);
        return actual;
    }
    app.setErrorHandler((error, request, reply) => {
        // El oraculo Java lanza ResponseStatusException: Spring responde su cuerpo por defecto
        // (timestamp, status, error, path) con application/json, sin el mensaje.
        const ruta = request.url.split('?')[0] ?? request.url;
        const respuesta = errorToResponse(error, { ruta });
        for (const [nombre, valor] of Object.entries(respuesta.headers)) {
            void reply.header(nombre, valor);
        }
        const cuerpo = respuesta.body !== undefined && respuesta.statusCode >= 400 && respuesta.statusCode < 500 && 'codigo' in respuesta.body
            ? cuerpoSpringDefault(respuesta.statusCode, ruta)
            : respuesta.body;
        return reply.code(respuesta.statusCode).type('application/json; charset=utf-8').send(cuerpo);
    });
    app.get(`${TABLERO_PREFIJO}/diccionario`, async (request) => {
        sesion(request);
        const indicador = parametro(request.query, 'indicador');
        const completo = diccionarioCompleto(k);
        if (indicador === null) {
            return completo;
        }
        const ind = resolverIndicador(indicador);
        return { ...completo, campos: camposDe(ind) };
    });
    app.get(`${TABLERO_PREFIJO}/agregados`, async (request) => {
        const actual = sesion(request);
        exigirLectura(actual);
        const query = request.query;
        const periodo = parametro(query, 'periodo');
        if (periodo === null) {
            throw new AppError(400, 'SOLICITUD_INVALIDA', 'periodo es obligatorio para agregados');
        }
        const institucion = await institucionEfectiva(db, parametro(query, 'institucion'), actual);
        // Solo acepta periodo y carrera (como el controlador Java): turno no se lee aqui.
        const filtros = validarFiltros('retencion', institucion, {
            institucion,
            periodo,
            carrera: parametro(query, 'carrera'),
            turno: null,
            cohorte: null,
        });
        const filas = await agregadosRetencion(parametros, filtros.institucion, periodo, filtros.carrera);
        return { filas };
    });
    app.get(`${TABLERO_PREFIJO}/:indicador`, async (request) => {
        const actual = sesion(request);
        exigirLectura(actual);
        const params = request.params;
        const ind = resolverIndicador(params.indicador);
        const query = request.query;
        const institucion = await institucionEfectiva(db, parametro(query, 'institucion'), actual);
        const filtros = validarFiltros(ind, institucion, {
            institucion,
            periodo: parametro(query, 'periodo'),
            carrera: parametro(query, 'carrera'),
            turno: parametro(query, 'turno'),
            cohorte: parametro(query, 'cohorte'),
        });
        return consultarIndicador(parametros, ind, filtros);
    });
    app.get(`${TABLERO_PREFIJO}/:indicador/export.csv`, async (request, reply) => {
        const actual = sesion(request);
        exigirLectura(actual);
        const params = request.params;
        const ind = resolverIndicador(params.indicador);
        const query = request.query;
        const institucion = await institucionEfectiva(db, parametro(query, 'institucion'), actual);
        const periodo = parametro(query, 'periodo');
        const filtros = validarFiltros(ind, institucion, {
            institucion,
            periodo,
            carrera: parametro(query, 'carrera'),
            turno: parametro(query, 'turno'),
            cohorte: parametro(query, 'cohorte'),
        });
        const csv = await exportarCsv(parametros, ind, filtros);
        const nombre = `tablero-${ind}-${institucion}-${periodo ?? 'todos'}.csv`;
        return reply
            .header('content-disposition', `attachment; filename="${nombre}"`)
            .type('text/csv; charset=utf-8')
            .send(csv);
    });
}
//# sourceMappingURL=index.js.map