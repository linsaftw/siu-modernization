import type { LoggerOptions } from 'pino';
import type { LogLevel } from '../config/index.js';

/**
 * Rutas que pino censura aunque algun desarrollador las loguee por error.
 * El logger de acceso no registra cuerpos ni query strings (ver pathOnly).
 */
export const REDACTED_PATHS: readonly string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.contrasena',
  '*.token',
  '*.secret',
  '*.apiKey',
  '*.dni',
  '*.email',
];

/** Devuelve solo el path, sin query string (los parametros pueden contener PII o tokens). */
export function pathOnly(rawUrl: string): string {
  const cut = rawUrl.indexOf('?');
  return cut === -1 ? rawUrl : rawUrl.slice(0, cut);
}

export function buildLoggerOptions(level: LogLevel): LoggerOptions {
  return {
    level,
    redact: { paths: [...REDACTED_PATHS], censor: '[REDACTED]' },
    serializers: {
      req: (req: { method?: string; url?: string }) => ({
        method: req.method,
        url: pathOnly(req.url ?? ''),
      }),
      res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
    },
  };
}
