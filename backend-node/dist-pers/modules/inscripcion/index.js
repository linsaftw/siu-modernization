import { CONTENT_TYPE_JSON, CONTENT_TYPE_PROBLEM, InscripcionError, cabecerasDe, cuerpoPorDefecto, errorPorDefecto, errorValidacion, problemaDe, } from './errores.js';
import { ServicioInscripcion } from './servicio.js';
import { formatoIsoInstant } from './recibo.js';
export const BASE_INSCRIPCION = '/api/demo/v1/inscripcion';
const CLAVE_IDEMPOTENCIA = /^[A-Za-z0-9._:-]{1,128}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENTERO = /^-?\d+$/;
const TAMANO_MAXIMO = 100;
const PAGINA_MAXIMA = 10_000;
/** Igual que Java: el valor se recorta; vacio o solo blancos equivale a ausente. */
function opcional(valor) {
    if (valor === undefined) {
        return undefined;
    }
    const recortado = valor.trim();
    return recortado === '' ? undefined : recortado;
}
const inscripcionPlugin = async (app, opciones) => {
    const servicio = new ServicioInscripcion(opciones.pool);
    app.setErrorHandler((error, request, reply) => {
        if (error instanceof InscripcionError) {
            return enviarProblema(reply, request, error);
        }
        const estado = statusDeFastify(error);
        if (estado !== undefined && estado >= 400 && estado < 500) {
            return enviarProblema(reply, request, errorPorDefecto(estado));
        }
        request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
        return enviarProblema(reply, request, errorPorDefecto(500));
    });
    function identidad(request) {
        const quien = opciones.resolveIdentidad(request);
        if (quien === undefined) {
            throw new InscripcionError(401, 'sin_identidad_alumno', 'La sesion no corresponde a un alumno autenticado.');
        }
        return quien;
    }
    app.get(`${BASE_INSCRIPCION}/ofertas`, async (request) => {
        const quien = identidad(request);
        const q = request.query;
        const pagina = parametroEntero(q['page'], 0, 'page');
        const tamano = parametroEntero(q['size'], 20, 'size');
        validarPagina(pagina);
        validarTamano(tamano);
        const filas = await servicio.ofertas(quien, opcional(textoOpt(q['carreraId'])), pagina, tamano);
        return filas.map(ofertaDto);
    });
    app.post(`${BASE_INSCRIPCION}/solicitudes`, async (request, reply) => {
        const cuerpo = validarCuerpoInscripcion(request.body);
        const quien = identidad(request);
        const clave = request.headers['idempotency-key'];
        if (typeof clave !== 'string' || !CLAVE_IDEMPOTENCIA.test(clave)) {
            throw new InscripcionError(400, 'idempotency_key_invalida', "Idempotency-Key es obligatorio: 1 a 128 caracteres A-Z, a-z, 0-9, '.', '_', ':', '-'.");
        }
        const resultado = await servicio.inscribir(quien, cuerpo.ofertaId, cuerpo.carreraId, clave);
        if (resultado.reproducido) {
            void reply.header('Idempotent-Replayed', 'true');
        }
        if (resultado.solicitudId !== null) {
            void reply.header('Location', `${BASE_INSCRIPCION}/solicitudes/${resultado.solicitudId}`);
        }
        return reply.code(resultado.httpStatus).type('application/json; charset=utf-8').send(inscripcionDto(resultado));
    });
    app.get(`${BASE_INSCRIPCION}/solicitudes`, async (request) => {
        const quien = identidad(request);
        const q = request.query;
        const pagina = parametroEntero(q['page'], 0, 'page');
        const tamano = parametroEntero(q['size'], 20, 'size');
        validarPagina(pagina);
        validarTamano(tamano);
        const filas = await servicio.historial(quien, pagina, tamano);
        return filas.map(solicitudDto);
    });
    app.post(`${BASE_INSCRIPCION}/solicitudes/:id/cancelacion`, async (request) => {
        const id = parametroUuid(request);
        const s = await servicio.cancelar(identidad(request), id);
        return solicitudDto(s);
    });
    app.post(`${BASE_INSCRIPCION}/solicitudes/:id/reactivacion`, async (request) => {
        const id = parametroUuid(request);
        const s = await servicio.reactivar(identidad(request), id);
        return solicitudDto(s);
    });
    app.get(`${BASE_INSCRIPCION}/solicitudes/:id/recibos`, async (request) => {
        const id = parametroUuid(request);
        const filas = await servicio.recibos(identidad(request), id);
        return filas.map(reciboDto);
    });
    app.get(`${BASE_INSCRIPCION}/lista-espera`, async (request) => {
        const vistas = await servicio.listaDeEspera(identidad(request));
        return vistas.map((e) => ({ id: e.id, ofertaId: e.ofertaId, estado: e.estado, posicion: e.posicion }));
    });
    app.delete(`${BASE_INSCRIPCION}/lista-espera/:id`, async (request, reply) => {
        const params = request.params;
        if (!ENTERO.test(params.id)) {
            throw errorValidacion();
        }
        await servicio.bajaDeListaEspera(identidad(request), Number(params.id));
        return reply.code(204).send();
    });
};
export default inscripcionPlugin;
// ---- validacion y mapeo ----
function validarCuerpoInscripcion(body) {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw errorValidacion();
    }
    const { ofertaId, carreraId } = body;
    // @NotBlank @Size(max = 64) sobre el valor crudo; carreraId @Size(max = 32) opcional.
    if (typeof ofertaId !== 'string' || ofertaId.trim() === '' || ofertaId.length > 64) {
        throw errorValidacion();
    }
    if (carreraId !== undefined && carreraId !== null && (typeof carreraId !== 'string' || carreraId.length > 32)) {
        throw errorValidacion();
    }
    return {
        ofertaId: ofertaId.trim(),
        carreraId: opcional(typeof carreraId === 'string' ? carreraId : undefined),
    };
}
function parametroEntero(valor, porDefecto, _nombre) {
    if (valor === undefined) {
        return porDefecto;
    }
    if (typeof valor !== 'string' || !ENTERO.test(valor)) {
        throw errorValidacion();
    }
    const numero = Number(valor);
    if (!Number.isSafeInteger(numero)) {
        throw errorValidacion();
    }
    return numero;
}
function textoOpt(valor) {
    return typeof valor === 'string' ? valor : undefined;
}
function validarPagina(pagina) {
    if (pagina < 0 || pagina > PAGINA_MAXIMA) {
        throw new InscripcionError(400, 'pagina_invalida', `page debe estar entre 0 y ${PAGINA_MAXIMA}.`);
    }
}
function validarTamano(tamano) {
    if (tamano < 1 || tamano > TAMANO_MAXIMO) {
        throw new InscripcionError(400, 'tamano_pagina_invalido', `size debe estar entre 1 y ${TAMANO_MAXIMO}.`);
    }
}
function parametroUuid(request) {
    const { id } = request.params;
    if (!UUID.test(id)) {
        throw errorValidacion();
    }
    return id;
}
function statusDeFastify(error) {
    if (typeof error === 'object' && error !== null && 'statusCode' in error) {
        const valor = error.statusCode;
        return typeof valor === 'number' ? valor : undefined;
    }
    return undefined;
}
function enviarProblema(reply, request, error) {
    for (const [nombre, valor] of Object.entries(cabecerasDe(error))) {
        void reply.header(nombre, valor);
    }
    const path = request.url.split('?')[0] ?? request.url;
    if (error.porDefecto) {
        // Spring responde application/json sin charset: se envia el texto con la cabecera exacta.
        return reply.code(error.estado).header('content-type', CONTENT_TYPE_JSON).send(Buffer.from(JSON.stringify(cuerpoPorDefecto(error, path))));
    }
    return reply.code(error.estado).type(CONTENT_TYPE_PROBLEM).send(problemaDe(error, path));
}
function inscripcionDto(r) {
    return {
        estado: r.estado,
        ofertaId: r.ofertaId,
        solicitudId: r.solicitudId,
        esperaId: r.esperaId,
        posicionEspera: r.posicionEspera,
        reproducida: r.reproducido,
        numeroRecibo: r.numeroRecibo,
    };
}
function solicitudDto(s) {
    return {
        id: s.id,
        ofertaId: s.ofertaId,
        estado: s.estado,
        origen: s.origen,
        creadaAt: formatoIsoInstant(s.creadaAt),
        canceladaAt: s.canceladaAt === null ? null : formatoIsoInstant(s.canceladaAt),
    };
}
function reciboDto(r) {
    return {
        id: r.id,
        numeroRecibo: r.numeroRecibo,
        solicitudId: r.solicitudId,
        tipo: r.tipo,
        emitidoAt: formatoIsoInstant(r.eventoAt),
        contenido: r.contenido,
        sha256: r.sha256,
    };
}
function ofertaDto(o) {
    return {
        ofertaId: o.ofertaId,
        codigo: o.codigo,
        nombre: o.nombre,
        carreraId: o.carreraId,
        cupoTotal: o.cupoTotal,
        lugaresLibres: o.cupoTotal - o.cupoOcupado,
        abierta: o.abierta,
        bajaHasta: o.bajaHasta === null ? null : formatoIsoInstant(o.bajaHasta),
    };
}
//# sourceMappingURL=index.js.map