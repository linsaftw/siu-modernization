// D02: baseline rojo -> parche verde con fixture SINTETICO aislado; hash de test; timeout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { redGreen, validateTestFile } from '../runner.mts';

const TEST_SRC = `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suma } from './impl.mjs';
test('suma 1+2 = 3', () => assert.equal(suma(1, 2), 3));
`;

function fixture(implSrc: string): { base: string; patched: string; roots: string[] } {
  const root = mkdtempSync(join(tmpdir(), 'factory-d02-'));
  const base = join(root, 'base');
  const patched = join(root, 'patched');
  for (const d of [base, patched]) {
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, 'suma.test.mjs'), TEST_SRC);
  }
  writeFileSync(join(base, 'impl.mjs'), 'export const suma = (a, b) => a;\n');
  writeFileSync(join(patched, 'impl.mjs'), implSrc);
  return { base, patched, roots: [root] };
}

test('D02 baseline rojo y parche verde -> PASS etiquetado sintetico', async () => {
  const f = fixture('export const suma = (a, b) => a + b;\n');
  const v = await redGreen({
    label: 'synthetic', baselineDir: f.base, patchedDir: f.patched,
    testRel: 'suma.test.mjs', allowedRoots: f.roots,
  });
  assert.equal(v.verdict, 'PASS', v.reason);
  assert.equal(v.label, 'synthetic');
  assert.ok((v.red?.tap.fail ?? 0) >= 1);
  assert.ok((v.green?.tap.pass ?? 0) >= 1);
});

test('D02 parche que no arregla -> FAIL', async () => {
  const f = fixture('export const suma = (a, b) => 0;\n');
  const v = await redGreen({
    label: 'synthetic', baselineDir: f.base, patchedDir: f.patched,
    testRel: 'suma.test.mjs', allowedRoots: f.roots,
  });
  assert.equal(v.verdict, 'FAIL');
});

test('D02 baseline que ya pasa no reproduce el bug -> INVALID', async () => {
  const f = fixture('export const suma = (a, b) => a + b;\n');
  writeFileSync(join(f.base, 'impl.mjs'), 'export const suma = (a, b) => a + b;\n');
  const v = await redGreen({
    label: 'synthetic', baselineDir: f.base, patchedDir: f.patched,
    testRel: 'suma.test.mjs', allowedRoots: f.roots,
  });
  assert.equal(v.verdict, 'INVALID');
});

test('D02 test debilitado (hash distinto) -> INVALID', async () => {
  const f = fixture('export const suma = (a, b) => a + b;\n');
  writeFileSync(join(f.patched, 'suma.test.mjs'), TEST_SRC.replace('= 3', '= 3 || true'));
  const v = await redGreen({
    label: 'synthetic', baselineDir: f.base, patchedDir: f.patched,
    testRel: 'suma.test.mjs', allowedRoots: f.roots,
  });
  assert.equal(v.verdict, 'INVALID');
  assert.match(v.reason, /debilitado/);
});

test('D02 timeout -> FAIL sin colgar el proceso', async () => {
  const f = fixture('export const suma = (a, b) => a + b;\n');
  const v = await redGreen({
    label: 'synthetic', baselineDir: f.base, patchedDir: f.patched,
    testRel: 'suma.test.mjs', allowedRoots: f.roots, timeoutMs: 1,
  });
  assert.equal(v.verdict, 'FAIL');
  assert.equal(v.reason, 'timeout');
});

test('D02 solo se ejecutan archivos de test dentro de raices permitidas', () => {
  const f = fixture('');
  assert.ok(validateTestFile(join(f.base, 'impl.mjs'), f.roots).length > 0);
  assert.ok(validateTestFile('relativo.test.mjs', f.roots).length > 0);
});
