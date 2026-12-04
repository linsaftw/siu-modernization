/**
 * ACL de consulta de indicadores. Regla: el tenant se valida ANTES de cualquier retrieval
 * o lectura de cache. Una consulta de otro tenant (o sin ACL verificable) devuelve null
 * y nunca llama a `retrieval` ni a `cache`. Fail-closed: sin `acl` no hay acceso.
 */
import type { ConnectablePool } from '../../../platform/db/pool.js';
import { withTransaction } from '../../../platform/db/pool.js';

export type AclIndicador = (tenantId: string, indicadorId: string) => boolean | Promise<boolean>;

export interface CacheIndicador {
  get(clave: string): unknown | undefined;
  set(clave: string, valor: unknown): void;
}

export interface ConsultaIndicador {
  readonly tenantId: string;
  readonly indicadorId: string;
  readonly retrieval: (consulta: string) => unknown | Promise<unknown>;
  readonly cache?: CacheIndicador;
  readonly acl?: AclIndicador;
}

export interface IndicadorConsultado {
  readonly indicadorId: string;
  readonly tenantId: string;
  readonly datos: unknown;
}

export async function consultarIndicador(consulta: ConsultaIndicador): Promise<IndicadorConsultado | null> {
  if (consulta.acl === undefined) return null;
  const permitido = await consulta.acl(consulta.tenantId, consulta.indicadorId);
  if (!permitido) return null;

  const clave = `indicador:${consulta.tenantId}:${consulta.indicadorId}`;
  const enCache = consulta.cache?.get(clave);
  if (enCache !== undefined) {
    return { indicadorId: consulta.indicadorId, tenantId: consulta.tenantId, datos: enCache };
  }
  const datos = await consulta.retrieval(clave);
  consulta.cache?.set(clave, datos);
  return { indicadorId: consulta.indicadorId, tenantId: consulta.tenantId, datos };
}

/** ACL respaldada en b_definition: el indicador debe pertenecer al tenant consultado. */
export function aclIndicadorPg(pool: ConnectablePool): AclIndicador {
  return (tenantId, indicadorId) =>
    withTransaction(pool, async (tx) => {
      const r = (await tx.query(
        'select 1 as ok from b_definition where tenant_id = $1 and id = $2',
        [tenantId, indicadorId],
      )) as { rows?: unknown[] };
      return (r.rows?.length ?? 0) > 0;
    });
}
