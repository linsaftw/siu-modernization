import { assertAuthenticated } from '../../platform/auth/index.js';
import { AppError, cuerpoSpringDefault, errorToResponse } from '../../platform/http/errors.js';
import { UnidadTrabajoTicketsPg } from './repositorio.js';
import { ServicioTickets } from './servicio.js';
import { validarDecision, validarEstadoEsperado, validarId, validarTicket } from './dtos.js';
export const BASE_TICKETS = '/api/demo/v1/tickets/runs';
export const ROL_MANTENEDOR = 'ROLE_MAINTAINER';
const ticketsPlugin = async (app, opciones) => {
    const servicio = opciones.servicio ?? new ServicioTickets(new UnidadTrabajoTicketsPg(opciones.pool));
    app.setErrorHandler((error, request, reply) => {
        const ruta = request.url.split('?')[0] ?? request.url;
        if (error instanceof AppError) {
            return enviarError(reply, error, ruta);
        }
        const estado = estadoDeFastify(error);
        if (estado !== undefined && estado >= 400 && estado < 500) {
            return enviarError(reply, new AppError(400, 'SOLICITUD_INVALIDA', 'Solicitud invalida'), ruta);
        }
        request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
        return enviarError(reply, undefined, ruta);
    });
    function principal(request) {
        const sesion = opciones.resolveSesion(request);
        assertAuthenticated(sesion);
        return sesion;
    }
    app.post(BASE_TICKETS, async (request, reply) => {
        principal(request);
        const solicitud = validarTicket(request.body);
        const resultado = await servicio.crear(solicitud);
        return reply.code(resultado.created ? 201 : 200).send(resultado.view);
    });
    app.get(`${BASE_TICKETS}/:id`, async (request) => {
        principal(request);
        const id = validarId(paramo(request, 'id'));
        return servicio.ver(id);
    });
    app.post(`${BASE_TICKETS}/:id/stages/next`, async (request) => {
        principal(request);
        const id = validarId(paramo(request, 'id'));
        const q = request.query;
        const esperado = validarEstadoEsperado(q['expectedStatus']);
        return esperado === undefined ? servicio.avanzar(id) : servicio.avanzar(id, esperado);
    });
    app.post(`${BASE_TICKETS}/:id/stages/run`, async (request) => {
        principal(request);
        const id = validarId(paramo(request, 'id'));
        return servicio.ejecutarHastaRevision(id);
    });
    app.post(`${BASE_TICKETS}/:id/decision`, async (request) => {
        const sesion = principal(request);
        // Java vincula el id y el cuerpo (400) antes de ejecutar el metodo que chequea el rol (403).
        const id = validarId(paramo(request, 'id'));
        const cuerpo = validarDecision(request.body);
        if (!sesion.roles.includes(ROL_MANTENEDOR)) {
            throw new AppError(403, 'PROHIBIDO', 'requiere rol de mantenedor');
        }
        return servicio.decidir(id, cuerpo.decision, sesion.subject, cuerpo.note);
    });
};
export default ticketsPlugin;
// ---- utilidades ----
function paramo(request, nombre) {
    const params = request.params;
    const valor = params[nombre];
    if (valor === undefined) {
        throw new AppError(400, 'SOLICITUD_INVALIDA', 'Solicitud invalida');
    }
    return valor;
}
function estadoDeFastify(error) {
    if (typeof error === 'object' && error !== null && 'statusCode' in error) {
        const estado = error.statusCode;
        return typeof estado === 'number' ? estado : undefined;
    }
    return undefined;
}
function enviarError(reply, error, ruta) {
    // Spring Boot (BasicErrorController) responde 400 con timestamp, status, error y path.
    if (error instanceof AppError && error.statusCode === 400 && error.codigo === 'SOLICITUD_INVALIDA') {
        return reply.code(400).send(cuerpoSpringDefault(400, ruta));
    }
    const respuesta = errorToResponse(error);
    return reply.code(respuesta.statusCode).headers(respuesta.headers).send(respuesta.body);
}
//# sourceMappingURL=index.js.map