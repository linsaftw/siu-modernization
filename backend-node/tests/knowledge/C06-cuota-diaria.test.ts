import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RepositorioKnowledge, type KnowledgeDb } from '../../src/modules/knowledge/repositorio.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

// C06: cuota diaria por tenant sobre PostgreSQL real (kn_usage, bloqueo de fila).
// Auditoria y borrado de datos de conocimiento NO existen en el modulo: no se prueban aqui (gap documentado).
// Datos sinteticos: tenant tc06, dia 2026-12-05.

const T = 'tc06';
const DIA = '2026-12-05';

describe('C06 cuota diaria de llamadas y tokens (PostgreSQL real)', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;
  let repo: RepositorioKnowledge;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 8 });
    repo = new RepositorioKnowledge(pool as unknown as KnowledgeDb);
  });

  afterAll(async () => {
    await pool?.end();
    await db?.cerrar();
  });

  it('agotar llamadas: la llamada que excede no consume ni altera el uso', async () => {
    const limites = { llamadasDia: 1, tokensDia: 100 };
    expect(await repo.consumirCuotaDiaria(T, DIA, 40, limites)).toEqual({ ok: true });
    expect(await repo.consumirCuotaDiaria(T, DIA, 1, limites)).toEqual({ ok: false, motivo: 'CUOTA_LLAMADAS' });
    const { rows } = await pool.query<{ calls: number; tokens: string }>('SELECT calls, tokens FROM kn_usage WHERE tenant_id = $1 AND day = $2', [T, DIA]);
    expect(rows).toEqual([{ calls: 1, tokens: '40' }]);
  });

  it('agotar tokens: rechaza sin consumir llamadas ni tokens', async () => {
    const t = 'tc06b';
    const limites = { llamadasDia: 10, tokensDia: 100 };
    expect(await repo.consumirCuotaDiaria(t, DIA, 150, limites)).toEqual({ ok: false, motivo: 'CUOTA_TOKENS' });
    expect(await repo.consumirCuotaDiaria(t, DIA, 100, limites)).toEqual({ ok: true });
    const { rows } = await pool.query<{ calls: number; tokens: string }>('SELECT calls, tokens FROM kn_usage WHERE tenant_id = $1 AND day = $2', [t, DIA]);
    expect(rows).toEqual([{ calls: 1, tokens: '100' }]);
  });

  it('concurrencia: 20 peticiones simultaneas con cupo 5 conceden exactamente 5', async () => {
    const t = 'tc06c';
    const limites = { llamadasDia: 5, tokensDia: 1_000_000 };
    const decisiones = await Promise.all(Array.from({ length: 20 }, () => repo.consumirCuotaDiaria(t, DIA, 10, limites)));
    expect(decisiones.filter((d) => d.ok).length).toBe(5);
    const { rows } = await pool.query<{ calls: number; tokens: string }>('SELECT calls, tokens FROM kn_usage WHERE tenant_id = $1 AND day = $2', [t, DIA]);
    expect(rows).toEqual([{ calls: 5, tokens: '50' }]);
  });

  it('cuota es por tenant y por dia: otro dia o tenant parte de cero', async () => {
    const limites = { llamadasDia: 1, tokensDia: 100 };
    expect(await repo.consumirCuotaDiaria(T, '2026-12-06', 10, limites)).toEqual({ ok: true });
    expect(await repo.consumirCuotaDiaria('tc06d', DIA, 10, limites)).toEqual({ ok: true });
  });
});
