import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from '../../backend-node/node_modules/pg/lib/index.js';
import { migrate, loadMigrations } from '../../backend-node/dist/platform/db/migrador/index.js';

// B3-W02: V601/V602 borran filas sin tenant asignable. El migrador no puede aplicarlas
// sin una decision explicita y un backup verificado. Los archivos SQL no se tocan.
export const CODIGO_BLOQUEO = 3;
export const TOKEN_CONFIRMACION = 'PERDIDA_DATOS_ARAUCANO';
export const TABLAS_PROTEGIDAS = Object.freeze([
  'araucano_exportacion',
  'araucano_fuente_registro',
  'araucano_titulo',
  'araucano_institucion',
]);
const VERSIONES_PROTEGIDAS = [601, 602];
const LOCK = [1397312844, 1];
const SQL_COLUMNAS = `SELECT table_name, bool_or(column_name = 'institucion') AS tiene_institucion
  FROM information_schema.columns
  WHERE table_schema = current_schema() AND table_name = ANY($1::text[])
  GROUP BY table_name`;

export function evaluarRiesgo(conteos = {}, columnasPorTabla = new Map()) {
  const tablas = TABLAS_PROTEGIDAS.filter((tabla) => Number(conteos[tabla] ?? 0) > 0);
  const sinTenant = tablas.filter((tabla) => columnasPorTabla.get(tabla) !== true);
  return { enRiesgo: tablas.length > 0, tablas, sinTenant };
}

export function construirQueryConteos(tablas = TABLAS_PROTEGIDAS) {
  for (const tabla of tablas) {
    if (!/^[a-z][a-z0-9_]*$/.test(tabla)) throw new Error(`nombre de tabla invalido: ${tabla}`);
  }
  const columnas = tablas.map((tabla, indice) =>
    `CASE WHEN to_regclass($${indice + 1}) IS NULL THEN 0 ELSE (SELECT count(*) FROM ${tabla}) END AS "${tabla}"`);
  return { sql: `SELECT ${columnas.join(', ')}`, parametros: [...tablas] };
}

export function mensajeBloqueo(resumen) {
  return [
    `NO-MIGRAR (exit ${CODIGO_BLOQUEO}): V601/V602 borrarian filas sin tenant asignable.`,
    `  tablas con filas: ${resumen.tablas.join(', ') || '(ninguna)'}`,
    ...(resumen.sinTenant.length ? [`  sin columna institucion: ${resumen.sinTenant.join(', ')}`] : []),
    '  No se aplico ninguna migracion (ni parcial).',
    '  Ruta preservando: scripts/db/upgrade-preflight.sh con tenant explicito (sin inventar valores).',
    '  Alternativa auditada: SIU_MIGRAR_CONFIRM=PERDIDA_DATOS_ARAUCANO y SIU_MIGRAR_BACKUP=<dump verificado>.',
  ].join('\n');
}

async function sha256Archivo(ruta) {
  const hash = createHash('sha256');
  for await (const bloque of createReadStream(ruta)) hash.update(bloque);
  return hash.digest('hex');
}

