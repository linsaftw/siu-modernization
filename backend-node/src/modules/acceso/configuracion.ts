/**
 * Seguridad del modulo acceso (port de ConfiguracionAcceso.java).
 *
 * Traduce la cadena Spring SecurityFilterChain(@Order 1) a una tabla de reglas evaluada en orden
 * (la primera coincidencia gana, como requestMatchers). Denegacion por defecto:
 *   - sin sesion          -> 401 (HttpStatusEntryPoint)
 *   - sesion sin permiso  -> 403 (accesoAccessDeniedHandler: sin cuerpo, sin sendError)
 * Sesion expirada -> 401 (expiredSessionStrategy). CSRF invalido -> 403.
 * La cookie de sesion: HttpOnly, SameSite=Strict, Secure configurable.
 */
import type { PrincipalAcceso, Rol } from './tipos.js';
import type { AccesoProperties } from './propiedades.js';

export const BASE_ACCESO = '/api/demo/v1/acceso';
export const BASE_INSCRIPCION = '/api/demo/v1/inscripcion';

export type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type Requisito =
  | { readonly tipo: 'publica' }
  | { readonly tipo: 'autenticada' }
  | { readonly tipo: 'roles'; readonly roles: readonly Rol[] };

interface ReglaRuta {
  readonly metodo: Metodo | '*';
  /** Coincide con la ruta exacta o con sus descendientes (equivale a `/ruta/**` de Spring). */
  readonly ruta: string;
  readonly requisito: Requisito;
}

const PUBLICA: Requisito = { tipo: 'publica' };
const AUTENTICADA: Requisito = { tipo: 'autenticada' };

/** Orden identico a accesoSecurityFilterChain de Java. */
export const REGLAS_ACCESO: readonly ReglaRuta[] = [
  { metodo: 'GET', ruta: `${BASE_ACCESO}/csrf`, requisito: PUBLICA },
  { metodo: 'POST', ruta: `${BASE_ACCESO}/sesiones`, requisito: PUBLICA },
  { metodo: 'POST', ruta: `${BASE_ACCESO}/recuperaciones`, requisito: PUBLICA },
  { metodo: 'POST', ruta: `${BASE_ACCESO}/recuperaciones/confirmaciones`, requisito: PUBLICA },
  { metodo: '*', ruta: `${BASE_ACCESO}/sesion`, requisito: AUTENTICADA },
  { metodo: '*', ruta: `${BASE_ACCESO}/sesiones`, requisito: AUTENTICADA },
  { metodo: '*', ruta: `${BASE_ACCESO}/usuarios`, requisito: { tipo: 'roles', roles: ['ADMIN'] } },
  { metodo: '*', ruta: `${BASE_ACCESO}/analisis`, requisito: { tipo: 'roles', roles: ['ANALISTA', 'ADMIN'] } },
  // Inscripcion: sin sesion 401; rol no alumno lo resuelve el controlador con 403.
  { metodo: '*', ruta: BASE_INSCRIPCION, requisito: AUTENTICADA },
];

export type DecisionAcceso =
  | { readonly tipo: 'fuera_de_cadena' }
  | { readonly tipo: 'permitida' }
  | { readonly tipo: 'no_autenticado'; readonly status: 401 }
  | { readonly tipo: 'prohibido'; readonly status: 403 };

export function estaEnCadenaAcceso(ruta: string): boolean {
  return ruta === BASE_ACCESO || ruta.startsWith(`${BASE_ACCESO}/`)
    || ruta === BASE_INSCRIPCION || ruta.startsWith(`${BASE_INSCRIPCION}/`);
}

function coincide(regla: ReglaRuta, metodo: Metodo, ruta: string): boolean {
  if (regla.metodo !== '*' && regla.metodo !== metodo) {
    return false;
  }
  return ruta === regla.ruta || ruta.startsWith(`${regla.ruta}/`);
}

/**
 * Decide el acceso de una peticion. `principal` es undefined si no hay sesion valida.
 * CSRF se verifica aparte (en el plugin HTTP) y su fallo responde 403.
 */
export function decidirAcceso(
  metodo: Metodo,
  ruta: string,
  principal: PrincipalAcceso | undefined,
): DecisionAcceso {
  if (!estaEnCadenaAcceso(ruta)) {
    return { tipo: 'fuera_de_cadena' };
  }
  const regla = REGLAS_ACCESO.find((r) => coincide(r, metodo, ruta));
  if (regla === undefined) {
    // denyAll: anonimo 401, autenticado 403.
    return principal === undefined ? { tipo: 'no_autenticado', status: 401 } : { tipo: 'prohibido', status: 403 };
  }
  const req = regla.requisito;
  if (req.tipo === 'publica') {
    return { tipo: 'permitida' };
  }
  if (principal === undefined) {
    return { tipo: 'no_autenticado', status: 401 };
  }
  if (req.tipo === 'autenticada') {
    return { tipo: 'permitida' };
  }
  return req.roles.includes(principal.rol) ? { tipo: 'permitida' } : { tipo: 'prohibido', status: 403 };
}

export interface OpcionesCookieSesion {
  readonly httpOnly: true;
  readonly secure: boolean;
  readonly sameSite: 'Strict';
  readonly path: '/';
}

/** Cookie de sesion: HttpOnly, SameSite=Strict, Secure segun configuracion (cookieSegura). */
export function cookieDeSesion(props: Pick<AccesoProperties, 'cookieSegura'>): OpcionesCookieSesion {
  return { httpOnly: true, secure: props.cookieSegura, sameSite: 'Strict', path: '/' };
}
