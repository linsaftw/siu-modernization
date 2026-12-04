import { CONTENT_TYPE_JSON, CONTENT_TYPE_PROBLEM, cuerpoPorDefecto, errorPorDefecto, PreinscripcionError, errorValidacion, conflictoDeIntegridad, noAutenticada, noEncontrada, problemaDe, } from './errores.js';
import { ServicioPreinscripcion } from './servicio.js';
import { ReglasCampos, pasoDesdeClave } from './reglas.js';
export const BASE_PREINSCRIPCION = '/api/demo/v1/preinscripcion/borradores';
const CODIGO = /^[A-Z0-9-]{2,20}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION_TEXTO = /^-?\d+$/;
const preinscripcionPlugin = async (app, opciones) => {
    const ahora = opciones.ahora ?? (() => new Date());
    const reglas = new ReglasCampos({ ahora });
    const servicio = new ServicioPreinscripcion(opciones.pool, reglas, ahora);
    app.setErrorHandler((error, request, reply) => {
        if (error instanceof PreinscripcionError) {
            return enviarProblema(reply, request, error);
        }
        if (isIntegridad(error)) {
            return enviarProblema(reply, request, conflictoDeIntegridad());
        }
        const estado = statusDeFastify(error);
        if (estado !== undefined && estado >= 400 && estado < 500) {
            return enviarProblema(reply, request, errorPorDefecto(estado));
        }
        request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
        return enviarProblema(reply, request, errorPorDefecto(500));
    });
    function titular(request) {
        const quien = opciones.resolveTitular(request);
        if (quien === undefined || quien.trim() === '') {
            throw noAutenticada();
        }
        return quien;
    }
    // POST: 201 al abrir un borrador nuevo; 200 si ya existia uno activo para el periodo y programa.
    app.post(BASE_PREINSCRIPCION, async (request, reply) => {
        const quien = titular(request);
        const cuerpo = validarCrear(request.body);
        const creacion = await servicio.crear(quien, cuerpo.periodo, cuerpo.programa);
        return reply.code(creacion.creado ? 201 : 200).type('application/json; charset=utf-8').send(creacion.borrador);
    });
    app.get(BASE_PREINSCRIPCION, async (request) => {
        return servicio.listar(titular(request));
    });
    // Reanudacion: campos, pasos pendientes y version para continuar donde quedo.
    app.get(`${BASE_PREINSCRIPCION}/:id`, async (request) => {
        const quien = titular(request);
        const id = parametroUuid(request);
        return servicio.obtener(quien, id);
    });
    // Autosave de un paso. 422 si algun valor tiene formato invalido (no se guarda); 409 si la version es vieja.
    app.put(`${BASE_PREINSCRIPCION}/:id/pasos/:paso`, async (request) => {
        const quien = titular(request);
        const id = parametroUuid(request);
        const cuerpo = validarActualizarPaso(request.body);
        const paso = pasoDesdeClave(request.params.paso);
        if (paso === undefined) {
            throw noEncontrada();
        }
        return servicio.guardarPaso(quien, id, paso, cuerpo.version, cuerpo.campos);
    });
    app.post(`${BASE_PREINSCRIPCION}/:id/enviar`, async (request) => {
        const quien = titular(request);
        const id = parametroUuid(request);
        const cuerpo = validarEnviar(request.body);
        return servicio.enviar(quien, id, cuerpo.version);
    });
    app.get(`${BASE_PREINSCRIPCION}/:id/confirmacion`, async (request) => {
        const quien = titular(request);
        const id = parametroUuid(request);
        return servicio.obtenerConfirmacion(quien, id);
    });
};
export default preinscripcionPlugin;
// ---- validacion de cuerpo y path ----
function esObjeto(valor) {
    return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
/** @NotBlank + @Pattern(^[A-Z0-9-]{2,20}$) sobre periodo y programa. */
function validarCrear(body) {
    if (!esObjeto(body)) {
        throw errorValidacion();
    }
    const { periodo, programa } = body;
    if (!codigoValido(periodo) || !codigoValido(programa)) {
        throw errorValidacion();
    }
    return { periodo, programa };
}
function codigoValido(valor) {
    return typeof valor === 'string' && valor.trim() !== '' && CODIGO.test(valor);
}
/** @NotNull Long version: entero (o texto entero, como Jackson). @NotNull Map campos. */
function validarActualizarPaso(body) {
    if (!esObjeto(body)) {
        throw errorValidacion();
    }
    return { version: versionValida(body['version']), campos: camposValidos(body['campos']) };
}
function validarEnviar(body) {
    if (!esObjeto(body)) {
        throw errorValidacion();
    }
    return { version: versionValida(body['version']) };
}
function versionValida(valor) {
    if (typeof valor === 'number' && Number.isSafeInteger(valor)) {
        return valor;
    }
    if (typeof valor === 'string' && VERSION_TEXTO.test(valor) && Number.isSafeInteger(Number(valor))) {
        return Number(valor);
    }
    throw errorValidacion();
}
function camposValidos(valor) {
    if (!esObjeto(valor)) {
        throw errorValidacion();
    }
    return valor;
}
function validarIdUuid(id) {
    if (!UUID.test(id)) {
        throw errorValidacion();
    }
    return id;
}
function parametroUuid(request) {
    const { id } = request.params;
    return validarIdUuid(id);
}
// ---- errores ----
function isIntegridad(error) {
    if (typeof error !== 'object' || error === null || !('code' in error)) {
        return false;
    }
    const codigo = error.code;
    return typeof codigo === 'string' && codigo.startsWith('23');
}
function statusDeFastify(error) {
    if (typeof error === 'object' && error !== null && 'statusCode' in error) {
        const valor = error.statusCode;
        return typeof valor === 'number' ? valor : undefined;
    }
    return undefined;
}
function enviarProblema(reply, request, error) {
    const path = request.url.split('?')[0] ?? request.url;
    if (error.porDefecto) {
        // Spring responde application/json sin charset: se envia el texto con la cabecera exacta.
        return reply.code(error.estado).header('content-type', CONTENT_TYPE_JSON).send(Buffer.from(JSON.stringify(cuerpoPorDefecto(error, path))));
    }
    return reply.code(error.estado).type(CONTENT_TYPE_PROBLEM).send(problemaDe(error, path));
}
//# sourceMappingURL=index.js.map