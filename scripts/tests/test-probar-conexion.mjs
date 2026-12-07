// B3-W05: tests focales de probar-conexion.mjs con cliente pg simulado (sin DB real).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CODIGOS,
  SQL_CHEQUEO,
  clasificarError,
  configPg,
  esHostLocal,
  formatearResultado,
  leerConfig,
  parsearEnv,
  probarConexion,
  redactar,
  validarConfig,
} from '../db/probar-conexion.mjs';

const SECRETO = 'clave-sintetica-de-prueba-2026';
const CFG = {
  host: '127.0.0.1',
  puerto: 55432,
  nombre: 'campus_demo',
  usuario: 'campus',
  password: SECRETO,
  sslmode: 'disable',
};

function clienteFalso({ connect, query } = {}) {
  const consultas = [];
  return {
    consultas,
    connect: connect ?? (async () => {}),
    query: query ?? (async (sql) => {
      consultas.push(sql);
      return { rows: [{ version: '17.12', esquema: 'public', permiso_connect: true, permiso_schema: true }] };
    }),
    end: async () => {},
    connection: { stream: { destroy() {} } },
  };
}

test('parsearEnv ignora comentarios, exporta y comillas', () => {
  const cfg = parsearEnv([
    '# comentario',
    'export DEMO_DB_HOST=127.0.0.1',
    'DEMO_DB_PORT="55432"',
    "DEMO_DB_NAME='campus_demo'",
    'linea-sin-igual',
  ].join('\n'));
  assert.equal(cfg.DEMO_DB_HOST, '127.0.0.1');
  assert.equal(cfg.DEMO_DB_PORT, '55432');
  assert.equal(cfg.DEMO_DB_NAME, 'campus_demo');
  assert.equal(cfg['linea-sin-igual'], undefined);
});

