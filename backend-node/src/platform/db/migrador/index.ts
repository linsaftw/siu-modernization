import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ConnectablePool, TxClient } from '../pool.js';

export interface Migration {
  version: number;
  description: string;
  name: string;
  sql: string;
  checksum: string;
}

export async function loadMigrations(directory: string): Promise<Migration[]> {
  const names = (await readdir(directory)).filter((name) => /^V\d+__.+\.sql$/.test(name));
  const migrations = await Promise.all(names.map(async (name) => {
    const match = /^V(\d+)__(.+)\.sql$/.exec(name);
    if (match?.[1] === undefined || match[2] === undefined) throw new Error(`nombre de migracion invalido ${name}`);
    const sql = await readFile(join(directory, name), 'utf8');
    return {
      version: Number(match[1]),
      description: match[2].replaceAll('_', ' '),
      name,
      sql,
      checksum: createHash('sha256').update(sql).digest('hex'),
    };
  }));
  migrations.sort((a, b) => a.version - b.version);
  for (let i = 1; i < migrations.length; i++) {
    const previa = migrations[i - 1];
    const actual = migrations[i];
    if (previa !== undefined && actual !== undefined && previa.version === actual.version) {
      throw new Error(`version duplicada ${actual.version}`);
    }
  }
  return migrations;
}

export async function migrate(pool: ConnectablePool, migrations: Migration[]): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1, $2)', [1397312844, 1]);
    try {
      await client.query(`CREATE TABLE IF NOT EXISTS flyway_schema_history (
        installed_rank integer NOT NULL PRIMARY KEY,
        version varchar(50),
        description varchar(200) NOT NULL,
        type varchar(20) NOT NULL,
        script varchar(1000) NOT NULL,
        checksum integer,
        installed_by varchar(100) NOT NULL DEFAULT current_user,
        installed_on timestamptz NOT NULL DEFAULT now(),
        execution_time integer NOT NULL DEFAULT 0,
        success boolean NOT NULL
      )`);
      const applied = await client.query('SELECT version, checksum, success FROM flyway_schema_history ORDER BY installed_rank') as {
        rows: Array<{ version: string | null; checksum: number | null; success: boolean }>;
      };
      if (applied.rows.some((row) => !row.success)) throw new Error('historia contiene migracion fallida; requiere revision manual');
      const pending = migrations.filter((migration) => !applied.rows.some((row) => row.version === String(migration.version)));
      for (const migration of migrations) {
        const row = applied.rows.find((item) => item.version === String(migration.version));
        if (row && row.checksum !== flywayChecksum(migration.sql)) throw new Error(`checksum distinto en V${migration.version}`);
      }
      if (pending.length && applied.rows.length) {
        const max = Math.max(...applied.rows.map((row) => Number(row.version ?? 0)));
        if (pending.some((migration) => migration.version < max)) throw new Error('hueco en historial de migraciones');
      }
      let rank = applied.rows.length ? Math.max(...applied.rows.map((_, index) => index + 1)) + 1 : 1;
      for (const migration of pending) {
        if (!/^(CREATE|ALTER|INSERT|UPDATE|DELETE|DROP|DO|COMMENT|GRANT|REVOKE|SET|SELECT|WITH)\b/i.test(sinComentariosIniciales(migration.sql))) {
          throw new Error(`SQL no reconocido en V${migration.version}`);
        }
        await inTransaction(client, async () => {
          await client.query(migration.sql);
          await client.query(
            `INSERT INTO flyway_schema_history (installed_rank, version, description, type, script, checksum, execution_time, success)
             VALUES ($1, $2, $3, 'SQL', $4, $5, 0, true)`,
            [rank++, String(migration.version), migration.description, migration.name, flywayChecksum(migration.sql)],
          );
        });
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1, $2)', [1397312844, 1]);
    }
  } finally {
    client.release();
  }
}

export function flywayChecksum(sql: string): number {
  let crc = 0xffffffff;
  for (const line of sql.split(/\r?\n/)) {
    const bytes = Buffer.from(line);
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = ((crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)) >>> 0;
    }
  }
  return (crc ^ 0xffffffff) | 0;
}

async function inTransaction(client: TxClient, action: () => Promise<void>): Promise<void> {
  await client.query('BEGIN');
  try {
    await action();
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

function sinComentariosIniciales(sql: string): string {
  let resto = sql.replace(/^﻿/, '');
  for (;;) {
    const siguiente = resto.replace(/^\s+/, '').replace(/^(--[^\n]*\n?|\/\*[\s\S]*?\*\/)/, '');
    if (siguiente === resto.replace(/^\s+/, '')) return siguiente;
    resto = siguiente;
  }
}
