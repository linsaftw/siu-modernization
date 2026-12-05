#!/usr/bin/env node
// Genera docs/release/LICENCIAS.md desde los SBOM CycloneDX. Uso: node scripts/release/licencias.mts [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLicenciasSync, checkLicenses, loadSboms, renderLicencias } from '../factory/licenses.mts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(ROOT, 'docs', 'release');
const target = join(dir, 'LICENCIAS.md');
const sboms = loadSboms(dir);

if (process.argv.includes('--check')) {
  const actual = readFileSync(target, 'utf8');
  const errors = [...checkLicenses(sboms, actual), ...checkLicenciasSync(sboms, actual)];
  if (errors.length > 0) {
    process.stderr.write(`${errors.join('\n')}\n`);
    process.exit(1);
  }
  process.stdout.write('LICENCIAS.md verificado contra SBOM\n');
} else {
  const md = renderLicencias(sboms);
  writeFileSync(target, md, 'utf8');
  const filas = md.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Proyecto')).length;
  process.stdout.write(`LICENCIAS.md generado: ${filas} filas desde ${sboms.length} SBOM\n`);
}
