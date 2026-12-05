import { describe, expect, it } from 'vitest';
import { revocarMembresia, type AlmacenAcl, type Membresia, type Scope } from '../../src/modules/knowledge/acl/alcance.js';
import { buscarConocimiento, crearCache, type AlmacenRecuperacion, type CacheRespuestas, type Fragmento } from '../../src/modules/knowledge/memoria/busqueda.js';

// C02: ACL por institucion/docente se evalua ANTES de recuperacion y ANTES de leer cache.
// Datos sinteticos: tenants t1/t2, miembros u1/doc/otro, scopes INSTITUTION e i1.

function acl(membresias: Membresia[], epoch = { n: 0 }): AlmacenAcl {
  return {
    async buscarMembresia(t, s, si, m) {
      return membresias.find((x) => x.tenantId === t && x.scope === s && x.scopeId === si && x.memberId === m);
    },
    async epoch() {
      return epoch.n;
    },
    async incrementarEpoch() {
      epoch.n += 1;
      return epoch.n;
    },
  };
}

// Almacen de membresias que IGNORA el tenant en el filtro: simula un bug de consulta que devuelve filas de otro tenant.
function aclSinFiltroTenant(membresias: Membresia[]): AlmacenAcl {
  return {
    async buscarMembresia(_t, s, si, m) {
      return membresias.find((x) => x.scope === s && x.scopeId === si && x.memberId === m);
    },
    async epoch() {
      return 0;
    },
    async incrementarEpoch() {
      return 0;
    },
  };
}

function recuperacionContador(fragmentos: Fragmento[]): AlmacenRecuperacion & { llamadas: number } {
  return {
    llamadas: 0,
    async buscarFragmentos(_t, scope: Scope, scopeId) {
      this.llamadas += 1;
      return fragmentos.filter((f) => f.scope === scope && f.scopeId === scopeId);
    },
  };
}

function cacheContador(): CacheRespuestas & { lecturas: number } {
  const real = crearCache(10);
  return {
    lecturas: 0,
    get(clave) {
      this.lecturas += 1;
      return real.get(clave);
    },
    set: real.set,
  };
}

const FRAG: Fragmento = {
  ref: 'aporte:1',
  sourceVersionId: 'sv-1',
  doi: '',
  tituloFuente: 'Aporte revisado',
  texto: 'La integral mide el area bajo la curva.',
  retractada: false,
  scope: 'INSTITUTION',
  scopeId: 'i1',
};

const MEM: Membresia = { tenantId: 't1', scope: 'INSTITUTION', scopeId: 'i1', memberId: 'doc', rol: 'READER', revocada: false };

