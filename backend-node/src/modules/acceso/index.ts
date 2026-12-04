/**
 * Plugin Fastify de acceso, parte sesion (port de ControladorAcceso.java: csrf, iniciar, actual, cerrar).
 * Rutas bajo /api/demo/v1/acceso. Recuperacion, usuarios y analisis llegan en otra parte.
 *
 * Orden por peticion (como la cadena de Spring): sesion -> CSRF (solo metodos que mutan) -> rol/sesion.
 * Una sesion vencida se trata como anonima: sus rutas protegidas responden 401.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
import { AppError } from '../../platform/http/errors.js';
import { withTransaction, type ConnectablePool } from '../../platform/db/pool.js';
import * as repoAcceso from './repositorio.js';
import type { ClaveHasher } from './clave-hasher.js';
import type { LimitadorTasa } from './limitador-tasa.js';
import type { PrincipalAcceso } from '../../platform/auth/principal.js';
import {
  AlmacenSesiones,
  cabeceraSetCookieExpirada,
  cabeceraSetCookieSesion,
  leerCookie,
  NOMBRE_COOKIE_SESION,
  type RegistroSesion,
} from '../../platform/auth/sesion.js';
import { CABECERA_CSRF, tokenCsrfDe, verificarCsrf } from '../../platform/auth/csrf.js';
import { requerirAutenticado, requerirRol } from '../../platform/auth/rbac.js';
import { ServicioAcceso, type LimitesLogin } from './servicio.js';

export const BASE_ACCESO = '/api/demo/v1/acceso';

declare module 'fastify' {
  interface FastifyRequest {
    registroSesion: RegistroSesion | undefined;
    principal: PrincipalAcceso | undefined;
  }
}

export interface AccesoOpciones {
  readonly pool: ConnectablePool;
  readonly hasher: ClaveHasher;
  readonly limitador: LimitadorTasa;
  readonly almacen?: AlmacenSesiones;
  readonly limitesLogin?: LimitesLogin;
  /** Demo.acceso.cookie-segura: true por defecto. */
  readonly cookieSegura?: boolean;
}

export interface SesionDto {
  readonly usuario: string;
  readonly rol: string;
  readonly institucionId: number;
}

interface SolicitudLogin {
  readonly usuario: string;
  readonly clave: string;
}

const LIMITE_USUARIO = 64;
const LIMITE_CLAVE = 128;