test('leerConfig prioriza entorno sobre .env y no usa secretos del proceso', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'siu-probar-'));
  try {
    await writeFile(join(dir, '.env'), `DEMO_DB_HOST=127.0.0.1\nDEMO_DB_PORT=55432\nDEMO_DB_PASSWORD=${SECRETO}\n`);
    const cfg = await leerConfig({ archivo: join(dir, '.env'), entorno: { DEMO_DB_PORT: '5432' } });
    assert.equal(cfg.puerto, '5432');
    assert.equal(cfg.password, SECRETO);
    assert.equal(cfg.sslmode, 'disable');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('validarConfig da errores accionables y rechaza TLS desactivado en host externo', () => {
  const invalida = validarConfig({ host: 'db.ejemplo.invalid', puerto: 70000, nombre: 'x', usuario: '1malo', password: '', sslmode: 'disable' });
  assert.equal(invalida.ok, false);
  assert.equal(invalida.errores.length >= 4, true);
  assert.match(invalida.errores.join(' '), /DEMO_DB_PORT/);
  assert.match(invalida.errores.join(' '), /TLS es obligatorio/);
  assert.equal(esHostLocal('localhost'), true);
  assert.equal(esHostLocal('db.ejemplo.invalid'), false);
});

test('configPg usa TLS segun perfil sin DSN con secretos', () => {
  assert.equal(configPg(CFG).ssl, false);
  const require = configPg({ ...CFG, sslmode: 'require' });
  assert.deepEqual(require.ssl, { rejectUnauthorized: false });
  assert.deepEqual(configPg({ ...CFG, sslmode: 'verify-full' }).ssl, { rejectUnauthorized: true });
  assert.equal(require.password, SECRETO); // secreto solo en memoria, nunca en salida
});

test('redactar elimina DSN con credenciales, variables y secretos exactos', () => {
  const entrada = `dsn=postgres://campus:${SECRETO}@127.0.0.1:5432/db PASSWORD=${SECRETO} ARK_AI_API_KEY=${SECRETO}`;
  const salida = redactar(entrada, [SECRETO]);
  assert.equal(salida.includes(SECRETO), false);
  assert.match(salida, /postgres:\/\/\*\*\*:\*\*\*@/);
  assert.match(salida, /PASSWORD=\*\*\*/);
  assert.match(salida, /ARK_AI_API_KEY=\*\*\*/);
});

test('clasificarError distingue DNS/TLS/auth/version/permisos/timeout sin filtrar secretos', () => {
  const casos = [
    [{ code: 'ENOTFOUND', message: 'getaddrinfo fallo' }, 'DNS', CODIGOS.DNS],
    [{ code: 'ERR_TLS_CERT_ALTNAME_INVALID', message: 'certificado erroneo' }, 'TLS', CODIGOS.TLS],
    [{ code: '28P01', message: `password authentication failed password=${SECRETO}` }, 'AUTH', CODIGOS.AUTH],
    [{ code: '08P01', message: 'unsupported protocol version' }, 'VERSION', CODIGOS.VERSION],
    [{ code: '42501', message: 'permission denied' }, 'PERMISOS', CODIGOS.PERMISOS],
    [{ code: 'ABORT_TIMEOUT', message: 'Tiempo agotado' }, 'TIMEOUT', CODIGOS.TIMEOUT],
    [{ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' }, 'OTRO', CODIGOS.OTRO],
  ];
  for (const [error, categoria, codigo] of casos) {
    const resultado = clasificarError(error, [SECRETO]);
    assert.equal(resultado.categoria, categoria);
    assert.equal(resultado.codigo, codigo);
    assert.equal(JSON.stringify(resultado).includes(SECRETO), false);
  }
});

test('probarConexion consulta solo catalogo y reporta version/esquema', async () => {
  const cliente = clienteFalso();
  const resultado = await probarConexion({ config: CFG, crearCliente: () => cliente });
  assert.equal(resultado.ok, true);
  assert.equal(resultado.codigo, CODIGOS.OK);
  assert.equal(resultado.version, '17.12');
  assert.equal(cliente.consultas.length, 1);
  assert.equal(cliente.consultas[0], SQL_CHEQUEO);
  assert.equal(/from\s+(?!information_schema)/i.test(cliente.consultas[0]), false);
  assert.equal(JSON.stringify(formatearResultado(resultado, CFG)).includes(SECRETO), false);
});

test('probarConexion clasifica fallo de connect y de consulta con stub', async () => {
  const auth = await probarConexion({
    config: CFG,
    crearCliente: () => clienteFalso({ connect: async () => { throw Object.assign(new Error(`auth password=${SECRETO}`), { code: '28P01' }); } }),
  });
  assert.equal(auth.codigo, CODIGOS.AUTH);
  assert.equal(JSON.stringify(auth).includes(SECRETO), false);

  const permisos = await probarConexion({
    config: CFG,
    crearCliente: () => clienteFalso({ query: async () => { throw Object.assign(new Error('permission denied'), { code: '42501' }); } }),
  });
  assert.equal(permisos.codigo, CODIGOS.PERMISOS);

  const sinPermisos = await probarConexion({
    config: CFG,
    crearCliente: () => clienteFalso({ query: async () => ({ rows: [{ version: '17.12', esquema: null, permiso_connect: true, permiso_schema: false }] }) }),
  });
  assert.equal(sinPermisos.codigo, CODIGOS.PERMISOS);
});

test('probarConexion respeta AbortSignal inyectado sin esperar la DB', async () => {
  const control = new AbortController();
  control.abort(Object.assign(new Error('abort'), { codigo: 'ABORT_TIMEOUT' }));
  const inicio = Date.now();
  const resultado = await probarConexion({
    config: CFG,
    crearCliente: () => clienteFalso({ connect: () => new Promise(() => {}) }),
    senal: control.signal,
    timeoutMs: 60000,
  });
  assert.equal(resultado.codigo, CODIGOS.TIMEOUT);
  assert.ok(Date.now() - inicio < 1000);
});

test('probarConexion no intenta conectar con configuracion incompleta', async () => {
  let llamado = false;
  const resultado = await probarConexion({
    config: { ...CFG, password: '' },
    crearCliente: () => { llamado = true; return clienteFalso(); },
  });
  assert.equal(resultado.codigo, CODIGOS.CONFIG);
  assert.equal(llamado, false);
});
