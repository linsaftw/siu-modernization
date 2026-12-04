import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/**
 * Cabeceras que el oraculo Java (Spring Security + Spring MVC) devuelve en todas las respuestas.
 * Valores copiados de `curl -i` contra el oraculo (ver docs/COMPATIBILITY.md). No cambiar sin
 * repetir el diferencial.
 */
export const CABECERAS_SEGURIDAD_ORACULO: Readonly<Record<string, string>> = {
  'cache-control': 'no-cache, no-store, max-age=0, must-revalidate',
  pragma: 'no-cache',
  expires: '0',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-xss-protection': '0',
};

/** Realm del HTTP Basic que devuelve el oraculo en cualquier 401 (no solo en /guarani). */
export const WWW_AUTHENTICATE_ORACULO = 'Basic realm="Realm"';

/**
 * Tipos JSON que el oraculo envia sin parametro charset. Node los serializa con
 * `; charset=utf-8`; se quita solo ese sufijo exacto para igualar la cabecera.
 */
const TIPOS_JSON_SIN_CHARSET = ['application/json', 'application/problem+json'] as const;
const SUFIJO_CHARSET_UTF8 = '; charset=utf-8';

/** Content-Type igual al del oraculo: JSON sin charset; el resto de tipos se deja intacto. */
export function contentTypeOraculo(valor: string): string {
  for (const tipo of TIPOS_JSON_SIN_CHARSET) {
    if (valor === `${tipo}${SUFIJO_CHARSET_UTF8}`) {
      return tipo;
    }
  }
  return valor;
}

/**
 * Hook global onSend: aplica las cabeceras de seguridad del oraculo a todas las respuestas,
 * iguala Content-Type y el www-authenticate de los 401. No toca el cuerpo.
 */
export function registrarCabecerasOraculo(app: FastifyInstance): void {
  app.addHook('onSend', async (_request: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    for (const [nombre, valor] of Object.entries(CABECERAS_SEGURIDAD_ORACULO)) {
      reply.header(nombre, valor);
    }
    if (reply.statusCode === 401) {
      reply.header('www-authenticate', WWW_AUTHENTICATE_ORACULO);
    }
    const tipo = reply.getHeader('content-type');
    // El oraculo no envia Content-Type cuando el cuerpo esta vacio (401/403 de Spring Security).
    if (payload === undefined || payload === null || payload === '') {
      reply.removeHeader('content-type');
    } else if (typeof tipo === 'string') {
      const igual = contentTypeOraculo(tipo);
      if (igual !== tipo) {
        reply.header('content-type', igual);
      }
    }
    return payload;
  });
}
