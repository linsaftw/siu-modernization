/**
 * Parametros del modulo acceso (port de AccesoProperties.java, prefijo demo.acceso).
 * Los limites son ventanas fijas por clave (IP o usuario normalizado).
 * La URL publica sale de configuracion: nunca se deriva del encabezado Host.
 * Las duraciones aceptan el subconjunto ISO-8601 de java.time.Duration usado por el baseline: PT<n>H<n>M<n>S.
 */

export interface AccesoProperties {
  readonly urlBasePublica: string;
  readonly tokenVigenciaMs: number;
  readonly cookieSegura: boolean;
  readonly loginPorIp: number;
  readonly loginPorUsuario: number;
  readonly ventanaLoginMs: number;
  readonly confirmacionPorIp: number;
  readonly recuperacionPorIp: number;
  readonly recuperacionPorUsuario: number;
  readonly ventanaRecuperacionMs: number;
}

export const ACCESO_DEFAULTS: AccesoProperties = {
  urlBasePublica: 'http://localhost:8765',
  tokenVigenciaMs: 15 * 60_000,
  cookieSegura: true,
  loginPorIp: 30,
  loginPorUsuario: 20,
  ventanaLoginMs: 15 * 60_000,
  confirmacionPorIp: 30,
  recuperacionPorIp: 20,
  recuperacionPorUsuario: 3,
  ventanaRecuperacionMs: 60 * 60_000,
};

const DURACION = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/;

/** Convierte PT15M, PT1H, PT90S a milisegundos. Rechaza formatos fuera del subconjunto. */
export function parsearDuracionMs(texto: string): number {
  const m = DURACION.exec(texto);
  if (m === null || texto === 'PT') {
    throw new Error(`duracion no soportada: ${texto}`);
  }
  const horas = Number(m[1] ?? 0);
  const minutos = Number(m[2] ?? 0);
  const segundos = Number(m[3] ?? 0);
  return ((horas * 60 + minutos) * 60 + segundos) * 1000;
}

function entero(valor: unknown, clave: string): number {
  if (typeof valor === 'number' && Number.isInteger(valor) && valor >= 0) {
    return valor;
  }
  if (typeof valor === 'string' && /^\d+$/.test(valor)) {
    return Number(valor);
  }
  throw new Error(`demo.acceso.${clave} debe ser un entero no negativo`);
}

function duracion(valor: unknown, clave: string): number {
  if (typeof valor !== 'string') {
    throw new Error(`demo.acceso.${clave} debe ser una duracion ISO-8601 (PT...)`);
  }
  return parsearDuracionMs(valor);
}

/**
 * Lee la configuracion con claves kebab-case del baseline (login-por-ip, ...). Lo ausente toma el default.
 * Los mensajes de error nombran la clave, nunca el valor recibido.
 */
export function leerAccesoProperties(entrada: Readonly<Record<string, unknown>> = {}): AccesoProperties {
  const d = ACCESO_DEFAULTS;
  const url = entrada['url-base-publica'];
  const cookie = entrada['cookie-segura'];
  return {
    urlBasePublica: typeof url === 'string' ? url : d.urlBasePublica,
    tokenVigenciaMs: entrada['token-vigencia'] === undefined
      ? d.tokenVigenciaMs : duracion(entrada['token-vigencia'], 'token-vigencia'),
    cookieSegura: cookie === undefined ? d.cookieSegura : cookie === true || cookie === 'true',
    loginPorIp: entrada['login-por-ip'] === undefined ? d.loginPorIp : entero(entrada['login-por-ip'], 'login-por-ip'),
    loginPorUsuario: entrada['login-por-usuario'] === undefined
      ? d.loginPorUsuario : entero(entrada['login-por-usuario'], 'login-por-usuario'),
    ventanaLoginMs: entrada['ventana-login'] === undefined
      ? d.ventanaLoginMs : duracion(entrada['ventana-login'], 'ventana-login'),
    confirmacionPorIp: entrada['confirmacion-por-ip'] === undefined
      ? d.confirmacionPorIp : entero(entrada['confirmacion-por-ip'], 'confirmacion-por-ip'),
    recuperacionPorIp: entrada['recuperacion-por-ip'] === undefined
      ? d.recuperacionPorIp : entero(entrada['recuperacion-por-ip'], 'recuperacion-por-ip'),
    recuperacionPorUsuario: entrada['recuperacion-por-usuario'] === undefined
      ? d.recuperacionPorUsuario : entero(entrada['recuperacion-por-usuario'], 'recuperacion-por-usuario'),
    ventanaRecuperacionMs: entrada['ventana-recuperacion'] === undefined
      ? d.ventanaRecuperacionMs : duracion(entrada['ventana-recuperacion'], 'ventana-recuperacion'),
  };
}
