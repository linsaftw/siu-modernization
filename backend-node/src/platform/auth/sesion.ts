/**
 * Sesiones de acceso (port de HttpSession + SessionRegistry de Spring, ConfiguracionAcceso.java).
 *
 * - Cookie JSESSIONID: HttpOnly, SameSite=Strict, Secure configurable (demo.acceso.cookie-segura).
 * - Vencimiento por inactividad (por defecto 30 min, como Spring Boot). Una sesion vencida no
 *   autentica: el llamador recibe 401, no 200 (lecciones: d70d7e5).
 * - Session fixation: el login emite un identificador nuevo y el anterior deja de existir.
 * - Almacen en memoria de un proceso. Con varias instancias hace falta un almacen compartido.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import type { PrincipalAcceso } from './principal.js';

export const NOMBRE_COOKIE_SESION = 'JSESSIONID';
export const VIGENCIA_SESION_POR_DEFECTO_MS = 30 * 60 * 1000;

export interface RegistroSesion {
  readonly id: string;
  /** Token CSRF de la sesion (se conserva al rotar el identificador, como Spring). */
  readonly csrfToken: string;
  readonly principal: PrincipalAcceso | undefined;
  ultimoAcceso: number;
}

export interface OpcionesAlmacenSesiones {
  readonly vigenciaMs?: number;
  readonly ahora?: () => number;
}

export class AlmacenSesiones {
  private readonly porId = new Map<string, RegistroSesion>();
  private readonly vigenciaMs: number;
  private readonly ahora: () => number;

  constructor(opciones: OpcionesAlmacenSesiones = {}) {
    this.vigenciaMs = opciones.vigenciaMs ?? VIGENCIA_SESION_POR_DEFECTO_MS;
    this.ahora = opciones.ahora ?? Date.now;
  }

  /** Sesion anonima (la que crea GET /csrf). */
  crearAnonima(): RegistroSesion {
    return this.nueva(undefined, randomUUID());
  }

  /** Devuelve la sesion vigente o undefined si no existe o vencio por inactividad. */
  obtener(id: string | undefined): RegistroSesion | undefined {
    if (id === undefined || id === '') {
      return undefined;
    }
    const registro = this.porId.get(id);
    if (registro === undefined) {
      return undefined;
    }
    const ahora = this.ahora();
    if (ahora - registro.ultimoAcceso > this.vigenciaMs) {
      this.porId.delete(id);
      return undefined;
    }
    registro.ultimoAcceso = ahora;
    return registro;
  }

  /** Login: invalida el identificador previo (fixation) y emite una sesion autenticada nueva. */
  autenticar(idPrevio: string | undefined, principal: PrincipalAcceso, csrfToken: string): RegistroSesion {
    if (idPrevio !== undefined) {
      this.porId.delete(idPrevio);
    }
    return this.nueva(principal, csrfToken);
  }

  /** Cierra todas las sesiones autenticadas de un usuario (reseteo de clave: Spring SessionRegistry.expireNow). */
  cerrarDeUsuario(usuarioId: number, institucionId: number): number {
    let cerradas = 0;
    for (const [id, registro] of this.porId) {
      if (registro.principal?.id === usuarioId && registro.principal.institucionId === institucionId) {
        this.porId.delete(id);
        cerradas += 1;
      }
    }
    return cerradas;
  }

  cerrar(id: string | undefined): void {
    if (id !== undefined) {
      this.porId.delete(id);
    }
  }

  private nueva(principal: PrincipalAcceso | undefined, csrfToken: string): RegistroSesion {
    this.barrer();
    const id = randomBytes(32).toString('base64url');
    const registro: RegistroSesion = { id, csrfToken, principal, ultimoAcceso: this.ahora() };
    this.porId.set(id, registro);
    return registro;
  }

  private barrer(): void {
    const ahora = this.ahora();
    for (const [id, registro] of this.porId) {
      if (ahora - registro.ultimoAcceso > this.vigenciaMs) {
        this.porId.delete(id);
      }
    }
  }
}

/** Lee una cookie del encabezado Cookie. Sin dependencias: formato name=value; name2=value2. */
export function leerCookie(encabezado: string | undefined, nombre: string): string | undefined {
  if (encabezado === undefined) {
    return undefined;
  }
  for (const par of encabezado.split(';')) {
    const indice = par.indexOf('=');
    if (indice < 0) {
      continue;
    }
    if (par.slice(0, indice).trim() === nombre) {
      return par.slice(indice + 1).trim();
    }
  }
  return undefined;
}

export function cabeceraSetCookieSesion(id: string, segura: boolean): string {
  return atributosCookie(`${NOMBRE_COOKIE_SESION}=${id}`, segura);
}

/** Cookie vacia con Max-Age=0 para que el navegador descarte la sesion al cerrarla. */
export function cabeceraSetCookieExpirada(segura: boolean): string {
  return atributosCookie(`${NOMBRE_COOKIE_SESION}=`, segura, 'Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
}

function atributosCookie(valor: string, segura: boolean, extra = ''): string {
  const partes = [valor, 'Path=/'];
  if (segura) {
    partes.push('Secure');
  }
  partes.push('HttpOnly', 'SameSite=Strict');
  if (extra !== '') {
    partes.push(extra);
  }
  return partes.join('; ');
}