export async function verificarBackup(ruta) {
  if (typeof ruta !== 'string' || ruta.trim() === '') {
    return { ok: false, motivo: 'falta SIU_MIGRAR_BACKUP (ruta del dump verificado)' };
  }
  let info;
  try {
    info = await stat(ruta);
  } catch {
    return { ok: false, motivo: `backup no accesible: ${ruta}` };
  }
  if (!info.isFile() || info.size <= 0) {
    return { ok: false, motivo: `backup no es un archivo no vacio: ${ruta}` };
  }
  let cabecera;
  try {
    const handle = await open(ruta, 'r');
    try {
      const buffer = Buffer.alloc(Math.min(4096, info.size));
      const lectura = await handle.read(buffer, 0, buffer.length, 0);
      cabecera = buffer.subarray(0, lectura.bytesRead).toString('latin1');
    } finally {
      await handle.close();
    }
  } catch {
    return { ok: false, motivo: `no se pudo leer el backup: ${ruta}` };
  }
  const custom = cabecera.startsWith('PGDMP');
  const plano = /pg_dump|PostgreSQL database dump/i.test(cabecera);
  if (!custom && !plano) return { ok: false, motivo: `formato de backup no reconocido: ${ruta}` };
  let sidecar;
  try {
    sidecar = await readFile(`${ruta}.sha256`, 'utf8');
  } catch {
    return {
      ok: false,
      motivo: `falta el sidecar ${ruta}.sha256; generarlo con scripts/db/backup.sh antes de autorizar V601/V602`,
    };
  }
  const esperado = sidecar.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (!/^[0-9a-f]{64}$/.test(esperado)) {
    return { ok: false, motivo: `sidecar ${ruta}.sha256 con formato invalido: se esperaba hex de 64 caracteres` };
  }
  const sha256 = await sha256Archivo(ruta);
  if (esperado !== sha256) {
    return { ok: false, motivo: `sha256 del backup no coincide: ${ruta} (regenerar backup y sidecar)` };
  }
  return { ok: true, ruta, bytes: info.size, formato: custom ? 'custom' : 'plain', sha256 };
}

export async function leerAutorizacion(entorno = process.env) {
  const confirmacion = entorno.SIU_MIGRAR_CONFIRM ?? entorno.CONFIRM ?? '';
  if (confirmacion !== TOKEN_CONFIRMACION) {
    return { autorizado: false, motivo: 'confirmacion ausente o distinta de PERDIDA_DATOS_ARAUCANO' };
  }
  const backup = await verificarBackup(entorno.SIU_MIGRAR_BACKUP ?? entorno.BACKUP_VERIFICADO);
  if (!backup.ok) return { autorizado: false, motivo: backup.motivo };
  return {
    autorizado: true,
    origen: entorno.SIU_MIGRAR_CONFIRM === TOKEN_CONFIRMACION ? 'SIU_MIGRAR_CONFIRM' : 'CONFIRM',
    backup,
  };
}

export function lineaAuditoria(resumen, autorizacion, fecha = new Date().toISOString()) {
  return JSON.stringify({
    evento: 'B3-W02-v601-v602-con-filas-confirmadas',
    fecha,
    confirmacion: autorizacion.origen,
    token: TOKEN_CONFIRMACION,
    backup: {
      ruta: autorizacion.backup.ruta,
      bytes: autorizacion.backup.bytes,
      formato: autorizacion.backup.formato,
      sha256: autorizacion.backup.sha256 ?? null,
    },
    tablas: resumen.tablas,
    sin_institucion: resumen.sinTenant,
  });
}

// El guardia se ejecuta dentro de la misma transaccion y del mismo client que migrate:
// se llama justo antes de enviar el SQL de V601/V602, nunca despues del BEGIN ajeno.
export function clienteConGuardia(cliente, migrations, verificar) {
  const sqlPorVersion = new Map(
    migrations.filter((migration) => VERSIONES_PROTEGIDAS.includes(migration.version))
      .map((migration) => [migration.sql, migration.version]),
  );
  return {
    async query(sql, parametros) {
      if (typeof sql === 'string' && sqlPorVersion.has(sql)) await verificar();
      return cliente.query(sql, parametros);
    },
    // migrate() cierra su propio pool ficticio; el client real se libera en main().
    async release() {},
  };
}

async function verificarEnCliente(cliente, autorizacion) {
  const consulta = construirQueryConteos();
  const conteo = await cliente.query(consulta.sql, consulta.parametros);
  const columnas = await cliente.query(SQL_COLUMNAS, [TABLAS_PROTEGIDAS]);
  const conteos = Object.fromEntries(
    TABLAS_PROTEGIDAS.map((tabla) => [tabla, Number(conteo.rows[0]?.[tabla] ?? 0)]),
  );
  const columnasPorTabla = new Map(columnas.rows.map((fila) => [fila.table_name, fila.tiene_institucion === true]));
  const resumen = evaluarRiesgo(conteos, columnasPorTabla);
  if (resumen.enRiesgo && !autorizacion.autorizado) {
    const error = new Error(mensajeBloqueo(resumen));
    error.codigo = CODIGO_BLOQUEO;
    throw error;
  }
  return resumen;
}

