import { assertAuthenticated } from '../../platform/auth/index.js';
import { errorToResponse } from '../../platform/http/errors.js';
import { consultaOrigen } from './adaptadores.js';
import { crearAdaptadorSintetico } from './sintetico.js';
import { FUENTES, TIPOS_POR_FUENTE, esFuente, esTipo } from './dominio.js';
import { InteropError, cuerpoError, cuerpoSpring, errorValidacionSpring, interopError } from './errores.js';
import { AgregadoService, IngestaService, MAX_REGISTROS_POR_LOTE, MINIMO_GRUPO_POR_DEFECTO, } from './servicio.js';
export const INTEROP_PREFIJO = '/api/demo/v1/interop';
const PATRON_INSTITUCION = /^[0-9]{4,8}$/;
const SEMILLA_POR_DEFECTO = 2027;
/** Validacion de forma (Bean Validation en Java): cuerpo por defecto de Spring. */
function invalida(detalle) {
    return errorValidacionSpring(detalle);
}
/** Path como lo reporta Spring: sin query string. */
function rutaSinQuery(url) {
    const corte = url.indexOf('?');
    return corte === -1 ? url : url.slice(0, corte);
}
function esObjeto(valor) {
    return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
function enteroEn(valor, min, max, nombre) {
    if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor < min || valor > max) {
        throw invalida(`${nombre} fuera de rango ${min}..${max}`);
    }
    return valor;
}
function textoNoVacio(valor, nombre) {
    if (typeof valor !== 'string' || valor.trim() === '') {
        throw invalida(`${nombre} es obligatorio`);
    }
    return valor;
}
function institucionValida(valor) {
    if (typeof valor !== 'string' || !PATRON_INSTITUCION.test(valor)) {
        throw invalida('institucion debe tener entre 4 y 8 digitos');
    }
    return valor;
}
/** Equivalente a FuenteOrigen.valueOf: codigo desconocido = 400. */
function fuenteDe(codigo) {
    // IllegalArgumentException en el controlador Java: cuerpo {error,detalle}, no validacion de Spring.
    if (!esFuente(codigo))
        throw interopError(400, 'entrada_invalida', `fuente desconocida: ${codigo}`);
    return codigo;
}
function parseId(valor) {
    if (!/^[0-9]{1,15}$/.test(valor))
        throw invalida('id debe ser un entero positivo');
    return Number(valor);
}
function respuestaLote(r) {
    return {
        status: r.yaRecibido ? 200 : 201,
        body: { yaRecibido: r.yaRecibido, lote: r.lote },
    };
}
function leerSinteticoRequest(cuerpo) {
    if (!esObjeto(cuerpo))
        throw invalida('cuerpo JSON invalido');
    const semilla = cuerpo.semilla;
    if (semilla !== undefined && semilla !== null && (typeof semilla !== 'number' || !Number.isSafeInteger(semilla))) {
        throw invalida('semilla debe ser entero');
    }
    return {
        fuente: textoNoVacio(cuerpo.fuente, 'fuente'),
        institucion: institucionValida(cuerpo.institucion),
        periodo: enteroEn(cuerpo.periodo, 2000, 2100, 'periodo'),
        cantidad: enteroEn(cuerpo.cantidad, 1, 5000, 'cantidad'),
        semilla: typeof semilla === 'number' ? semilla : null,
    };
}
function leerCargaRequest(cuerpo) {
    if (!esObjeto(cuerpo))
        throw invalida('cuerpo JSON invalido');
    const fuente = textoNoVacio(cuerpo.fuente, 'fuente');
    const institucion = institucionValida(cuerpo.institucion);
    const periodo = enteroEn(cuerpo.periodo, 2000, 2100, 'periodo');
    if (!Array.isArray(cuerpo.registros) || cuerpo.registros.length < 1 || cuerpo.registros.length > MAX_REGISTROS_POR_LOTE) {
        throw invalida(`registros debe tener entre 1 y ${MAX_REGISTROS_POR_LOTE} elementos`);
    }
    const fuenteOrigen = fuente;
    const registros = cuerpo.registros.map((d) => {
        if (!esObjeto(d))
            throw invalida('registro invalido');
        if (typeof d.tipo !== 'string' || !esTipo(d.tipo))
            throw invalida('tipo de registro invalido');
        const linea = enteroEn(d.linea, 1, 2_147_483_647, 'linea');
        if (!esObjeto(d.campos))
            throw invalida('campos es obligatorio');
        const campos = {};
        for (const [clave, valor] of Object.entries(d.campos)) {
            if (typeof valor !== 'string')
                throw invalida(`campo ${clave} debe ser texto`);
            campos[clave] = valor;
        }
        return { fuente: fuenteOrigen, tipo: d.tipo, linea, campos };
    });
    return { fuente, institucion, periodo, registros };
}
export default async function interopPlugin(app, opciones) {
    const { pool, principal } = opciones;
    const cargasManualesHabilitadas = opciones.cargasManualesHabilitadas ?? false;
    const ingesta = new IngestaService(pool, FUENTES.map((f) => crearAdaptadorSintetico(f)));
    const agregados = new AgregadoService(pool, opciones.minimoGrupo ?? MINIMO_GRUPO_POR_DEFECTO);
    app.addHook('preHandler', async (request) => {
        assertAuthenticated(principal(request));
    });
    app.setErrorHandler((error, request, reply) => {
        if (error instanceof InteropError) {
            const cuerpo = error.validacionSpring ? cuerpoSpring(error, rutaSinQuery(request.url)) : cuerpoError(error);
            return reply.code(error.statusCode).type('application/json; charset=utf-8').send(cuerpo);
        }
        // JSON mal formado o tipo no legible: Spring responde su cuerpo por defecto (HttpMessageNotReadable).
        if (typeof error === 'object' && error !== null && 'code' in error && String(error.code).startsWith('FST_ERR_CTP_')) {
            const spring = errorValidacionSpring('cuerpo no legible');
            return reply.code(400).type('application/json; charset=utf-8').send(cuerpoSpring(spring, rutaSinQuery(request.url)));
        }
        const respuesta = errorToResponse(error);
        for (const [nombre, valor] of Object.entries(respuesta.headers)) {
            void reply.header(nombre, valor);
        }
        return reply.code(respuesta.statusCode).type('application/json; charset=utf-8').send(respuesta.body);
    });
    app.get(`${INTEROP_PREFIJO}/fuentes`, async () => FUENTES.map((codigo) => ({
        codigo,
        tipos: [...TIPOS_POR_FUENTE[codigo]],
        conectorReal: 'DESHABILITADO',
    })));
    app.post(`${INTEROP_PREFIJO}/lotes/sinteticos`, async (request, reply) => {
        const req = leerSinteticoRequest(request.body);
        const fuente = fuenteDe(req.fuente);
        const consulta = consultaOrigen({
            institucion: req.institucion,
            periodo: req.periodo,
            cantidad: req.cantidad,
            semilla: req.semilla ?? SEMILLA_POR_DEFECTO,
        });
        const r = await ingesta.ingerirSintetico(fuente, consulta);
        const salida = respuestaLote(r);
        return reply.code(salida.status).send(salida.body);
    });
    /** Carga manual de registros de prueba. Deshabilitada por defecto. Valida el cuerpo antes del flag (como Spring). */
    app.post(`${INTEROP_PREFIJO}/lotes`, async (request, reply) => {
        const req = leerCargaRequest(request.body);
        if (!cargasManualesHabilitadas) {
            throw interopError(403, 'prohibido', 'carga manual deshabilitada por configuracion');
        }
        const fuente = fuenteDe(req.fuente);
        const r = await ingesta.ingerir(fuente, req.institucion, req.periodo, true, req.registros);
        const salida = respuestaLote(r);
        return reply.code(salida.status).send(salida.body);
    });
    app.get(`${INTEROP_PREFIJO}/lotes/:id`, async (request) => {
        const { id } = request.params;
        return ingesta.leerLote(parseId(id));
    });
    app.get(`${INTEROP_PREFIJO}/lotes/:id/quarantine`, async (request) => {
        const { id } = request.params;
        return ingesta.cuarentena(parseId(id));
    });
    app.post(`${INTEROP_PREFIJO}/lotes/:id/replay`, async (request) => {
        const { id } = request.params;
        return ingesta.reprocesar(parseId(id));
    });
    app.get(`${INTEROP_PREFIJO}/entidades/:id/linaje`, async (request) => {
        const { id } = request.params;
        return ingesta.leerEntidad(parseId(id));
    });
    app.get(`${INTEROP_PREFIJO}/agregados`, async (request) => {
        const query = request.query;
        const institucion = institucionValida(query.institucion);
        const periodo = enteroEn(Number(query.periodo), 2000, 2100, 'periodo');
        return agregados.resumen(institucion, periodo);
    });
}
//# sourceMappingURL=index.js.map