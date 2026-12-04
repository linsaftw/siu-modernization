/**
 * ACL de memorias: 4 scopes (NATIONAL, INSTITUTION, COURSE, PRIVATE).
 * Regla: la autorizacion se evalua ANTES de recuperacion vectorial/SQL y ANTES de leer cache.
 * El cache se indexa por ACL epoch del tenant: revocar una membresia incrementa el epoch y vuelve invalidas las entradas.
 */

export const SCOPES = ['NATIONAL', 'INSTITUTION', 'COURSE', 'PRIVATE'] as const;
export type Scope = (typeof SCOPES)[number];

export type RolMembresia = 'READER' | 'CONTRIBUTOR' | 'REVIEWER' | 'OWNER';

export interface Principal {
  readonly tenantId: string;
  readonly memberId: string;
}

export interface Membresia {
  readonly tenantId: string;
  readonly scope: Scope;
  readonly scopeId: string;
  readonly memberId: string;
  readonly rol: RolMembresia;
  readonly revocada: boolean;
}

export interface MotivoDenegado {
  readonly permitido: false;
  readonly motivo: 'SIN_MEMBRESIA' | 'MEMBRESIA_REVOCADA' | 'SCOPE_INVALIDO' | 'TENANT_CRUZADO';
}

export type DecisionAcl = { readonly permitido: true; readonly rol: RolMembresia } | MotivoDenegado;

/** Almacen de membresias y epoch por tenant (en produccion: tablas kn_membership y kn_acl_epoch). */
export interface AlmacenAcl {
  buscarMembresia(tenantId: string, scope: Scope, scopeId: string, memberId: string): Promise<Membresia | undefined>;
  epoch(tenantId: string): Promise<number>;
  incrementarEpoch(tenantId: string): Promise<number>;
}

export function esScope(valor: string): valor is Scope {
  return (SCOPES as readonly string[]).includes(valor);
}

/** Decide acceso. Sin membresia activa del mismo tenant => denegado. PRIVATE solo lo ve su OWNER. */
export async function autorizar(
  almacen: AlmacenAcl,
  principal: Principal,
  scope: string,
  scopeId: string,
): Promise<DecisionAcl> {
  if (!esScope(scope)) return { permitido: false, motivo: 'SCOPE_INVALIDO' };
  const m = await almacen.buscarMembresia(principal.tenantId, scope, scopeId, principal.memberId);
  if (!m) return { permitido: false, motivo: 'SIN_MEMBRESIA' };
  if (m.tenantId !== principal.tenantId) return { permitido: false, motivo: 'TENANT_CRUZADO' };
  if (m.revocada) return { permitido: false, motivo: 'MEMBRESIA_REVOCADA' };
  if (scope === 'PRIVATE' && m.rol !== 'OWNER') return { permitido: false, motivo: 'SIN_MEMBRESIA' };
  return { permitido: true, rol: m.rol };
}

export interface ClaveCache {
  readonly tenantId: string;
  readonly scope: Scope;
  readonly scopeId: string;
  readonly epoch: number;
  readonly consulta: string;
}

/** Clave de cache: incluye tenant, scope, scopeId, epoch y consulta normalizada. Nunca es global entre tenants. */
export function claveCache(c: ClaveCache): string {
  return [c.tenantId, c.scope, c.scopeId, String(c.epoch), c.consulta.trim().toLowerCase().replace(/\s+/g, ' ')].join('|');
}

/** Revoca membresia y sube epoch del tenant: toda entrada de cache anterior deja de coincidir. */
export async function revocarMembresia(
  almacen: AlmacenAcl,
  revocar: (tenantId: string, scope: Scope, scopeId: string, memberId: string) => Promise<void>,
  tenantId: string,
  scope: Scope,
  scopeId: string,
  memberId: string,
): Promise<number> {
  await revocar(tenantId, scope, scopeId, memberId);
  return almacen.incrementarEpoch(tenantId);
}