async function versionesAplicadas(cliente) {
  const historial = await cliente.query("SELECT to_regclass('public.flyway_schema_history') IS NOT NULL AS existe");
  if (historial.rows[0]?.existe !== true) return [];
  const filas = await cliente.query('SELECT version FROM flyway_schema_history WHERE success = true');
  return filas.rows.map((fila) => String(fila.version));
}

function mensajeErrorOperativo(error) {
  const crudo = error instanceof Error ? error.message : String(error ?? 'error desconocido');
  const limpio = crudo
    .replace(/postgres(?:ql)?:\/\/[^\s'"<>]+/gi, '<DSN-OCULTO>')
    .replace(/DATABASE_URL=[^\s]+/gi, 'DATABASE_URL=<oculto>')
    .slice(0, 400);
  return [
    'ERROR B3-W02-MIGRAR (exit 1): no se pudo verificar/aplicar el arbol de migraciones.',
    `  motivo: ${limpio}`,
    '  accion: revisar flyway_schema_history y el backup verificado antes de reintentar;',
    '          si hay cambios parciales, restaurar el dump en una base aislada y repetir el preflight.',
  ].join('\n');
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL es obligatorio; no se realizan cambios.');
    process.exitCode = 2;
    return;
  }
  const tope = process.env.SIU_MIGRAR_HASTA;
  let limite = null;
  if (tope !== undefined && tope !== '') {
    if (!/^\d+$/.test(tope)) {
      console.error(`SIU_MIGRAR_HASTA debe ser un entero de version; recibido '${tope}'.`);
      process.exitCode = 2;
      return;
    }
    limite = Number(tope);
  }
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  let cliente;
  try {
    cliente = await pool.connect();
    await cliente.query('SELECT pg_advisory_lock($1, $2)', LOCK);
    const todas = await loadMigrations(new URL('../../backend-node/db/canonico/', import.meta.url).pathname);
    const migrations = limite === null ? todas : todas.filter((migration) => migration.version <= limite);
    const aplicadas = await versionesAplicadas(cliente);
    let autorizacion = { autorizado: false };
    if (migrations.some((migration) =>
      VERSIONES_PROTEGIDAS.includes(migration.version) && !aplicadas.includes(String(migration.version)))) {
      // Chequeo temprano: si hay filas y falta autorizacion, migrate() ni se invoca.
      autorizacion = await leerAutorizacion();
      const resumen = await verificarEnCliente(cliente, autorizacion);
      if (resumen.enRiesgo && autorizacion.autorizado) {
        console.error(lineaAuditoria(resumen, autorizacion));
      }
    }
    const poolMismoCliente = {
      connect: async () => clienteConGuardia(cliente, migrations, async () => verificarEnCliente(cliente, autorizacion)),
    };
    await migrate(poolMismoCliente, migrations);
    const hasta = limite !== null ? ` (hasta V${limite})` : '';
    console.log(`Migraciones verificadas/aplicadas${hasta}: ${migrations.length} de ${todas.length}`);
  } catch (error) {
    if (error?.codigo === CODIGO_BLOQUEO) {
      console.error(error.message);
      process.exitCode = CODIGO_BLOQUEO;
    } else {
      console.error(mensajeErrorOperativo(error));
      process.exitCode = 1;
    }
  } finally {
    if (cliente) {
      try {
        await cliente.query('SELECT pg_advisory_unlock($1, $2)', LOCK);
      } catch {
        // El bloqueo se libera de todos modos al cerrar la conexion.
      }
      try {
        cliente.release();
      } catch {
        // La conexion ya fue devuelta; no ocultamos el error original.
      }
    }
    try {
      await pool.end();
    } catch {
      // No propagamos un segundo error que generaria stacktrace.
    }
  }
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) await main();
