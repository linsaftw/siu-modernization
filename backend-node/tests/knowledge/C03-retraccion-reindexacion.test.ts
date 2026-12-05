import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RepositorioKnowledge, type KnowledgeDb } from '../../src/modules/knowledge/repositorio.js';
import { buscarConocimiento, crearCache } from '../../src/modules/knowledge/memoria/busqueda.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

// C03: retraccion y reindexacion sobre PostgreSQL real (kn_contribution, kn_membership, kn_acl_epoch).
// Ruta de produccion: repo.revisar + incrementarEpoch (como la ruta /reviews) y repo.retractar.
// Datos sinteticos: tenant tc03, scope NATIONAL/mat.

const T = 'tc03';
const CUERPO = 'Sintetico: la integral definida mide el area bajo la curva.';

describe('C03 retraccion y reindexacion (PostgreSQL real)', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let repo: RepositorioKnowledge;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 4 });
    repo = new RepositorioKnowledge(pool as unknown as KnowledgeDb);
    for (const [miembro, rol] of [['autor', 'CONTRIBUTOR'], ['rev', 'REVIEWER'], ['lector', 'READER']] as const) {
      await pool.query(
        "INSERT INTO kn_membership (id, tenant_id, scope, scope_id, member_id, role) VALUES ($1, $2, 'NATIONAL', 'mat', $3, $4)",
        [randomUUID(), T, miembro, rol],
      );
    }
  });

  afterAll(async () => {
    await pool?.end();
    await db?.cerrar();
  });

  it('aporte aprobado se reindexa (aparece) y al retractarlo desaparece aunque haya cache previa', async () => {
    const id = randomUUID();
    const cache = crearCache(20);
    const p = { tenantId: T, memberId: 'lector' };
    const buscar = () => buscarConocimiento({ acl: repo, recuperacion: repo, cache }, p, 'NATIONAL', 'mat', 'integral');

    await repo.insertarAporte({ id, tenantId: T, scope: 'NATIONAL', scopeId: 'mat', authorId: 'autor', body: CUERPO, license: 'CC-BY-4.0' });
    // Antes de aprobar: resultado vacio que queda en cache.
    const antes = await buscar();
    expect(antes.ok && antes.fragmentos.length).toBe(0);

    // Aprobacion: la ruta sube el epoch para reindexar.
    const aprobado = await repo.revisar(T, id, 'rev', 'APPROVE', 0);
    expect(aprobado).toEqual({ estado: 'APPROVED', revision: 1 });
    await repo.incrementarEpoch(T);

    const tras = await buscar();
    expect(tras.ok && tras.desdeCache).toBe(false);
    expect(tras.ok && tras.fragmentos.map((f) => f.texto)).toEqual([CUERPO]);

    // Segunda consulta identica: ahora si sirve desde cache (mismo epoch).
    const cacheHit = await buscar();
    expect(cacheHit.ok && cacheHit.desdeCache).toBe(true);

    // Retractacion: el repositorio marca RETRACTED y sube el epoch en la misma transaccion.
    const ret = await repo.retractar(T, id);
    expect(ret?.epoch).toBeGreaterThan(0);
    const despues = await buscar();
    expect(despues.ok && despues.desdeCache).toBe(false);
    expect(despues.ok && despues.fragmentos.length).toBe(0);

    const { rows } = await pool.query<{ status: string }>('SELECT status FROM kn_contribution WHERE id = $1', [id]);
    expect(rows[0]?.status).toBe('RETRACTED');
  });

  it('un aporte retractado no se puede revisar ni aprobar de nuevo', async () => {
    const id = randomUUID();
    await repo.insertarAporte({ id, tenantId: T, scope: 'NATIONAL', scopeId: 'mat', authorId: 'autor', body: CUERPO, license: 'CC0-1.0' });
    expect(await repo.retractar(T, id)).toBeDefined();
    expect(await repo.revisar(T, id, 'rev', 'APPROVE', 1)).toBeUndefined();
    expect(await repo.retractar(T, id)).toBeUndefined();
  });
});
