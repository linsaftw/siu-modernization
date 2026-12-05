import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { flywayChecksum, loadMigrations } from '../../src/platform/db/migrador/index.js';

const temporary: string[] = [];
afterEach(async () => {
  await Promise.all(temporary.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('migrador canonico', () => {
  it('ordena por versión y rechaza versiones duplicadas', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'siu-migrations-'));
    temporary.push(directory);
    await writeFile(join(directory, 'V20__segunda.sql'), 'SELECT 2;');
    await writeFile(join(directory, 'V10__primera.sql'), 'SELECT 1;');
    expect((await loadMigrations(directory)).map(({ version }) => version)).toEqual([10, 20]);
    await writeFile(join(directory, 'V10__duplicada.sql'), 'SELECT 3;');
    await expect(loadMigrations(directory)).rejects.toThrow('version duplicada 10');
  });

  it('usa CRC32 compatible con el checksum conocido de Flyway', () => {
    expect(flywayChecksum('Hello')).toBe(4157704578 | 0);
  });
});
