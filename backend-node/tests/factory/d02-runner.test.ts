// D02: baseline rojo -> parche verde, test debilitado, timeout y raices permitidas.
import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { redGreen } from '../../../scripts/factory/runner.mts';

const TEST = `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const v = readFileSync(new URL('./valor.txt', import.meta.url), 'utf8').trim();
test('valor correcto', () => { assert.equal(v, 'ok'); });
`;

function checkout(valor: string, test = TEST): string {
  const dir = mkdtempSync(join(tmpdir(), 'd02-'));
  mkdirSync(join(dir, 'tests/factory'), { recursive: true });
  writeFileSync(join(dir, 'tests/factory/caso.test.mts'), test);
  writeFileSync(join(dir, 'tests/factory/valor.txt'), valor);
  return dir;
}

describe('D02 red -> green', () => {
  it('baseline rojo y parche verde da PASS con label synthetic', async () => {
    const baselineDir = checkout('bad');
    const patchedDir = checkout('ok');
    const v = await redGreen({ label: 'synthetic', baselineDir, patchedDir,
      testRel: 'tests/factory/caso.test.mts', allowedRoots: [join(baselineDir, 'tests/factory'), join(patchedDir, 'tests/factory')] });
    expect(v.verdict).toBe('PASS');
    expect(v.red?.tap.fail).toBeGreaterThan(0);
    expect(v.green?.exitCode).toBe(0);
  });

  it('si el baseline ya pasa el veredicto no es PASS', async () => {
    const baselineDir = checkout('ok');
    const patchedDir = checkout('ok');
    const v = await redGreen({ label: 'synthetic', baselineDir, patchedDir,
      testRel: 'tests/factory/caso.test.mts', allowedRoots: [join(baselineDir, 'tests/factory'), join(patchedDir, 'tests/factory')] });
    expect(v.verdict).not.toBe('PASS');
  });

  it('test debilitado (distinto entre checkouts) es INVALID', async () => {
    const baselineDir = checkout('bad');
    const patchedDir = checkout('ok', TEST.replace("assert.equal(v, 'ok')", 'assert.ok(true)'));
    const v = await redGreen({ label: 'synthetic', baselineDir, patchedDir,
      testRel: 'tests/factory/caso.test.mts', allowedRoots: [join(baselineDir, 'tests/factory'), join(patchedDir, 'tests/factory')] });
    expect(v.verdict).toBe('INVALID');
  });

  it('timeout se reporta y no es PASS', async () => {
    const slow = TEST.replace("test('valor correcto', () => { assert.equal(v, 'ok'); });",
      "test('lento', async () => { await new Promise((r) => setTimeout(r, 10000)); });");
    const baselineDir = checkout('bad', slow);
    const patchedDir = checkout('ok', slow);
    const v = await redGreen({ label: 'synthetic', baselineDir, patchedDir,
      testRel: 'tests/factory/caso.test.mts', allowedRoots: [join(baselineDir, 'tests/factory'), join(patchedDir, 'tests/factory')], timeoutMs: 1000 });
    expect(v.verdict).not.toBe('PASS');
    expect(v.red?.timedOut || v.green?.timedOut).toBe(true);
  });

  it('test fuera de las raices permitidas es INVALID', async () => {
    const baselineDir = checkout('bad');
    const patchedDir = checkout('ok');
    const v = await redGreen({ label: 'synthetic', baselineDir, patchedDir,
      testRel: 'tests/factory/caso.test.mts', allowedRoots: [join(baselineDir, 'otra-raiz')] });
    expect(v.verdict).toBe('INVALID');
  });
});