const accesoPlugin: FastifyPluginAsync<AccesoOpciones> = async (app: FastifyInstance, opciones) => {
  const almacen = opciones.almacen ?? new AlmacenSesiones();
  const servicio = new ServicioAcceso(opciones.pool, opciones.hasher, opciones.limitador, opciones.limitesLogin);
  const segura = opciones.cookieSegura ?? true;

  app.decorateRequest('registroSesion', undefined);
  app.decorateRequest('principal', undefined);

  // Resuelve la sesion y valida CSRF antes de cualquier autorizacion de la ruta.
  app.addHook('onRequest', async (request: FastifyRequest) => {
    if (!esRutaAcceso(request.url)) {
      return;
    }
    const id = leerCookie(request.headers.cookie, NOMBRE_COOKIE_SESION);
    const registro = almacen.obtener(id);
    request.registroSesion = registro;
    request.principal = registro?.principal;
    verificarCsrf(request.method, request.headers[CABECERA_CSRF], registro);
  });

  app.get(`${BASE_ACCESO}/csrf`, async (request, reply) => {
    let registro = request.registroSesion;
    if (registro === undefined) {
      registro = almacen.crearAnonima();
      void reply.header('Set-Cookie', cabeceraSetCookieSesion(registro.id, segura));
    }
    return tokenCsrfDe(registro);
  });

  app.post(`${BASE_ACCESO}/sesiones`, async (request, reply) => {
    const cuerpo = validarLogin(request.body);
    const principal = await servicio.autenticar(cuerpo.usuario, cuerpo.clave, request.ip);

    // Session fixation: el identificador previo deja de autenticar; el token CSRF se conserva.
    const previa = request.registroSesion;
    const csrf = previa?.csrfToken ?? almacen.crearAnonima().csrfToken;
    const nueva = almacen.autenticar(previa?.id, principal, csrf);
    void reply.header('Set-Cookie', cabeceraSetCookieSesion(nueva.id, segura));
    return reply.code(200).send(sesionDto(principal));
  });

  app.get(`${BASE_ACCESO}/sesion`, async (request) => {
    return sesionDto(requerirAutenticado(request.principal));
  });

  app.delete(`${BASE_ACCESO}/sesiones`, async (request, reply) => {
    const principal = requerirAutenticado(request.principal);
    await servicio.cerrarSesion(principal);
    almacen.cerrar(request.registroSesion?.id);
    void reply.header('Set-Cookie', cabeceraSetCookieExpirada(segura));
    return reply.code(204).send();
  });

  // Solo ADMIN, y solo usuarios de su propia institucion (ConfiguracionAcceso: /usuarios/** hasRole ADMIN).
  app.get(`${BASE_ACCESO}/usuarios`, async (request) => {
    const principal = requerirRol(request.principal, ['ADMIN']);
    const filasUsuarios = await withTransaction(opciones.pool, (tx) =>
      repoAcceso.listarEnInstitucion(tx, principal.institucionId));
    return filasUsuarios.map(aUsuarioDto);
  });

  // Recurso ajeno a la institucion responde 404, igual que uno inexistente (T-01).
  app.get(`${BASE_ACCESO}/usuarios/:id`, async (request) => {
    const principal = requerirRol(request.principal, ['ADMIN']);
    const id = Number((request.params as { id: string }).id);
    const fila = Number.isSafeInteger(id)
      ? await withTransaction(opciones.pool, (tx) => repoAcceso.buscarEnInstitucion(tx, id, principal.institucionId))
      : undefined;
    if (fila === undefined) {
      throw new AppError(404, 'NO_ENCONTRADO', 'Recurso no encontrado.');
    }
    return aUsuarioDto(fila);
  });

  // ANALISTA o ADMIN: solo conteos agregados de la institucion, sin filas individuales.
  app.get(`${BASE_ACCESO}/analisis/resumen`, async (request) => {
    const principal = requerirRol(request.principal, ['ANALISTA', 'ADMIN']);
    return withTransaction(opciones.pool, (tx) => repoAcceso.contarPorRol(tx, principal.institucionId));
  });
};

function aUsuarioDto(f: repoAcceso.FilaResumenUsuario): UsuarioDto {
  return { id: f.id, usuario: f.usuario, nombreVisible: f.nombreVisible, rol: f.rol };
}

export interface UsuarioDto {
  readonly id: number;
  readonly usuario: string;
  readonly nombreVisible: string;
  readonly rol: string;
}

function esRutaAcceso(url: string): boolean {
  const ruta = url.split('?')[0] ?? '';
  return ruta === BASE_ACCESO || ruta.startsWith(`${BASE_ACCESO}/`);
}

function sesionDto(principal: PrincipalAcceso): SesionDto {
  return { usuario: principal.usuario, rol: principal.rol, institucionId: principal.institucionId };
}

/** Igual que @NotBlank + @Size de SolicitudLogin: un campo extra (p. ej. rol) se ignora. */
function validarLogin(cuerpo: unknown): SolicitudLogin {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', 'Solicitud invalida');
  }
  const r = cuerpo as Record<string, unknown>;
  const usuario = r['usuario'];
  const clave = r['clave'];
  if (!textoValido(usuario, LIMITE_USUARIO) || !textoValido(clave, LIMITE_CLAVE)) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', 'Solicitud invalida');
  }
  return { usuario, clave };
}

function textoValido(valor: unknown, maximo: number): valor is string {
  return typeof valor === 'string' && valor.trim() !== '' && valor.length <= maximo;
}

export { accesoPlugin };
