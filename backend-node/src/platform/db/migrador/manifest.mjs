import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const dir = new URL('../../../../db/canonico/', import.meta.url);
const files = (await readdir(dir)).filter((name) => /^V\d+__.+\.sql$/.test(name)).sort((a, b) =>
  Number(a.match(/^V(\d+)/)[1]) - Number(b.match(/^V(\d+)/)[1]),
);
const entries = await Promise.all(files.map(async (name) => ({
  file: name,
  sha256: createHash('sha256').update(await readFile(join(dir.pathname, name))).digest('hex'),
})));
process.stdout.write(`${JSON.stringify(entries, null, 2)}\n`);
