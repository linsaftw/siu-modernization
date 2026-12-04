/**
 * CSRF por token de sesion (port del CsrfToken de Spring, ConfiguracionAcceso.java).
 * Cabecera X-CSRF-TOKEN o parametro _csrf. Se valida en cada metodo que muta estado,
 * antes de la autorizacion: un POST sin token es 403 aunque la ruta sea publica.
 */
import { timingSafeEqual } from 'node:crypto';
import { AppError } from '../http/errors.js';
import type { RegistroSesion } from './sesion.js';

export const CABECERA_CSRF = 'x-csrf-token';
export const PARAMETRO_CSRF = '_csrf';
export const METODOS_MUTANTES: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface TokenCsrfDto {
  readonly nombreCabecera: string;
  readonly nombreParametro: string;
  readonly token: string;
}

export function tokenCsrfDe(registro: RegistroSesion): TokenCsrfDto {
  return { nombreCabecera: 'X-CSRF-TOKEN', nombreParametro: PARAMETRO_CSRF, token: registro.csrfToken };
}

/** Lanza 403 si el metodo muta y el token enviado no coincide con el de la sesion. */
export function verificarCsrf(
  metodo: string,
  cabecera: string | string[] | undefined,
  registro: RegistroSesion | undefined,
): void {
  if (!METODOS_MUTANTES.has(metodo.toUpperCase())) {
    return;
  }
  const enviado = Array.isArray(cabecera) ? undefined : cabecera;
  if (registro === undefined || enviado === undefined || !iguales(enviado, registro.csrfToken)) {
    throw new AppError(403, 'CSRF_INVALIDO', 'Token CSRF ausente o invalido');
  }
}

function iguales(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
