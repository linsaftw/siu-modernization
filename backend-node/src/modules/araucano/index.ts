/**
 * Modulo araucano (Slot 14) del backend Node. Plugin Fastify con las 9 rutas de
 * /api/demo/v1/araucano que define AraucanoController.java (ver docs/node/routes.tsv), persistencia pg
 * sobre las tablas de las migraciones V600-V602, fuente sintetica y validacion de exportacion.
 *
 * Registro: `app.register(araucanoPlugin, { pool, resolveSesion })`. No se registra desde main.ts
 * (fuera de ownership). Las banderas `layoutProvisionalPermitido` y `sinteticoHabilitado` son false por
 * defecto, igual que las propiedades araucano.export.permitir-layout-provisional y araucano.sintetico.habilitado.
 *
 * Orden de chequeos por ruta, igual que Java: 1) cuerpo, 2) autorizacion (401 sesion, 403 rol),
 * 3) tenant de la sesion (403), 4) institucion solicitada (403), 5) reglas del servicio.
 *
 * Exporta dominio puro, DTOs y el plugin. Ver docs/node/test-map-araucano.md para la correspondencia
 * Java -> Vitest y los GAPS explicitos.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ConnectablePool } from '../../platform/db/pool.js';
import {
  AraucanoError,
  CODIGOS_ERROR,
  validarInstitucionSolicitada,
  validarPeriodo,
} from './dominio.js';
import {
  anioRuta,
  enteroQuery,
  idRuta,
  leerCuerpoCatalogo,
  leerCuerpoExportacion,
  textoQuery,
} from './dtos.js';
import { ROLES_ESCRITURA, ROLES_LECTURA, exigirRol, type SesionAraucano } from './sesion.js';
import { ServicioAraucano } from './servicio.js';

export const BASE_ARAUCANO = '/api/demo/v1/araucano';

export interface AraucanoOpciones {
  readonly pool: ConnectablePool;
  /** Datos de la sesion (usuario, id de institucion, roles) o undefined si no hay sesion. */
  readonly resolveSesion: (request: FastifyRequest) => SesionAraucano | undefined;
  readonly layoutProvisionalPermitido?: boolean;
  readonly sinteticoHabilitado?: boolean;
}

const araucanoPlugin: FastifyPluginAsync<AraucanoOpciones> = async (app: FastifyInstance, opciones) => {
  const servicio = new ServicioAraucano(opciones.pool, {
    layoutProvisionalPermitido: opciones.layoutProvisionalPermitido ?? false,
    sinteticoHabilitado: opciones.sinteticoHabilitado ?? false,
  });

  app.setErrorHandler((error: unknown, request, reply) => {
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
    request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');    return enviarError(reply, 500, {
      codigo: 'INTERNAL_ERROR',
      mensaje: 'Error interno del servidor.',
      accion: 'Reintentar; si persiste, revisar los registros del servidor.',
      errores: [],
    });
  });

  /** Autorizacion de la ruta: sesion (401), rol (403) y tenant de la sesion (403). Devuelve el codigo de institucion. */
  async function tenant(request: FastifyRequest, escritura: boolean): Promise<string> {
    const sesion = opciones.resolveSesion(request);
    if (sesion === undefined) {
      throw new AraucanoError(401, 'NO_AUTENTICADO', 'Se requiere sesión autenticada.',
        'Iniciar sesión con un usuario autorizado.');
    }
    exigirRol(sesion, escritura ? ROLES_ESCRITURA : ROLES_LECTURA);
    return servicio.codigoInstitucion(sesion);
  }

  app.get(`${BASE_ARAUCANO}/instituciones`, async (request) => {
    const q = request.query as Record<string, unknown>;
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
    const q = request.query as Record<string, unknown>;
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
    const q = request.query as Record<string, unknown>;
    const institucion = textoQuery(q['institucion'])?.trim() || undefined;
    const anio = anioRuta(paramo(request, 'anio'));
    const codigo = await tenant(request, true);
    validarInstitucionSolicitada(codigo, institucion);
    return servicio.sembrar(codigo, validarPeriodo(anio).anio);
  });

  app.delete(`${BASE_ARAUCANO}/fuente-sintetica/:anio`, async (request) => {
    const q = request.query as Record<string, unknown>;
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

function paramo(request: FastifyRequest, nombre: string): string {
  const params = request.params as Record<string, string | undefined>;
  const valor = params[nombre];
  if (valor === undefined) {
    throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_CODIGO, `Falta el parámetro ${nombre}`,
      'Usar la ruta documentada en docs/node/routes.tsv.');
  }
  return valor;
}

function estadoFastify(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const estado = (error as { statusCode?: unknown }).statusCode;
    return typeof estado === 'number' ? estado : undefined;
  }
  return undefined;
}

function enviarError(reply: FastifyReply, estado: number, cuerpo: unknown): FastifyReply {
  return reply.code(estado).type('application/json').send(cuerpo);
}

// ---- dominio y DTOs ----

export {
  ARCHIVOS,
  CODIFICACIONES,
  CODIGOS_ERROR,
  LAYOUT_VERSION,
  MAX_DETALLES_ERROR,
  NUMEROS_ARCHIVO,
  RANGO_PERIODO,
  AraucanoError,
  buscarArchivo,
  caracteresNoRepresentables,
  errorValidacion,
  exigirLayoutAutorizado,
  solicitudInvalida,
  validarCodificacion,
  validarInstitucionSolicitada,
  validarPeriodo,
} from './dominio.js';
export type {
  Codificacion,
  CodigoError,
  DefinicionArchivo,
  DetalleError,
  RespuestaError,
  VentanaPeriodo,
} from './dominio.js';

export type {
  BorradoAraucano,
  ExportacionAraucano,
  ExportacionSolicitud,
  InstitucionAraucano,
  PaginaAraucano,
  SinteticoResultado,
  TituloAraucano,
} from './tipos.js';
export type { SesionAraucano } from './sesion.js';
export { ServicioAraucano } from './servicio.js';
