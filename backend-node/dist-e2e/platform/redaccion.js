/**
 * Redaccion de secretos en texto libre (mensajes y argumentos de log). Complementa REDACTED_PATHS de pino,
 * que solo censura por ruta de propiedad: aqui se cubren cadenas como "Authorization: Bearer ..." o
 * "api_key=..." que llegan dentro de un mensaje.
 */
const CENSURA = '[REDACTED]';
const CLAVES_SENSIBLES = 'access[_-]?token|refresh[_-]?token|api[_-]?key|apikey|csrf[_-]?token|jsessionid|token|secret|secreto|' +
    'password|contrasena|clave';
/** Pares clave=valor o "clave": valor (incluye forma JSON). Conserva la clave y censura el valor. */
const RE_PARES = new RegExp(`(\\b(?:${CLAVES_SENSIBLES})\\b"?\\s*[=:]\\s*)("?)[^\\s"',;&}]+`, 'gi');
/** Cabecera Authorization completa, con o sin esquema (Bearer, Basic, Token). */
const RE_AUTHORIZATION = /(\bauthorization\b"?\s*[:=]\s*)(?:(?:bearer|basic|token)\s+)?[^\s,;"]+/gi;
/** Credenciales sueltas despues de un esquema de autenticacion. */
const RE_ESQUEMA = /\b(Bearer)\s+[A-Za-z0-9._~+/=-]+/gi;
/** Claves con prefijo sk- (formato de claves de API de proveedores). */
const RE_CLAVE_SK = /\bsk-[A-Za-z0-9_-]{6,}/g;
/** Devuelve el texto con tokens, claves y cabeceras Authorization reemplazados por [REDACTED]. */
export function redactar(texto) {
    return texto
        .replace(RE_AUTHORIZATION, `$1${CENSURA}`)
        .replace(RE_ESQUEMA, `$1 ${CENSURA}`)
        .replace(RE_CLAVE_SK, CENSURA)
        .replace(RE_PARES, (_coincidencia, prefijo, comilla) => `${prefijo}${comilla}${CENSURA}`);
}
//# sourceMappingURL=redaccion.js.map