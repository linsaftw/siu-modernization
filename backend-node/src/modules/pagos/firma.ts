import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Firma HMAC-SHA256 del webhook del sandbox de pagos (port de FirmaWebhookSandbox.java).
 *
 * Esquema: cabecera `X-Sandbox-Timestamp: <epoch segundos>` y `X-Sandbox-Signature: v1=<hex>`,
 * donde hex = HMAC-SHA256(secreto, timestamp + "." + cuerpo crudo). La ventana de tiempo evita
 * replay; el event_id evita reproceso (ADR 0003).
 *
 * Esto NO es firma digital Toba ni certificado: es la autenticidad del proveedor sandbox.
 * Los bytes firmados son exactamente los del cuerpo recibido (Buffer), nunca un JSON re-serializado.
 */

export const PREFIJO_FIRMA = 'v1=';
export const CABECERA_TIMESTAMP = 'x-sandbox-timestamp';
export const CABECERA_FIRMA = 'x-sandbox-signature';

const RE_TIMESTAMP = /^[+-]?\d{1,18}$/;

/** Firma `v1=<hex>` para el timestamp y el cuerpo crudo dados. */
export function firmarWebhook(secreto: string, timestamp: number, cuerpo: Buffer): string {
  return PREFIJO_FIRMA + calcularHmac(secreto, timestamp, cuerpo).toString('hex');
}

/**
 * Verifica firma y ventana de tiempo. Comparacion en tiempo constante.
 * Devuelve false (nunca lanza) ante secreto vacio, firma mal formada o fuera de ventana.
 *
 * @param ahora epoch segundos actual
 * @param toleranciaSegundos ventana simetrica (default 300 s, como Java)
 */
export function verificarWebhook(
  secreto: string | undefined,
  timestamp: number,
  cuerpo: Buffer,
  firmaRecibida: string | undefined,
  ahora: number,
  toleranciaSegundos = 300,
): boolean {
  if (secreto === undefined || secreto.trim() === '' || firmaRecibida === undefined) {
    return false;
  }
  if (!firmaRecibida.startsWith(PREFIJO_FIRMA)) {
    return false;
  }
  if (!Number.isSafeInteger(timestamp) || !Number.isSafeInteger(ahora)) {
    return false;
  }
  if (Math.abs(ahora - timestamp) > toleranciaSegundos) {
    return false;
  }
  const esperada = Buffer.from(firmarWebhook(secreto, timestamp, cuerpo), 'ascii');
  const recibida = Buffer.from(firmaRecibida, 'ascii');
  // timingSafeEqual exige igual longitud: el largo no es secreto (firma valida siempre 3 + 64).
  if (esperada.length !== recibida.length) {
    return false;
  }
  return timingSafeEqual(esperada, recibida);
}

/**
 * Parsea la cabecera de timestamp como Long.parseLong de Java: entero decimal con signo opcional.
 * Devuelve null si no es parseable (la ruta responde 401 FIRMA_INVALIDA).
 */
export function parsearTimestamp(texto: string | undefined): number | null {
  if (texto === undefined || !RE_TIMESTAMP.test(texto)) {
    return null;
  }
  const valor = Number(texto);
  return Number.isSafeInteger(valor) ? valor : null;
}

function calcularHmac(secreto: string, timestamp: number, cuerpo: Buffer): Buffer {
  return createHmac('sha256', Buffer.from(secreto, 'utf8'))
    .update(Buffer.from(String(timestamp), 'ascii'))
    .update(Buffer.from('.', 'ascii'))
    .update(cuerpo)
    .digest();
}
