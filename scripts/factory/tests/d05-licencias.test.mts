// D05 SBOM/licencias: verificador sobre los SBOM reales (positivo) y sobre casos sinteticos (negativos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkLicenses, isForbidden, type SbomDoc } from '../licenses.mts';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const readSbom = (f: string, project: string): SbomDoc => {
  const j = JSON.parse(readFileSync(join(ROOT, 'docs/release', f), 'utf8'));
  return { project, components: j.components };
};
const MD = readFileSync(join(ROOT, 'docs/release/LICENCIAS.md'), 'utf8');
const sbomsReales = (): SbomDoc[] => [readSbom('sbom-backend-node.json', 'backend-node'), readSbom('sbom-frontend.json', 'frontend')];

test('D05 licencias positivo: SBOM reales sin licencias prohibidas ni componentes sin licencia', () => {
  assert.deepEqual(checkLicenses(sbomsReales(), MD), []);
});

test('D05 licencias negativo: GPL-3.0 en un componente falla', () => {
  const e = checkLicenses([{ project: 'p', components: [{ name: 'x', version: '1', licenses: [{ license: { id: 'GPL-3.0-only' } }] }] }], 'GPL-3.0-only MIT');
  assert.ok(e.some((m) => m.includes('licencia no permitida GPL-3.0-only')), e.join('|'));
});

test('D05 licencias negativo: AGPL y SSPL fallan', () => {
  assert.equal(isForbidden('AGPL-3.0-or-later'), true);
  assert.equal(isForbidden('SSPL-1.0'), true);
});

test('D05 licencias negativo: componente sin licencia falla', () => {
  const e = checkLicenses([{ project: 'p', components: [{ name: 'huerfano', version: '0.1' }] }], 'MIT');
  assert.ok(e.some((m) => m.includes('sin licencia declarada')));
});

test('D05 licencias negativo: licencia del SBOM ausente de LICENCIAS.md falla', () => {
  const e = checkLicenses([{ project: 'p', components: [{ name: 'a', licenses: [{ license: { id: 'Unlicense' } }] }] }], 'MIT');
  assert.ok(e.some((m) => m.includes('Unlicense ausente')));
});

test('D05 licencias: OR con alternativa permitida pasa, AND con GPL falla', () => {
  assert.equal(isForbidden('MIT OR GPL-2.0-only'), false);
  assert.equal(isForbidden('MIT AND GPL-2.0-only'), true);
  assert.equal(isForbidden('GPL-2.0-only OR AGPL-3.0-only'), true);
});

test('D05 licencias: MPL-2.0 no es prohibida (copyleft debil, ver LICENCIAS.md)', () => {
  assert.equal(isForbidden('MPL-2.0'), false);
});
