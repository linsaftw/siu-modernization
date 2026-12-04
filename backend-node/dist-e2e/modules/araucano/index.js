import { AraucanoError, CODIGOS_ERROR, validarInstitucionSolicitada, validarPeriodo, } from './dominio.js';
import { anioRuta, enteroQuery, idRuta, leerCuerpoCatalogo, leerCuerpoExportacion, textoQuery, } from './dtos.js';
import { ROLES_ESCRITURA, ROLES_LECTURA, exigirRol } from './sesion.js';
import { ServicioAraucano } from './servicio.js';
export const BASE_ARAUCANO = '/api/demo/v1/araucano';
const araucanoPlugin = async (app, opciones) => {
    const servicio = new ServicioAraucano(opciones.pool, {
        layoutProvisionalPermitido: opciones.layoutProvisionalPermitido ?? false,
        sinteticoHabilitado: opciones.sinteticoHabilitado ?? false,
    });
    app.setErrorHandler((error, request, reply) => {
        if (error instanceof AraucanoError) {
            // Sin sesion: Spring Security responde 401 sin cuerpo y sin Content-Type (como el oraculo).
            if (error.estado === 401 && error.respuesta().codigo === 'NO_AUTENTICADO') {
                return reply.code(401).send();
            }
            return enviarError(reply, error.estado, error.respuesta());
        }
        const estado = estadoFastify(error);
        if (estado !== undefined && estado >= 400 && estado < 500) {
            return enviarError(reply, 400, {
                codigo: 'ARAU-400-CUERPO',
                mensaje: 'El cuerpo de la solicitud no tiene el formato esperado.',
                accion: 'Enviar un JSON válido con los campos documentados en docs/node/routes.tsv.',
                errores: [],
            });
        }
        request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
        return enviarError(reply, 500, {
            codigo: 'INTERNAL_ERROR',
            mensaje: 'Error interno del servidor.',
            accion: 'Reintentar; si persiste, revisar los registros del servidor.',
            errores: [],
        });
    });
    /** Autorizacion de la ruta: sesion (401), rol (403) y tenant de la sesion (403). Devuelve el codigo de institucion. */
    async function tenant(request, escritura) {
        const sesion = opciones.resolveSesion(request);
        if (sesion === undefined) {
            throw new AraucanoError(401, 'NO_AUTENTICADO', 'Se requiere sesión autenticada.', 'Iniciar sesión con un usuario autorizado.');
        }
        exigirRol(sesion, escritura ? ROLES_ESCRITURA : ROLES_LECTURA);
        return servicio.codigoInstitucion(sesion);
    }
    app.get(`${BASE_ARAUCANO}/instituciones`, async (request) => {
        const q = request.query;
        const page = enteroQuery(q['page'], 0);
        const limit = enteroQuery(q['limit'], 20);
        const codigo = await tenant(request, false);
        return servicio.instituciones(codigo, page, limit);
    });
    app.put(`${BASE_ARAUCANO}/instituciones/:codigo`, async (request) => {
        const cuerpo = leerCuerpoCatalogo(request.body, 'activa');
        const codigo = await tenant(request, true);
        return servicio.guardarInstitucion(codigo, paramo(request, 'codigo'), cuerpo);
    });
    app.get(`${BASE_ARAUCANO}/titulos`, async (request) => {
        const q = request.query;
        const page = enteroQuery(q['page'], 0);
        const limit = enteroQuery(q['limit'], 20);
        const codigo = await tenant(request, false);
        return servicio.titulos(codigo, page, limit);
    });
    app.put(`${BASE_ARAUCANO}/titulos/:codigo`, async (request) => {
        const cuerpo = leerCuerpoCatalogo(request.body, 'activo');
        const codigo = await tenant(request, true);
        return servicio.guardarTitulo(codigo, paramo(request, 'codigo'), cuerpo);
    });
    app.post(`${BASE_ARAUCANO}/periodos/:anio/exportaciones`, async (request) => {
        const cuerpo = leerCuerpoExportacion(request.body);
        const anio = anioRuta(paramo(request, 'anio'));
        const codigo = await tenant(request, true);
        validarInstitucionSolicitada(codigo, cuerpo.institucion?.trim() || undefined);
        return servicio.exportar(codigo, validarPeriodo(anio).anio, cuerpo);
    });
    app.get(`${BASE_ARAUCANO}/exportaciones/:id`, async (request) => {
        const id = idRuta(paramo(request, 'id'));
        const codigo = await tenant(request, false);
        return servicio.consultarExportacion(codigo, id);
    });
    app.get(`${BASE_ARAUCANO}/exportaciones/:id/contenido`, async (request, reply) => {
        const id = idRuta(paramo(request, 'id'));
        const codigo = await tenant(request, false);
        const c = await servicio.contenido(codigo, id);
        void reply.header('content-disposition', `attachment; filename="${c.nombre}"`);
        return reply.code(200).type(`text/plain; charset=${c.codificacion}`).send(c.bytes);
    });
    app.post(`${BASE_ARAUCANO}/fuente-sintetica/:anio`, async (request) => {
        const q = request.query;
        const institucion = textoQuery(q['institucion'])?.trim() || undefined;
        const anio = anioRuta(paramo(request, 'anio'));
        const codigo = await tenant(request, true);
        validarInstitucionSolicitada(codigo, institucion);
        return servicio.sembrar(codigo, validarPeriodo(anio).anio);
    });
    app.delete(`${BASE_ARAUCANO}/fuente-sintetica/:anio`, async (request) => {
        const q = request.query;
        const confirmar = textoQuery(q['confirmar']);
        const institucion = textoQuery(q['institucion'])?.trim() || undefined;
        const anio = anioRuta(paramo(request, 'anio'));
        const codigo = await tenant(request, true);
        validarInstitucionSolicitada(codigo, institucion);
        return servicio.borrar(codigo, validarPeriodo(anio).anio, confirmar);
    });
};
export default araucanoPlugin;
// ---- utilidades ----
function paramo(request, nombre) {
    const params = request.params;
    const valor = params[nombre];
    if (valor === undefined) {
        throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_CODIGO, `Falta el parámetro ${nombre}`, 'Usar la ruta documentada en docs/node/routes.tsv.');
    }
    return valor;
}
function estadoFastify(error) {
    if (typeof error === 'object' && error !== null && 'statusCode' in error) {
        const estado = error.statusCode;
        return typeof estado === 'number' ? estado : undefined;
    }
    return undefined;
}
function enviarError(reply, estado, cuerpo) {
    return reply.code(estado).type('application/json').send(cuerpo);
}
// ---- dominio y DTOs ----
export { ARCHIVOS, CODIFICACIONES, CODIGOS_ERROR, LAYOUT_VERSION, MAX_DETALLES_ERROR, NUMEROS_ARCHIVO, RANGO_PERIODO, AraucanoError, buscarArchivo, caracteresNoRepresentables, errorValidacion, exigirLayoutAutorizado, solicitudInvalida, validarCodificacion, validarInstitucionSolicitada, validarPeriodo, } from './dominio.js';
export { ServicioAraucano } from './servicio.js';
//# sourceMappingURL=index.js.map