describe('C02 ACL antes de recuperacion y cache', () => {
  it('sin membresia en el scope: no se llama a recuperacion ni se lee cache', async () => {
    const rec = recuperacionContador([FRAG]);
    const cache = cacheContador();
    const r = await buscarConocimiento({ acl: acl([]), recuperacion: rec, cache }, { tenantId: 't1', memberId: 'ajeno' }, 'INSTITUTION', 'i1', 'integral');
    expect(r).toEqual({ ok: false, motivo: 'SIN_MEMBRESIA' });
    expect(rec.llamadas).toBe(0);
    expect(cache.lecturas).toBe(0);
  });

  it('con membresia del mismo tenant en otra institucion: denegado sin recuperar', async () => {
    const rec = recuperacionContador([FRAG]);
    const r = await buscarConocimiento({ acl: acl([MEM]), recuperacion: rec, cache: crearCache(5) }, { tenantId: 't1', memberId: 'doc' }, 'INSTITUTION', 'i2', 'integral');
    expect(r).toEqual({ ok: false, motivo: 'SIN_MEMBRESIA' });
    expect(rec.llamadas).toBe(0);
  });

  it('membresia de otro tenant no concede acceso aunque el almacen la devuelva (TENANT_CRUZADO)', async () => {
    const ajena: Membresia = { ...MEM, tenantId: 't2' };
    const rec = recuperacionContador([FRAG]);
    const r = await buscarConocimiento({ acl: aclSinFiltroTenant([ajena]), recuperacion: rec, cache: crearCache(5) }, { tenantId: 't1', memberId: 'doc' }, 'INSTITUTION', 'i1', 'integral');
    expect(r).toEqual({ ok: false, motivo: 'TENANT_CRUZADO' });
    expect(rec.llamadas).toBe(0);
  });

  it('membresia autorizada: recupera solo fragmentos del scope y scopeId pedidos', async () => {
    const otro: Fragmento = { ...FRAG, ref: 'aporte:2', scopeId: 'i2' };
    const rec = recuperacionContador([FRAG, otro]);
    const r = await buscarConocimiento({ acl: acl([MEM]), recuperacion: rec, cache: crearCache(5) }, { tenantId: 't1', memberId: 'doc' }, 'INSTITUTION', 'i1', 'integral');
    expect(r.ok && r.fragmentos.map((f) => f.ref)).toEqual(['aporte:1']);
    expect(rec.llamadas).toBe(1);
  });

  it('scope fuera de la lista: SCOPE_INVALIDO antes de tocar almacen o cache', async () => {
    const rec = recuperacionContador([FRAG]);
    const cache = cacheContador();
    const r = await buscarConocimiento({ acl: acl([MEM]), recuperacion: rec, cache }, { tenantId: 't1', memberId: 'doc' }, 'GLOBAL', 'x', 'integral');
    expect(r).toEqual({ ok: false, motivo: 'SCOPE_INVALIDO' });
    expect(rec.llamadas).toBe(0);
    expect(cache.lecturas).toBe(0);
  });

  it('PRIVATE: un READER del mismo tenant no recupera; sin ACL no hay cache', async () => {
    const priv: Membresia = { tenantId: 't1', scope: 'PRIVATE', scopeId: 'p1', memberId: 'dueno', rol: 'OWNER', revocada: false };
    const lector: Membresia = { ...priv, memberId: 'otro', rol: 'READER' };
    const rec = recuperacionContador([{ ...FRAG, scope: 'PRIVATE', scopeId: 'p1' }]);
    const cache = cacheContador();
    const r = await buscarConocimiento({ acl: acl([priv, lector]), recuperacion: rec, cache }, { tenantId: 't1', memberId: 'otro' }, 'PRIVATE', 'p1', 'integral');
    expect(r.ok).toBe(false);
    expect(rec.llamadas).toBe(0);
    expect(cache.lecturas).toBe(0);
  });

  it('revocacion: la cache previa no se sirve y la recuperacion no se invoca', async () => {
    const epoch = { n: 0 };
    const membresias = [{ ...MEM }];
    const almacen = acl(membresias, epoch);
    const rec = recuperacionContador([FRAG]);
    const cache = crearCache(5);
    const p = { tenantId: 't1', memberId: 'doc' };
    const primera = await buscarConocimiento({ acl: almacen, recuperacion: rec, cache }, p, 'INSTITUTION', 'i1', 'integral');
    expect(primera.ok && primera.desdeCache).toBe(false);
    const segunda = await buscarConocimiento({ acl: almacen, recuperacion: rec, cache }, p, 'INSTITUTION', 'i1', 'integral');
    expect(segunda.ok && segunda.desdeCache).toBe(true);
    const llamadasAntes = rec.llamadas;
    await revocarMembresia(almacen, async (_t, _s, _si, m) => {
      const x = membresias.find((q) => q.memberId === m);
      if (x) (x as { revocada: boolean }).revocada = true;
    }, 't1', 'INSTITUTION', 'i1', 'doc');
    const tras = await buscarConocimiento({ acl: almacen, recuperacion: rec, cache }, p, 'INSTITUTION', 'i1', 'integral');
    expect(tras).toEqual({ ok: false, motivo: 'MEMBRESIA_REVOCADA' });
    expect(rec.llamadas).toBe(llamadasAntes);
  });
});
