import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RepositorioKnowledge, type KnowledgeDb } from '../../src/modules/knowledge/repositorio.js';
import { RepositorioAuditoria } from '../../src/modules/knowledge/auditoria/repositorio-auditoria.js';
import { construirRegistro, hashSujeto, registrarOperacion, VALOR_ANONIMO } from '../../src/modules/knowledge/auditoria/registro.js';
import { suprimirSujeto } from '../../src/modules/knowledge/borrado/supresion.js';
import {
  retractarAporte,
  type Aporte,
  type AlmacenAportes,
} from '../../src/modules/knowledge/memoria/aportes.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

// C06: auditoria inmutable (kn_audit, V1310) y derecho de supresion, sobre PostgreSQL real.
// C03 (epoch): retractarAporte debe subir el ACL epoch del tenant. Datos sinteticos.

describe('C06 auditoria inmutable y borrado (PostgreSQL real)', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let repo: RepositorioKnowledge;
  let auditoria: RepositorioAuditoria;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });
    repo = new RepositorioKnowledge(pool as unknown as KnowledgeDb);
    auditoria = new RepositorioAuditoria(pool as unknown as KnowledgeDb);
  });

  afterAll(async () => {
    await pool?.end();
    await db?.cerrar();
  });

  async function insertarMembresia(tenant: string, member: string, role: string): Promise<void> {
    await pool.query(
      'INSERT INTO kn_membership (id, tenant_id, scope, scope_id, member_id, role) VALUES ($1, $2, $3, $4, $5, $6)',
      [randomUUID(), tenant, 'COURSE', 'c1', member, role],
    );
  }

  async function insertarAporte(tenant: string, autor: string): Promise<string> {
    const id = randomUUID();
    await pool.query(
      "INSERT INTO kn_contribution (id, tenant_id, scope, scope_id, author_id, body, license, status) VALUES ($1, $2, 'COURSE', 'c1', $3, 'Resumen sintetico', 'CC-BY-4.0', 'APPROVED')",
      [id, tenant, autor],
    );
    return id;
  }

  async function insertarRevision(contribucion: string, revisor: string): Promise<void> {
    await pool.query("INSERT INTO kn_review (contribution_id, reviewer_id, decision) VALUES ($1, $2, 'APPROVE')", [contribucion, revisor]);
  }

  it('registra quien como hash, que, cuando, tokens y costo, sin member_id en claro', async () => {
    const reg = construirRegistro({ tenantId: 'ta1', operation: 'CONSULTA', scope: 'COURSE', memberId: 'alumno-sint-1', tokens: 42, costMicros: 900, outcome: 'OK' });
    await registrarOperacion(auditoria, { tenantId: 'ta1', operation: 'CONSULTA', scope: 'COURSE', memberId: 'alumno-sint-1', tokens: 42, costMicros: 900, outcome: 'OK' });
    const { rows } = await pool.query<{ actor_hash: string; tokens: string; cost_micros: string; outcome: string; occurred_at: Date | null }>(
      'SELECT actor_hash, tokens, cost_micros, outcome, occurred_at FROM kn_audit WHERE tenant_id = $1',
      ['ta1'],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actor_hash: hashSujeto('ta1', 'alumno-sint-1'), tokens: '42', cost_micros: '900', outcome: 'OK' });
    expect(rows[0]?.occurred_at).toBeInstanceOf(Date);
    expect(JSON.stringify(rows)).not.toContain('alumno-sint-1');
    expect(reg.actorHash).toBe(hashSujeto('ta1', 'alumno-sint-1'));
  });

  it('rechaza tokens o costo negativos o no enteros antes de tocar la base', () => {
    expect(() => construirRegistro({ tenantId: 't', operation: 'CONSULTA', memberId: 'm', tokens: -1, outcome: 'OK' })).toThrow(RangeError);
    expect(() => construirRegistro({ tenantId: 't', operation: 'CONSULTA', memberId: 'm', costMicros: 1.5, outcome: 'OK' })).toThrow(RangeError);
  });

  it('kn_audit es append-only: UPDATE y DELETE directos son rechazados por la base', async () => {
    await registrarOperacion(auditoria, { tenantId: 'ta2', operation: 'APORTE_CREAR', memberId: 'u9', tokens: 0, outcome: 'OK' });
    await expect(pool.query("UPDATE kn_audit SET outcome = 'ERROR' WHERE tenant_id = 'ta2'")).rejects.toThrow(/append-only/);
    await expect(pool.query("UPDATE kn_audit SET actor_hash = 'otro' WHERE tenant_id = 'ta2'")).rejects.toThrow(/append-only/);
    await expect(pool.query("DELETE FROM kn_audit WHERE tenant_id = 'ta2'")).rejects.toThrow(/no se borra/);
    const { rows } = await pool.query<{ outcome: string }>("SELECT outcome FROM kn_audit WHERE tenant_id = 'ta2'");
    expect(rows).toEqual([{ outcome: 'OK' }]);
  });

  it('la anonimizacion solo pone ANON en hashes; otros cambios se rechazan aunque el ajuste este activo', async () => {
    await registrarOperacion(auditoria, { tenantId: 'ta3', operation: 'CONSULTA', memberId: 'u8', tokens: 5, outcome: 'OK' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('siu.anonimizar', 'on', true)");
      await expect(client.query("UPDATE kn_audit SET tokens = 999 WHERE tenant_id = 'ta3'")).rejects.toThrow(/solo puede poner ANON/);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    const { rows } = await pool.query<{ tokens: string }>("SELECT tokens FROM kn_audit WHERE tenant_id = 'ta3'");
    expect(rows).toEqual([{ tokens: '5' }]);
  });

  it('derecho de supresion: borra aportes, revisiones y membresias del miembro; anonimiza su auditoria; conserva la de terceros', async () => {
    const T = 'te1';
    await insertarMembresia(T, 'u1', 'CONTRIBUTOR');
    await insertarMembresia(T, 'u2', 'REVIEWER');
    const aporteU1 = await insertarAporte(T, 'u1');
    const aporteU2 = await insertarAporte(T, 'u2');
    await insertarRevision(aporteU1, 'u2'); // revision de tercero sobre aporte del sujeto: se borra
    await insertarRevision(aporteU2, 'u1'); // revision del sujeto sobre aporte de tercero: se borra
    await registrarOperacion(auditoria, { tenantId: T, operation: 'CONSULTA', scope: 'COURSE', memberId: 'u1', tokens: 12, costMicros: 300, outcome: 'OK' });
    await registrarOperacion(auditoria, { tenantId: T, operation: 'CONSULTA', scope: 'COURSE', memberId: 'u2', tokens: 7, costMicros: 100, outcome: 'OK' });
    // Otro tenant con el mismo member_id: no se toca.
    await insertarMembresia('te1b', 'u1', 'READER');

    const r = await suprimirSujeto(pool as unknown as KnowledgeDb, T, 'u1');
    expect(r).toEqual({ revisionesBorradas: 2, aportesBorrados: 1, membresiasBorradas: 1, auditoriasAnonimizadas: 1, epoch: 1 });

    const { rows: aportes } = await pool.query('SELECT id FROM kn_contribution WHERE tenant_id = $1 AND author_id = $2', [T, 'u1']);
    expect(aportes).toHaveLength(0);
    const { rows: restantes } = await pool.query('SELECT id FROM kn_contribution WHERE tenant_id = $1 AND id = $2', [T, aporteU2]);
    expect(restantes).toHaveLength(1);
    const { rows: revs } = await pool.query('SELECT contribution_id FROM kn_review WHERE reviewer_id = $1 OR contribution_id = $2', ['u1', aporteU1]);
    expect(revs).toHaveLength(0);
    const { rows: mem } = await pool.query('SELECT tenant_id FROM kn_membership WHERE member_id = $1 ORDER BY tenant_id', ['u1']);
    expect(mem).toEqual([{ tenant_id: 'te1b' }]);

    const { rows: audit } = await pool.query<{ actor_hash: string; tokens: string; cost_micros: string }>(
      "SELECT actor_hash, tokens, cost_micros FROM kn_audit WHERE tenant_id = $1 AND operation = 'CONSULTA' ORDER BY id",
      [T],
    );
    expect(audit).toEqual([
      { actor_hash: VALOR_ANONIMO, tokens: '12', cost_micros: '300' },
      { actor_hash: hashSujeto(T, 'u2'), tokens: '7', cost_micros: '100' },
    ]);
    const { rows: borrado } = await pool.query("SELECT actor_hash, subject_hash, outcome FROM kn_audit WHERE tenant_id = $1 AND operation = 'BORRADO_SUJETO'", [T]);
    expect(borrado).toEqual([{ actor_hash: VALOR_ANONIMO, subject_hash: VALOR_ANONIMO, outcome: 'OK' }]);
    const { rows: rastro } = await pool.query('SELECT 1 FROM kn_audit WHERE actor_hash = $1 OR subject_hash = $1', [hashSujeto(T, 'u1')]);
    expect(rastro).toHaveLength(0);
  });

  it('borrado idempotente: segunda supresion no encuentra datos y el epoch sigue subiendo', async () => {
    const r = await suprimirSujeto(pool as unknown as KnowledgeDb, 'te1', 'u1');
    expect(r).toMatchObject({ revisionesBorradas: 0, aportesBorrados: 0, membresiasBorradas: 0, auditoriasAnonimizadas: 0, epoch: 2 });
  });

  it('retractarAporte sube el ACL epoch del tenant tras persistir (regresion C03)', async () => {
    const T = 'tep';
    await pool.query("INSERT INTO kn_membership (id, tenant_id, scope, scope_id, member_id, role) VALUES ($1, $2, 'COURSE', 'c1', 'autor', 'CONTRIBUTOR')", [randomUUID(), T]);
    expect(await repo.epoch(T)).toBe(0);

    const aportes = new Map<string, Aporte>();
    const store: AlmacenAportes = {
      async insertar(a) {
        aportes.set(a.id, a);
      },
      async obtener(id) {
        return aportes.get(id);
      },
      async actualizar(a, revisionEsperada) {
        const actual = aportes.get(a.id);
        if (!actual || actual.revision !== revisionEsperada) return false;
        aportes.set(a.id, a);
        return true;
      },
    };
    const aporte: Aporte = { id: 'ap-ep', tenantId: T, scope: 'COURSE', scopeId: 'c1', autorId: 'autor', cuerpo: 'Resumen sintetico', licencia: 'CC-BY-4.0', estado: 'APPROVED', revision: 1, revisores: ['rev'] };
    await store.insertar(aporte);

    const ret = await retractarAporte(store, repo, { tenantId: T, memberId: 'autor' }, 'ap-ep', 1, (t) => repo.incrementarEpoch(t));
    expect(ret.ok && ret.valor.estado).toBe('RETRACTED');
    expect(await repo.epoch(T)).toBe(1);

    // Conflicto de revision: no sube el epoch.
    const conflicto = await retractarAporte(store, repo, { tenantId: T, memberId: 'autor' }, 'ap-ep', 1, (t) => repo.incrementarEpoch(t));
    expect(conflicto).toEqual({ ok: false, error: 'CONFLICTO_REVISION' });
    expect(await repo.epoch(T)).toBe(1);
  });
});
