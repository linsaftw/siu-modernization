/**
 * Rutas C06 (auditoria y borrado) de knowledge, en archivo propio.
 * POST /api/demo/v1/knowledge/borrado-sujeto: el miembro autenticado solicita la supresion de sus datos.
 * Sin principal responde 401. Responde solo conteos, nunca identificadores de terceros.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { Principal } from './acl/alcance.js';
import type { KnowledgeDb } from './repositorio.js';
import { suprimirSujeto } from './borrado/supresion.js';

export const RUTA_BORRADO_SUJETO = '/api/demo/v1/knowledge/borrado-sujeto';

export interface OpcionesAuditoriaBorrado {
  readonly pool: KnowledgeDb;
  readonly resolverPrincipal: (request: FastifyRequest) => Principal | undefined;
  /** Rol de la sesion de acceso (ADMIN puede borrar a otro miembro del tenant). */
  readonly resolverRol?: (request: FastifyRequest) => string | undefined;
}

const MEMBER_ID_MAX = 64;

export const pluginAuditoriaBorrado: FastifyPluginAsync<OpcionesAuditoriaBorrado> = async (
  app: FastifyInstance,
  opts,
) => {
  app.post(RUTA_BORRADO_SUJETO, async (request, reply) => {
    const principal = opts.resolverPrincipal(request);
    if (!principal) return reply.code(401).send({ codigo: 'NO_AUTENTICADO', mensaje: 'NO_AUTENTICADO' });
    const cuerpo = request.body as { memberId?: unknown } | null | undefined;
    const pedido = cuerpo?.memberId;
    if (pedido !== undefined && (typeof pedido !== 'string' || pedido.length === 0 || pedido.length > MEMBER_ID_MAX)) {
      return reply.code(400).send({ codigo: 'SOLICITUD_INVALIDA', mensaje: 'memberId invalido' });
    }
    // Por defecto se borra el propio sujeto. Borrar a otro miembro del tenant exige rol ADMIN.
    const objetivo = typeof pedido === 'string' ? pedido : principal.memberId;
    if (objetivo !== principal.memberId && opts.resolverRol?.(request) !== 'ADMIN') {
      return reply.code(403).send({ codigo: 'SIN_PERMISO', mensaje: 'solo el propio sujeto o ADMIN' });
    }
    const r = await suprimirSujeto(opts.pool, principal.tenantId, objetivo);
    return reply.code(200).send({ estado: 'SUPRIMIDO', ...r });
  });
};
