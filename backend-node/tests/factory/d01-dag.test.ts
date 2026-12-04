// D01: DAG aciclico, paths dentro de whitelist, sin symlinks, owners y base sucia.
import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkDag, dirtyEntries } from '../../../scripts/factory/dag.mts';

const SHA = 'a'.repeat(40);
const repo = mkdtempSync(join(tmpdir(), 'd01-repo-'));
mkdirSync(join(repo, 'scripts/factory/real'), { recursive: true });
writeFileSync(join(repo, 'scripts/factory/real/x.mts'), '');
symlinkSync('/etc', join(repo, 'scripts/factory/enlace'));
const opts = { repoRoot: repo, whitelist: ['scripts/factory/'] };
const owners = { 'agente-a': ['scripts/factory/'], 'agente-b': ['scripts/factory/'] };

describe('D01 DAG y ownership', () => {
  it('ordena un DAG aciclico (A antes de B)', () => {
    const r = checkDag({ base_sha: SHA, owners, tasks: [
      { id: 'B', owner: 'agente-b', deps: ['A'], paths: ['scripts/factory/real/x.mts'] },
      { id: 'A', owner: 'agente-a', deps: [], paths: ['scripts/factory/real/x.mts'] },
    ] }, opts);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.order.indexOf('A')).toBeLessThan(r.order.indexOf('B'));
  });

  it('rechaza ciclos', () => {
    const r = checkDag({ base_sha: SHA, owners, tasks: [
      { id: 'A', owner: 'agente-a', deps: ['B'], paths: ['scripts/factory/real/x.mts'] },
      { id: 'B', owner: 'agente-b', deps: ['A'], paths: ['scripts/factory/real/x.mts'] },
    ] }, opts);
    expect(r.ok).toBe(false);
  });

  it('rechaza paths fuera de la whitelist', () => {
    const errs = checkDag({ base_sha: SHA, owners, tasks: [
      { id: 'A', owner: 'agente-a', deps: [], paths: ['backend/src/main/x.java'] },
    ] }, opts);
    expect(errs.ok).toBe(false);
  });

  it('rechaza paths que pasan por symlink', () => {
    const errs = checkDag({ base_sha: SHA, owners, tasks: [
      { id: 'A', owner: 'agente-a', deps: [], paths: ['scripts/factory/enlace/passwd'] },
    ] }, opts);
    expect(errs.ok).toBe(false);
  });

  it('dirtyEntries lista cambios sin commitear', () => {
    const d = dirtyEntries(' M scripts/factory/dag.mts\n?? scripts/factory/nuevo.mts\n');
    expect(d.length).toBeGreaterThanOrEqual(2);
  });
});
