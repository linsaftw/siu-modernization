#!/usr/bin/env node
// QA de upgrade V601/V602 (ADR 0017). Datos sinteticos. Crea sus propias bases y las borra al final.
// Uso: node scripts/db/upgrade-qa-v601.mjs   (env SIU_QA_ADMIN_URL opcional, default base local de prueba)
// Escribe evidencia en .artifacts/<RUN_ID>/. Salida 0 = sin perdida y rollback/restore verificados.
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(ROOT, 'backend-node/package.json'));
const pg = require('pg');

const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const RUN = process.env.RUN_ID || `upg601-${stamp}`;
const EV = path.join(ROOT, '.artifacts', RUN);
fs.mkdirSync(EV, { recursive: true });
const ADMIN = process.env.SIU_QA_ADMIN_URL || 'postgresql://siu_test:siu_test_local@127.0.0.1:55432/postgres';
const TENANT = 'QA-SINT-1';
const TAG = 'baseline-java-b1v1';
const MIGDIR = 'backend/src/main/resources/db/migration';
const ROLLDIR = path.join(ROOT, 'backend/src/main/resources/db/rollback');
const ident = RUN.replace(/-/g, '_');
const DB = { old: `${ident}_old`, ref: `${ident}_ref`, destr: `${ident}_destr`, pre: `${ident}_prerest`, post: `${ident}_postrest`, rb: `${ident}_rb`, v1500: `${ident}_v1500` };
const url = (db) => ADMIN.replace(/\/[^/]*$/, `/${db}`);
const log = (m) => console.log(`[${new Date().toISOString()}] ${m}`);

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
const migs = git('ls-tree', '-r', '--name-only', TAG, '--', MIGDIR).split('\n')
  .filter((f) => /\/V\d+__.*\.sql$/.test(f))
  .map((f) => {
    const name = path.basename(f);
    return { path: f, name, ver: parseInt(name.match(/^V(\d+)__/)[1], 10), desc: name.replace(/^V\d+__/, '').replace(/\.sql$/, '').replace(/_/g, ' ') };
  })
  .sort((a, b) => a.ver - b.ver);
const sqlOf = (m) => git('show', `${TAG}:${m.path}`);
const cks = (s) => createHash('sha256').update(s).digest().readInt32BE(0);

const HIST_DDL = `create table flyway_schema_history (installed_rank int primary key, version varchar(50), description varchar(200),
 type varchar(20), script varchar(1000), checksum int, installed_by varchar(100), installed_on timestamptz default now(),
 execution_time int, success boolean not null)`;

async function conn(db) {
  const c = new pg.Client({ connectionString: url(db) });
  await c.connect();
  return c;
}
async function admin(sql) {
  const c = new pg.Client({ connectionString: ADMIN });
  await c.connect();
  try { await c.query(sql); } finally { await c.end(); }
}
async function dropDb(db) {
  await admin(`drop database if exists ${db} with (force)`);
}

async function migrate(db, list) {
  const c = await conn(db);
  await c.query(HIST_DDL);
  let rank = 1;
  for (const m of list) {
    const s = sqlOf(m);
    await c.query('begin');
    try { await c.query(s); await c.query('commit'); }
    catch (e) { await c.query('rollback'); throw new Error(`${m.name} en ${db}: ${e.message}`); }
    await c.query(
      `insert into flyway_schema_history (installed_rank, version, description, type, script, checksum, installed_by, execution_time, success)
       values ($1,$2,$3,'SQL',$4,$5,'qa',0,true)`,
      [rank++, String(m.ver), m.desc, m.name, cks(s)],
    );
  }
  await c.end();
}

