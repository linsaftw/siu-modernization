import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CODIGO_BLOQUEO,
  TABLAS_PROTEGIDAS,
  TOKEN_CONFIRMACION,
  clienteConGuardia,
  construirQueryConteos,
  evaluarRiesgo,
  leerAutorizacion,
  lineaAuditoria,
  mensajeBloqueo,
  verificarBackup,
} from '../../../scripts/db/migrar.mjs';

const SQL_V601 = '-- V601 sintetico\nDELETE FROM araucano_exportacion;';
const SQL_V602 = '-- V602 sintetico\nDELETE FROM araucano_institucion;';
const temporales: string[] = [];

afterEach(async () => {
  await Promise.all(temporales.splice(0).map((directorio) => rm(directorio, { recursive: true, force: true })));
});

function clienteFalso() {
  const enviadas: string[] = [];
  return {
    enviadas,
    query: async (sql: string) => {
      enviadas.push(sql);
      return { rows: [] };
    },
  };
}

describe('B3-W02: guardia de integridad antes de V601/V602', () => {
  it('base vacia: no hay riesgo, se verifica dentro de la tx y el SQL se reenvia', async () => {
    const cliente = clienteFalso();
    const verificar = vi.fn(async () => evaluarRiesgo({}));
    const envuelto = clienteConGuardia(cliente, [{ version: 601, sql: SQL_V601 }], verificar);
    await envuelto.query('BEGIN');
    await envuelto.query(SQL_V601);
    await envuelto.query('COMMIT');
    expect(verificar).toHaveBeenCalledTimes(1);
    expect(cliente.enviadas).toEqual(['BEGIN', SQL_V601, 'COMMIT']);
  });

  it('base con filas: bloquea con codigo propio antes de enviar SQL (sin modificacion)', async () => {
    const resumen = evaluarRiesgo({
      araucano_exportacion: 1,
      araucano_fuente_registro: 2,
      araucano_titulo: 0,
      araucano_institucion: 0,
    });
    expect(resumen).toMatchObject({ enRiesgo: true, tablas: ['araucano_exportacion', 'araucano_fuente_registro'] });
    expect(mensajeBloqueo(resumen)).toContain(`exit ${CODIGO_BLOQUEO}`);
    expect(mensajeBloqueo(resumen)).toContain('sin columna institucion');
    const cliente = clienteFalso();
    const verificar = vi.fn(async () => {
      throw Object.assign(new Error(mensajeBloqueo(resumen)), { codigo: CODIGO_BLOQUEO });
    });
    const envuelto = clienteConGuardia(cliente, [{ version: 602, sql: SQL_V602 }], verificar);
    await expect(envuelto.query(SQL_V602)).rejects.toMatchObject({ codigo: CODIGO_BLOQUEO });
    expect(cliente.enviadas).toEqual([]);
  });

  it('confirmacion explicita con backup verificado: audita y permite la ruta segura', async () => {
    const directorio = await mkdtemp(join(tmpdir(), 'siu-backup-'));
    temporales.push(directorio);
    const dump = join(directorio, 'pre-upgrade.dump');
    const contenido = Buffer.from('PGDMP\x01\x00backup sintetico');
    await writeFile(dump, contenido);
    await writeFile(`${dump}.sha256`, `${createHash('sha256').update(contenido).digest('hex')}  pre-upgrade.dump\n`);
    const autorizacion = await leerAutorizacion({
      SIU_MIGRAR_CONFIRM: TOKEN_CONFIRMACION,
      SIU_MIGRAR_BACKUP: dump,
    });
    expect(autorizacion).toMatchObject({ autorizado: true, origen: 'SIU_MIGRAR_CONFIRM', backup: { formato: 'custom' } });
    const resumen = evaluarRiesgo({ araucano_titulo: 3 }, new Map([['araucano_titulo', true]]));
    const auditoria = lineaAuditoria(resumen, autorizacion, '2026-12-07T00:00:00.000Z');
    expect(JSON.parse(auditoria)).toMatchObject({
      evento: 'B3-W02-v601-v602-con-filas-confirmadas',
      confirmacion: 'SIU_MIGRAR_CONFIRM',
      token: TOKEN_CONFIRMACION,
      tablas: ['araucano_titulo'],
      backup: { sha256: createHash('sha256').update(contenido).digest('hex') },
    });
    expect(auditoria).not.toContain('postgresql://');
    const cliente = clienteFalso();
    const envuelto = clienteConGuardia(cliente, [{ version: 602, sql: SQL_V602 }], async () => resumen);
    await envuelto.query(SQL_V602);
    expect(cliente.enviadas).toEqual([SQL_V602]);
  });

  it('sha256 del backup no coincide: no autoriza', async () => {
    const directorio = await mkdtemp(join(tmpdir(), 'siu-backup-sha-'));
    temporales.push(directorio);
    const dump = join(directorio, 'pre-upgrade.dump');
    await writeFile(dump, Buffer.from('PGDMP\x01\x00backup sintetico'));
    await writeFile(`${dump}.sha256`, `${'0'.repeat(64)}  pre-upgrade.dump\n`);
    const resultado = await leerAutorizacion({
      SIU_MIGRAR_CONFIRM: TOKEN_CONFIRMACION,
      SIU_MIGRAR_BACKUP: dump,
    });
    expect(resultado).toMatchObject({ autorizado: false });
    expect(resultado.motivo).toContain('sha256');
  });

  it('cabecera PGDMP sin sidecar sha256: bloquea y no autoriza', async () => {
    const directorio = await mkdtemp(join(tmpdir(), 'siu-backup-sin-sidecar-'));
    temporales.push(directorio);
    const dump = join(directorio, 'pre-upgrade.dump');
    await writeFile(dump, Buffer.from('PGDMP\x01\x00backup sintetico'));
    const verificado = await verificarBackup(dump);
    expect(verificado).toMatchObject({ ok: false });
    expect(verificado.motivo).toContain('sidecar');
    expect(verificado.motivo).toContain('backup.sh');
    const autorizacion = await leerAutorizacion({
      SIU_MIGRAR_CONFIRM: TOKEN_CONFIRMACION,
      SIU_MIGRAR_BACKUP: dump,
    });
    expect(autorizacion.autorizado).toBe(false);
  });

  it('sidecar con formato invalido: bloquea aunque la cabecera sea valida', async () => {
    const directorio = await mkdtemp(join(tmpdir(), 'siu-backup-formato-'));
    temporales.push(directorio);
    const dump = join(directorio, 'pre-upgrade.dump');
    await writeFile(dump, Buffer.from('PGDMP\x01\x00backup sintetico'));
    await writeFile(`${dump}.sha256`, 'no-es-hex\n');
    const verificado = await verificarBackup(dump);
    expect(verificado).toMatchObject({ ok: false });
    expect(verificado.motivo).toContain('formato invalido');
    expect(verificado.motivo).toContain('64 caracteres');
  });

  it('sidecar valido: autoriza y devuelve el hash calculado', async () => {
    const directorio = await mkdtemp(join(tmpdir(), 'siu-backup-ok-'));
    temporales.push(directorio);
    const dump = join(directorio, 'pre-upgrade.dump');
    const contenido = Buffer.from('PGDMP\x01\x00backup sintetico');
    const hash = createHash('sha256').update(contenido).digest('hex');
    await writeFile(dump, contenido);
    await writeFile(`${dump}.sha256`, `${hash}  pre-upgrade.dump\n`);
    const verificado = await verificarBackup(dump);
    expect(verificado).toMatchObject({ ok: true, bytes: contenido.length, formato: 'custom', sha256: hash });
  });

  it('confirmacion incompleta o backup ausente no autoriza', async () => {
    expect((await leerAutorizacion({ CONFIRM: 'otro-valor' })).autorizado).toBe(false);
    const sinBackup = await leerAutorizacion({ SIU_MIGRAR_CONFIRM: TOKEN_CONFIRMACION });
    expect(sinBackup).toMatchObject({ autorizado: false });
    expect(sinBackup.motivo).toContain('SIU_MIGRAR_BACKUP');
  });

  it('consulta de conteos usa parametros y rechaza nombres de tabla inyectados', () => {
    const consulta = construirQueryConteos();
    expect(consulta.parametros).toEqual([...TABLAS_PROTEGIDAS]);
    expect(consulta.sql).toContain('to_regclass($1)');
    expect(consulta.sql).toContain('to_regclass($4)');
    expect(() => construirQueryConteos(['araucano_; DROP TABLE x'])).toThrow('nombre de tabla invalido');
  });
});
