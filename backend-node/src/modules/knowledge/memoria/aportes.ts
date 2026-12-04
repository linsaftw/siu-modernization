import { autorizar, type AlmacenAcl, type Principal, type Scope } from '../acl/alcance.js';

/** Aportes explicitos: preview con redaccion PII, licencia obligatoria, revision independiente, objecion y retractacion. */

export const LICENCIAS_APORTE = ['CC-BY-4.0', 'CC0-1.0'] as const;

export type EstadoAporte = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'OBJECTED' | 'RETRACTED';

export interface Aporte {
  readonly id: string;
  readonly tenantId: string;
  readonly scope: Scope;
  readonly scopeId: string;
  readonly autorId: string;
  readonly cuerpo: string;
  readonly licencia: string;
  readonly estado: EstadoAporte;
  readonly revision: number;
  readonly revisores: readonly string[];
}

/** Detecta PII comun (correo, telefono, DNI/CUIL). Devuelve las categorias encontradas. */
export function detectarPii(texto: string): readonly ('EMAIL' | 'TELEFONO' | 'DOCUMENTO')[] {
  const hallazgos: ('EMAIL' | 'TELEFONO' | 'DOCUMENTO')[] = [];
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(texto)) hallazgos.push('EMAIL');
  if (/(\+?\d[\d\s-]{7,}\d)/.test(texto)) hallazgos.push('TELEFONO');
  if (/\b(\d{2}-?\d{8}-?\d|\d{7,8})\b/.test(texto)) hallazgos.push('DOCUMENTO');
  return hallazgos;
}

/** Redaccion: reemplaza PII por marcadores antes de mostrar el preview. */
export function redactarPii(texto: string): string {
  return texto
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]')
    .replace(/(\+?\d[\d\s-]{7,}\d)/g, '[TELEFONO]')
    .replace(/\b(\d{2}-?\d{8}-?\d|\d{7,8})\b/g, '[DOCUMENTO]');
}

export interface AlmacenAportes {
  insertar(aporte: Aporte): Promise<void>;
  obtener(id: string): Promise<Aporte | undefined>;
  actualizar(aporte: Aporte, revisionEsperada: number): Promise<boolean>;
}

export type ErrorAporte =
  | 'PII_BLOQUEADA'
  | 'LICENCIA_NO_PERMITIDA'
  | 'CUERPO_VACIO'
  | 'NO_AUTORIZADO'
  | 'NO_ENCONTRADO'
  | 'REVISOR_IGUAL_AUTOR'
  | 'ESTADO_INVALIDO'
  | 'CONFLICTO_REVISION';

export type Resultado<T> = { readonly ok: true; readonly valor: T } | { readonly ok: false; readonly error: ErrorAporte };

export async function crearAporte(
  store: AlmacenAportes,
  acl: AlmacenAcl,
  principal: Principal,
  input: { readonly id: string; readonly scope: string; readonly scopeId: string; readonly cuerpo: string; readonly licencia: string },
): Promise<Resultado<Aporte>> {
  const dec = await autorizar(acl, principal, input.scope, input.scopeId);
  if (!dec.permitido) return { ok: false, error: 'NO_AUTORIZADO' };
  if (input.cuerpo.trim().length === 0) return { ok: false, error: 'CUERPO_VACIO' };
  if (detectarPii(input.cuerpo).length > 0) return { ok: false, error: 'PII_BLOQUEADA' };
  if (!(LICENCIAS_APORTE as readonly string[]).includes(input.licencia)) return { ok: false, error: 'LICENCIA_NO_PERMITIDA' };
  const aporte: Aporte = {
    id: input.id,
    tenantId: principal.tenantId,
    scope: input.scope as Scope,
    scopeId: input.scopeId,
    autorId: principal.memberId,
    cuerpo: input.cuerpo,
    licencia: input.licencia,
    estado: 'PENDING_REVIEW',
    revision: 0,
    revisores: [],
  };
  await store.insertar(aporte);
  return { ok: true, valor: aporte };
}

/** Revision: el revisor debe ser distinto del autor y tener rol REVIEWER u OWNER en el scope. */
export async function revisarAporte(
  store: AlmacenAportes,
  acl: AlmacenAcl,
  principal: Principal,
  input: { readonly aporteId: string; readonly decision: 'APPROVE' | 'REJECT' | 'OBJECT'; readonly revisionEsperada: number },
): Promise<Resultado<Aporte>> {
  const aporte = await store.obtener(input.aporteId);
  if (!aporte) return { ok: false, error: 'NO_ENCONTRADO' };
  if (aporte.tenantId !== principal.tenantId) return { ok: false, error: 'NO_ENCONTRADO' };
  if (principal.memberId === aporte.autorId) return { ok: false, error: 'REVISOR_IGUAL_AUTOR' };
  const dec = await autorizar(acl, principal, aporte.scope, aporte.scopeId);
  if (!dec.permitido || (dec.rol !== 'REVIEWER' && dec.rol !== 'OWNER')) return { ok: false, error: 'NO_AUTORIZADO' };
  if (aporte.estado !== 'PENDING_REVIEW' && input.decision === 'APPROVE') return { ok: false, error: 'ESTADO_INVALIDO' };
  const nuevoEstado: EstadoAporte =
    input.decision === 'APPROVE' ? 'APPROVED' : input.decision === 'REJECT' ? 'REJECTED' : 'OBJECTED';
  const nuevo: Aporte = {
    ...aporte,
    estado: nuevoEstado,
    revision: aporte.revision + 1,
    revisores: [...aporte.revisores, principal.memberId],
  };
  const ok = await store.actualizar(nuevo, input.revisionEsperada);
  return ok ? { ok: true, valor: nuevo } : { ok: false, error: 'CONFLICTO_REVISION' };
}

/** Retractar: solo el autor o un OWNER. Devuelve el aporte; el llamador debe invalidar cache (ACL epoch). */
export async function retractarAporte(
  store: AlmacenAportes,
  acl: AlmacenAcl,
  principal: Principal,
  aporteId: string,
  revisionEsperada: number,
): Promise<Resultado<Aporte>> {
  const aporte = await store.obtener(aporteId);
  if (!aporte || aporte.tenantId !== principal.tenantId) return { ok: false, error: 'NO_ENCONTRADO' };
  const dec = await autorizar(acl, principal, aporte.scope, aporte.scopeId);
  if (!dec.permitido) return { ok: false, error: 'NO_AUTORIZADO' };
  if (principal.memberId !== aporte.autorId && dec.rol !== 'OWNER') return { ok: false, error: 'NO_AUTORIZADO' };
  const nuevo: Aporte = { ...aporte, estado: 'RETRACTED', revision: aporte.revision + 1 };
  const ok = await store.actualizar(nuevo, revisionEsperada);
  return ok ? { ok: true, valor: nuevo } : { ok: false, error: 'CONFLICTO_REVISION' };
}