const SEED = `
insert into araucano_institucion (codigo, nombre, activa) values
 ('INST01','Institucion sintetica 1',true),('INST02','Institucion sintetica 2',true),('INST03','Institucion sintetica 3',false);
insert into araucano_titulo (codigo, nombre, activo)
 select 'T'||lpad(g::text,3,'0'), 'Titulo sintetico '||g, g % 4 <> 0 from generate_series(1,12) g;
insert into araucano_fuente_registro (periodo_anio, archivo, alumno_id, seq, codigo_titulo, anio_ingreso, tipo, fecha, origen)
 select 2027, (array[0,1,2,3,13])[1 + g % 5], 'ALU-'||lpad(g::text,6,'0'), 1 + g % 3,
        'T'||lpad((g % 12 + 1)::text,3,'0'), 2020 + g % 5, 'REGISTRO-SINT', date '2027-03-01' + g, 'SINTETICO'
 from generate_series(1,60) g;
insert into araucano_exportacion (periodo_anio, archivo, layout_version, codificacion, registros, sha256, contenido, completado_en)
 select 2027, a, 'PROVISIONAL-V0', 'utf8', 20, repeat('a',64), convert_to('sintetico '||a,'UTF8'), now()
 from unnest(array[0,1,2,3]) a;
insert into araucano_exportacion (periodo_anio, archivo, layout_version, codificacion) values (2027, 13, 'PROVISIONAL-V0', 'latin1');
`;

// Columnas sin 'institucion' para comparar datos de negocio antes/despues.
async function snapshot(c) {
  const tabs = (await c.query(
    "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1")).rows.map((r) => r.table_name);
  const out = {};
  for (const t of tabs) {
    const cols = (await c.query(
      "select column_name from information_schema.columns where table_schema='public' and table_name=$1 and column_name<>'institucion' order by ordinal_position", [t])).rows.map((r) => `"${r.column_name}"`);
    const n = (await c.query(`select count(*)::int n from "${t}"`)).rows[0].n;
    const hFull = (await c.query(`select coalesce(md5(string_agg(x::text,'|' order by x::text)),'-') h from "${t}" x`)).rows[0].h;
    const hNeg = (await c.query(`select coalesce(md5(string_agg(x::text,'|' order by x::text)),'-') h from (select ${cols.join(',')} from "${t}") x`)).rows[0].h;
    out[t] = { filas: n, hash_completo: hFull, hash_sin_institucion: hNeg };
  }
  const hist = (await c.query('select installed_rank, version, checksum, success from flyway_schema_history order by installed_rank')).rows;
  return { tablas: out, flyway: hist };
}

const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...opts });
const PG_IMAGE = process.env.SIU_QA_PG_IMAGE || 'postgres:17-alpine';
const docker = (args, env = {}) => sh('docker', ['run', '--rm', '--network', 'host', '-v', `${EV}:/ev`, '-e', `PGPASSWORD=siu_test_local`, '-e', 'PGOPTIONS', PG_IMAGE, ...args], { env: { ...process.env, ...env } });
const PG_HOST = ['-h', '127.0.0.1', '-p', '55432', '-U', 'siu_test'];

