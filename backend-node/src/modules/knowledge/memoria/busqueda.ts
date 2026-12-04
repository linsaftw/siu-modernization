import { autorizar, claveCache, type AlmacenAcl, type Principal, type Scope } from '../acl/alcance.js';

/** Fragmento recuperable. Texto solo si la fuente tiene licencia abierta; si no, texto vacio y solo metadata. */
export interface Fragmento {
  readonly ref: string;
  readonly sourceVersionId: string;
  readonly doi: string;
  readonly tituloFuente: string;
  readonly texto: string;
  readonly retractada: boolean;
  readonly scope: Scope;
  readonly scopeId: string;
}

/** Puerto de recuperacion. Solo se invoca tras autorizar(). */
export interface AlmacenRecuperacion {
  buscarFragmentos(tenantId: string, scope: Scope, scopeId: string, consulta: string): Promise<readonly Fragmento[]>;
}

export interface CacheRespuestas {
  get(clave: string): readonly Fragmento[] | undefined;
  set(clave: string, valor: readonly Fragmento[]): void;
}

export type ResultadoBusqueda =
  | { readonly ok: true; readonly fragmentos: readonly Fragmento[]; readonly desdeCache: boolean }
  | { readonly ok: false; readonly motivo: string };

/**
 * Orden fijo: 1) ACL, 2) lectura de cache con epoch, 3) recuperacion, 4) filtro de retractadas, 5) cache.
 * Nunca se consulta recuperacion ni cache para un scope no autorizado.
 */
export async function buscarConocimiento(
  deps: { readonly acl: AlmacenAcl; readonly recuperacion: AlmacenRecuperacion; readonly cache: CacheRespuestas },
  principal: Principal,
  scope: string,
  scopeId: string,
  consulta: string,
): Promise<ResultadoBusqueda> {
  const dec = await autorizar(deps.acl, principal, scope, scopeId);
  if (!dec.permitido) return { ok: false, motivo: dec.motivo };
  const s = scope as Scope;
  const epoch = await deps.acl.epoch(principal.tenantId);
  const clave = claveCache({ tenantId: principal.tenantId, scope: s, scopeId, epoch, consulta });
  const enCache = deps.cache.get(clave);
  if (enCache) return { ok: true, fragmentos: enCache, desdeCache: true };
  const crudos = await deps.recuperacion.buscarFragmentos(principal.tenantId, s, scopeId, consulta);
  const fragmentos = crudos.filter((f) => !f.retractada && f.scope === s && f.scopeId === scopeId);
  deps.cache.set(clave, fragmentos);
  return { ok: true, fragmentos, desdeCache: false };
}

/** Cache en memoria con tope de entradas (LRU simple por orden de insercion). */
export function crearCache(maximo: number): CacheRespuestas {
  const mapa = new Map<string, readonly Fragmento[]>();
  return {
    get: (clave) => mapa.get(clave),
    set: (clave, valor) => {
      if (mapa.has(clave)) mapa.delete(clave);
      mapa.set(clave, valor);
      if (mapa.size > maximo) {
        const primera = mapa.keys().next();
        if (!primera.done) mapa.delete(primera.value);
      }
    },
  };
}
