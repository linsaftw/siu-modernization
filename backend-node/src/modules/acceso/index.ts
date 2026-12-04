/**
 * Plugin Fastify de acceso, parte sesion (port de ControladorAcceso.java: csrf, iniciar, actual, cerrar).
 * Rutas bajo /api/demo/v1/acceso. Recuperacion, usuarios y analisis llegan en otra parte.
 *
 * Orden por peticion (como la cadena de Spring): sesion -> CSRF (solo metodos que mutan) -> rol/sesion.
 * Una sesion vencida se trata como anonima: sus rutas protegidas responden 401.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
import { AppError } from '../../platform/http/errors.js';
import type { ConnectablePool } from '../../platform/db/pool.js';
import type { ClaveHasher } from '../../platform/auth/clave.js';
import type { LimitadorTasa } from '../../platform/auth/limitador.js';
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
import { requerirAutenticado } from '../../platform/auth/rbac.js';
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
};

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