async function main() {
  const results = { run: RUN, tag: TAG, tenant: TENANT, migraciones_baseline: migs.map((m) => m.name) };
  const head = git('rev-parse', 'HEAD').trim();
  results.sha_repo = head;

  // 0. Bases propias limpias.
  for (const db of Object.values(DB)) await dropDb(db);
  await admin(`create database ${DB.old}`);
  await admin(`create database ${DB.ref}`);

  // 1. Version vieja: baseline sin V601/V602. Referencia: baseline completo, mismo release.
  const oldList = migs.filter((m) => m.ver !== 601 && m.ver !== 602);
  await migrate(DB.old, oldList);
  await migrate(DB.ref, migs);
  log(`old: ${oldList.length} migraciones; ref: ${migs.length}`);

  // 2. Datos sinteticos en la version vieja.
  let c = await conn(DB.old);
  await c.query(SEED);
  const antes = await snapshot(c);
  await c.end();
  fs.writeFileSync(path.join(EV, 'antes.json'), JSON.stringify(antes, null, 2));

  // 2b. Control destructivo: copia de la base vieja con las migraciones V601/V602 del repo (sin preservar).
  await admin(`create database ${DB.destr} template ${DB.old}`);
  const cd = await conn(DB.destr);
  for (const f of ['V601__araucano_tenant_sesion.sql', 'V602__araucano_catalogos_tenant.sql']) {
    await cd.query('begin');
    await cd.query(fs.readFileSync(path.join(ROOT, MIGDIR, f), 'utf8'));
    await cd.query('commit');
  }
  const destr = await snapshot(cd);
  await cd.end();
  fs.writeFileSync(path.join(EV, 'control-destructivo.json'), JSON.stringify(destr, null, 2));

  // 2c. Copia pristina de la base vieja (antes de cualquier upgrade) para la ruta V1500.
  await admin(`create database ${DB.v1500} template ${DB.old}`);

  // 3. Preflight (solo lectura) con tenant sintetico. Requiere psql en PATH (shim de docker en scratchpad).
  const env = {
    ...process.env,
    SIU_DB_URL: url(DB.old), SIU_REF_DB_URL: url(DB.ref), SIU_TENANT_DEFAULT: TENANT,
    PATH: `${process.env.SIU_QA_SHIM_DIR}:${process.env.PATH}`,
  };
  const pre = sh('bash', [path.join(ROOT, 'scripts/db/upgrade-preflight.sh')], { env, cwd: ROOT });
  fs.writeFileSync(path.join(EV, 'preflight-pre.txt'), pre.stdout + pre.stderr);
  results.preflight_pre_exit = pre.status;

  // 4. Backup restaurable de la version vieja.
  const bk = docker(['pg_dump', ...PG_HOST, '-Fc', '--no-owner', '-f', '/ev/pre-upgrade.dump', DB.old]);
  results.backup_pre_exit = bk.status;
  const bl = docker(['pg_restore', '--list', '/ev/pre-upgrade.dump']);
  results.backup_list_exit = bl.status;

  // 5. Ruta nueva: preservando (sin DELETE) en una transaccion, con tenant; historial copiado de la referencia.
  c = await conn(DB.old);
  await c.query('begin');
  await c.query(`set local siu.tenant = '${TENANT}'`);
  await c.query(fs.readFileSync(path.join(ROOT, 'scripts/db/v601-v602-preservando.sql'), 'utf8'));
  await c.query('commit');
  const ref = await conn(DB.ref);
  const refRows = (await ref.query("select * from flyway_schema_history where version in ('601','602') and success order by installed_rank")).rows;
  await ref.end();
  const rk = (await c.query('select coalesce(max(installed_rank),0)+1 n from flyway_schema_history')).rows[0].n;
  let k = rk;
  for (const r of refRows) {
    await c.query(
      `insert into flyway_schema_history (installed_rank, version, description, type, script, checksum, installed_by, execution_time, success)
       values ($1,$2,$3,$4,$5,$6,$7,$8,true)`,
      [k++, r.version, r.description, r.type, r.script, r.checksum, r.installed_by, r.execution_time],
    );
  }
  const despues = await snapshot(c);
  await c.end();
  fs.writeFileSync(path.join(EV, 'despues.json'), JSON.stringify(despues, null, 2));

  const post = sh('bash', [path.join(ROOT, 'scripts/db/upgrade-preflight.sh')], { env: { ...env, SIU_DB_URL: url(DB.old) }, cwd: ROOT });
  fs.writeFileSync(path.join(EV, 'preflight-post.txt'), post.stdout + post.stderr);
  results.preflight_post_exit = post.status;

  // 6. Restauracion desde backup: el dump previo debe volver a los datos antes del upgrade.
  await admin(`create database ${DB.pre}`);
  const r1 = docker(['pg_restore', '--no-owner', '--exit-on-error', '-d', url(DB.pre).replace('postgresql://siu_test:siu_test_local@127.0.0.1:55432', 'postgresql://siu_test:siu_test_local@127.0.0.1:55432'), '/ev/pre-upgrade.dump']);
  results.restore_pre_exit = r1.status;
  c = await conn(DB.pre);
  const restPre = await snapshot(c);
  await c.end();
  fs.writeFileSync(path.join(EV, 'restaurado-pre.json'), JSON.stringify(restPre, null, 2));

  // 7. Backup de la base post-upgrade y restauracion: debe igualar el estado despues.
  const bk2 = docker(['pg_dump', ...PG_HOST, '-Fc', '--no-owner', '-f', '/ev/post-upgrade.dump', DB.old]);
  results.backup_post_exit = bk2.status;
  await admin(`create database ${DB.post}`);
  const r2 = docker(['pg_restore', '--no-owner', '--exit-on-error', '-d', url(DB.post), '/ev/post-upgrade.dump']);
  results.restore_post_exit = r2.status;
  // Control de perdida: copia del post-upgrade con el rollback VIEJO (U602+U601, con DELETE). Solo medicion.
  await admin(`create database ${DB.rb} template ${DB.post}`);
  const cr = await conn(DB.rb);
  await cr.query('begin');
  await cr.query(fs.readFileSync(path.join(ROOT, 'backend/src/main/resources/db/rollback/U602__araucano_catalogos_tenant.sql'), 'utf8'));
  await cr.query(fs.readFileSync(path.join(ROOT, 'backend/src/main/resources/db/rollback/U601__araucano_tenant_sesion.sql'), 'utf8'));
  await cr.query('commit');
  const rbViejo = await snapshot(cr);
  await cr.end();
  fs.writeFileSync(path.join(EV, 'control-rollback-u601-u602.json'), JSON.stringify(rbViejo, null, 2));
  c = await conn(DB.post);
  const restPost = await snapshot(c);
  // 8. Rollback nuevo U1501 (preservando) sobre la copia restaurada post-upgrade. Tenant principal explicito.
  await c.query('begin');
  await c.query(`set local siu.tenant_principal = '${TENANT}'`);
  await c.query(fs.readFileSync(path.join(ROOT, 'backend/src/main/resources/db/rollback/U1501__araucano_resguardo_tenant.sql'), 'utf8'));
  await c.query('commit');
  const rb = await snapshot(c);
  await c.end();
  fs.writeFileSync(path.join(EV, 'rollback.json'), JSON.stringify(rb, null, 2));
  fs.writeFileSync(path.join(EV, 'restaurado-post.json'), JSON.stringify(restPost, null, 2));

  // 8b. Ruta V1500 (backend-node/db/migrations) aplicada sobre la base vieja con datos (copia pristina, tomada antes del upgrade).
  const cv = await conn(DB.v1500);
  await cv.query('begin');
  await cv.query(fs.readFileSync(path.join(ROOT, 'backend-node/db/migrations/V1500__compat_guarani_stores.sql'), 'utf8'));
  await cv.query('commit');
  const v1500 = await snapshot(cv);
  await cv.end();
  fs.writeFileSync(path.join(EV, 'v1500-sobre-vieja.json'), JSON.stringify(v1500, null, 2));

  // 9. Comparacion de conteos y hashes sin la columna nueva.
  const araucano = Object.keys(antes.tablas).filter((t) => t.startsWith('araucano_'));
  const tablas = Object.keys(antes.tablas).map((t) => ({
    tabla: t,
    filas_antes: antes.tablas[t].filas,
    filas_despues: despues.tablas[t]?.filas,
    filas_restaurado_post: restPost.tablas[t]?.filas,
    filas_tras_rollback: rb.tablas[t]?.filas,
    filas_control_destructivo: destr.tablas[t]?.filas,
    hash_negocio_igual_despues: antes.tablas[t].hash_sin_institucion === despues.tablas[t]?.hash_sin_institucion,
    hash_negocio_igual_restaurado_pre: antes.tablas[t].hash_completo === restPre.tablas[t]?.hash_completo,
    hash_igual_restaurado_post: despues.tablas[t]?.hash_completo === restPost.tablas[t]?.hash_completo,
    hash_igual_tras_rollback: antes.tablas[t].hash_completo === rb.tablas[t]?.hash_completo,
    filas_control_rollback_viejo: rbViejo.tablas[t]?.filas,
    filas_v1500_sobre_vieja: v1500.tablas[t]?.filas,
    hash_igual_v1500: antes.tablas[t].hash_completo === v1500.tablas[t]?.hash_completo,
  }));
  results.tablas = tablas;
  results.resguardo_tras_rollback = Object.fromEntries(araucano.map((t) => [t, rb.tablas[`${t}_resguardo`]?.filas ?? null]));
  results.rollback_viejo_filas_perdidas = Object.fromEntries(araucano.map((t) => [t, antes.tablas[t].filas - (rbViejo.tablas[t]?.filas ?? 0)]));
  results.araucano = araucano;
  const flyAntes = antes.flyway.map((f) => `${f.version}:${f.checksum}`);
  const flyDespues = despues.flyway.map((f) => `${f.version}:${f.checksum}`);
  results.flyway_checksums_preservados = flyAntes.every((x) => flyDespues.includes(x));
  results.flyway_antes_n = antes.flyway.length;
  results.flyway_despues_n = despues.flyway.length;
  results.control_destructivo_filas_araucano = Object.fromEntries(araucano.map((t) => [t, destr.tablas[t].filas]));

  // Veredicto: ninguna tabla de negocio pierde filas ni cambia su contenido; restaurado = despues; rollback restaura conteos.
  // flyway_schema_history crece a proposito (filas 601/602); su preservacion se mide aparte (flyway_checksums_preservados).
  const perdida = tablas.filter((t) => t.tabla !== 'flyway_schema_history')
    .filter((t) => t.filas_despues !== t.filas_antes || !t.hash_negocio_igual_despues);
  const restauracion = tablas.filter((t) => !t.hash_igual_restaurado_post || !t.hash_negocio_igual_restaurado_pre);
  // Rollback U1501 (preservando): conteos y hashes de las tablas de negocio iguales al estado previo al upgrade.
  const rollbackMal = tablas.filter((t) => t.tabla !== 'flyway_schema_history')
    .filter((t) => t.filas_tras_rollback !== t.filas_antes || !t.hash_igual_tras_rollback);
  const v1500Mal = tablas.filter((t) => t.tabla !== 'flyway_schema_history')
    .filter((t) => t.filas_v1500_sobre_vieja !== t.filas_antes || !t.hash_igual_v1500);
  results.tablas_con_perdida = perdida.map((t) => t.tabla);
  results.tablas_no_restauradas_igual = restauracion.map((t) => t.tabla);
  results.tablas_rollback_no_iguales = rollbackMal.map((t) => t.tabla);
  results.tablas_v1500_no_iguales = v1500Mal.map((t) => t.tabla);
  results.veredicto = results.preflight_pre_exit === 0 && results.preflight_post_exit === 0 && results.backup_pre_exit === 0
    && results.restore_pre_exit === 0 && results.restore_post_exit === 0 && perdida.length === 0 && restauracion.length === 0
    && rollbackMal.length === 0 && v1500Mal.length === 0
    && results.flyway_checksums_preservados ? 'SIN_PERDIDA' : 'REVISAR';
  fs.writeFileSync(path.join(EV, 'resultados.json'), JSON.stringify(results, null, 2));

  // Limpieza: solo las bases de esta corrida.
  await c.end().catch(() => {});
  for (const db of Object.values(DB)) await dropDb(db);
  log(`veredicto ${results.veredicto}; evidencia ${EV}`);
  console.log(JSON.stringify({ veredicto: results.veredicto, evidencia: EV }));
  process.exitCode = results.veredicto === 'SIN_PERDIDA' ? 0 : 4;
}

main().catch(async (e) => {
  console.error('ERROR', e.message);
  for (const db of Object.values(DB)) { try { await dropDb(db); } catch {} }
  process.exitCode = 2;
});
