#!/usr/bin/env node
// B3-W05: "Probar conexión" timeboxed, sin tocar datos ni imprimir secretos.
// Codigos de salida: 0 OK, 2 configuracion, 3 timeout, 4 DNS, 5 TLS,
// 6 auth, 7 version/protocolo, 8 permisos, 9 otro error de conexion.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from '../../backend-node/node_modules/pg/lib/index.js';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));

export const CODIGOS = Object.freeze({
  OK: 0,
  CONFIG: 2,
  TIMEOUT: 3,
  DNS: 4,
  TLS: 5,
  AUTH: 6,
  VERSION: 7,
  PERMISOS: 8,
  OTRO: 9,
});

export const SQL_CHEQUEO = `SELECT current_setting('server_version') AS version,
       current_schema() AS esquema,
       has_database_privilege(current_user, current_database(), 'CONNECT') AS permiso_connect,
       has_schema_privilege(current_user, current_schema(), 'USAGE') AS permiso_schema`;

export function esHostLocal(host = '') {
  const h = String(host).toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

export function parsearEnv(texto = '') {
  const config = {};
  for (const lineaCruda of String(texto).split(/\r?\n/)) {
    const linea = lineaCruda.trim();
    if (!linea || linea.startsWith('#')) continue;
    const sinExport = linea.startsWith('export ') ? linea.slice(7).trimStart() : linea;
    const posicion = sinExport.indexOf('=');
    if (posicion <= 0) continue;
    const clave = sinExport.slice(0, posicion).trim();
    let valor = sinExport.slice(posicion + 1).trim();
    if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
      valor = valor.slice(1, -1);
    }
    config[clave] = valor;
  }
  return config;
}

export async function leerConfig(opciones = {}) {
  const archivo = opciones.archivo ?? resolve(ROOT, '.env');
  const entorno = opciones.entorno ?? process.env;
  let desdeArchivo = {};
  try {
    desdeArchivo = parsearEnv(await readFile(archivo, 'utf8'));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  const valor = (clave, alternativa, defecto) => entorno[clave] ?? entorno[alternativa] ?? desdeArchivo[clave] ?? desdeArchivo[alternativa] ?? defecto;
  return {
    host: valor('DEMO_DB_HOST', 'SIU_DB_HOST', '127.0.0.1'),
    puerto: valor('DEMO_DB_PORT', 'SIU_DB_PORT', '55432'),
    nombre: valor('DEMO_DB_NAME', 'SIU_DB_NAME', 'campus_demo'),
    usuario: valor('DEMO_DB_USER', 'SIU_DB_USER', 'campus'),
    password: valor('DEMO_DB_PASSWORD', 'SIU_DB_PASSWORD', ''),
    sslmode: valor('DEMO_DB_SSLMODE', 'SIU_DB_SSLMODE', esHostLocal(valor('DEMO_DB_HOST', 'SIU_DB_HOST', '127.0.0.1')) ? 'disable' : 'require'),
  };
}

export function validarConfig(config = {}) {
  const errores = [];
  const host = String(config.host ?? '').trim() || '127.0.0.1';
  const puerto = Number(config.puerto ?? 55432);
  const nombre = String(config.nombre ?? '').trim();
  const usuario = String(config.usuario ?? '').trim();
  const password = String(config.password ?? '');
  const sslmode = String(config.sslmode ?? (esHostLocal(host) ? 'disable' : 'require'));

  if (host.length > 253 || /[@/?#\s]/.test(host) || (host !== '::1' && !/^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$/.test(host))) {
    errores.push('DEMO_DB_HOST: use un host/IP sin esquema, puerto ni credenciales (ejemplo: 127.0.0.1).');
  }
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
    errores.push('DEMO_DB_PORT: use un entero entre 1 y 65535.');
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(nombre) || nombre.length > 63) {
    errores.push('DEMO_DB_NAME: use hasta 63 caracteres, empiece con letra o _ y solo letras, numeros o _.');
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(usuario) || usuario.length > 63) {
    errores.push('DEMO_DB_USER: use hasta 63 caracteres, empiece con letra o _ y solo letras, numeros o _.');
  }
  if (!password) {
    errores.push('DEMO_DB_PASSWORD: falta; ejecute make setup o inyecte la variable en el entorno (nunca se imprime).');
  }
  if (!['disable', 'require', 'verify-full'].includes(sslmode)) {
    errores.push('DEMO_DB_SSLMODE: use disable, require o verify-full.');
  } else if (sslmode === 'disable' && !esHostLocal(host)) {
    errores.push('DEMO_DB_SSLMODE: TLS es obligatorio para un host externo; use require o verify-full.');
  }

  return {
    ok: errores.length === 0,
    errores,
    config: { host, puerto, nombre, usuario, password, sslmode },
  };
}

export function configPg(config, timeoutMs = 5000) {
  return {
    host: config.host,
    port: config.puerto,
    database: config.nombre,
    user: config.usuario,
    password: config.password,
    ssl: config.sslmode === 'disable' ? false : { rejectUnauthorized: config.sslmode === 'verify-full' },
    connectionTimeoutMillis: timeoutMs,
    query_timeout: timeoutMs,
  };
}

export function redactar(texto, secretos = []) {
  let salida = String(texto ?? '');
  salida = salida.replace(/([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi, '$1***:***@');
  salida = salida.replace(/\b([A-Za-z_][A-Za-z0-9_]*(?:password|passwd|pwd|secret|token|api[_-]?key|dsn))\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;)]+)/gi, '$1=***');
  for (const secreto of secretos) {
    if (typeof secreto === 'string' && secreto.length >= 3) salida = salida.split(secreto).join('***');
  }
  return salida;
}

const HINT = Object.freeze({
  OK: 'conexion verificada solo con catalogo del servidor.',
  CONFIG: 'revise la configuracion con make setup.',
  TIMEOUT: 'tiempo agotado; revise host/puerto, red y que el servicio responda (make demo si aplica).',
  DNS: 'no se pudo resolver el host; revise DEMO_DB_HOST y el DNS.',
  TLS: 'fallo TLS/certificado; revise DEMO_DB_SSLMODE y el certificado del servidor.',
  AUTH: 'credenciales rechazadas; revise DEMO_DB_USER/DEMO_DB_PASSWORD con make setup.',
  VERSION: 'version o protocolo incompatible; use un PostgreSQL compatible con el producto.',
  PERMISOS: 'permisos insuficientes; el usuario necesita CONNECT en la base y USAGE en el schema.',
  OTRO: 'no se pudo conectar; revise host/puerto y que el servicio este levantado.',
});

export function clasificarError(error, secretos = [], opciones = {}) {
  const codigo = String(error?.code ?? '');
  const mensaje = String(error?.message ?? '');
  const texto = `${codigo} ${mensaje}`.toLowerCase();
  let categoria = 'OTRO';

  if (opciones.abortada || error?.codigo === 'ABORT_TIMEOUT' || error?.name === 'TimeoutError' || error?.name === 'AbortError' || codigo === 'ETIMEDOUT' || /query read timeout|tiempo agotado/.test(texto)) {
    categoria = 'TIMEOUT';
  } else if (['ENOTFOUND', 'EAI_AGAIN', 'ENODATA'].includes(codigo) || /getaddrinfo|could not translate host name|\bdns\b/.test(texto)) {
    categoria = 'DNS';
  } else if (/^(ERR_TLS|CERT_|SELF_SIGNED|UNABLE_TO_VERIFY|DEPTH_ZERO)/.test(codigo) || /certificate|tls\/ssl|ssl error|wrong version number/.test(texto)) {
    categoria = 'TLS';
  } else if (['28P01', '28000'].includes(codigo) || /password authentication failed|authentication failed|no pg_hba|role .* does not exist/.test(texto)) {
    categoria = 'AUTH';
  } else if (['08P01', '09P01', '0A000'].includes(codigo) || /protocol version|unsupported|incompatible|server version|received a packet type/.test(texto)) {
    categoria = 'VERSION';
  } else if (codigo === '42501' || /permission denied|insufficient privilege|must be owner/.test(texto)) {
    categoria = 'PERMISOS';
  }

  const seguro = categoria === 'OTRO' ? ` (${redactar(mensaje, secretos).slice(0, 160)})` : '';
  return {
    ok: false,
    categoria,
    codigo: CODIGOS[categoria],
    mensaje: `${HINT[categoria]}${seguro}`,
  };
}

function promesaAbortada(senal) {
  let alAbortar = () => {};
  const promesa = new Promise((_, rechazar) => {
    alAbortar = () => rechazar(senal.reason ?? Object.assign(new Error('Tiempo agotado'), { codigo: 'ABORT_TIMEOUT' }));
    if (senal.aborted) alAbortar();
    else senal.addEventListener('abort', alAbortar, { once: true });
  });
  return { promesa, cancelar: () => senal.removeEventListener('abort', alAbortar) };
}

export async function probarConexion(opciones = {}) {
  const timeoutMs = Number.isFinite(opciones.timeoutMs) && opciones.timeoutMs > 0 ? opciones.timeoutMs : 5000;
  const configuracion = opciones.config ?? (await leerConfig(opciones));
  const validacion = validarConfig(configuracion);
  if (!validacion.ok) {
    return { ok: false, categoria: 'CONFIG', codigo: CODIGOS.CONFIG, mensaje: validacion.errores.join(' ') };
  }
  const cfg = validacion.config;
  const secretos = [cfg.password, configuracion.ARK_AI_API_KEY].filter(Boolean);

  const crearCliente = opciones.crearCliente ?? (() => new pg.Client(configPg(cfg, timeoutMs)));
  const cliente = crearCliente();

  const control = new AbortController();
  const temporizador = opciones.senal ? null : setTimeout(
    () => control.abort(Object.assign(new Error('Tiempo agotado'), { codigo: 'ABORT_TIMEOUT' })),
    timeoutMs,
  );
  temporizador?.unref?.();
  const senal = opciones.senal ?? control.signal;

  let cerrado = false;
  const cerrar = () => {
    if (cerrado) return;
    cerrado = true;
    try {
      const promesa = cliente.end?.();
      if (promesa && typeof promesa.catch === 'function') promesa.catch(() => {});
    } catch {
      // El cliente puede estar aun conectandose; el cierre forzoso de abajo basta.
    }
    try {
      cliente.connection?.stream?.destroy?.();
    } catch {
      // Nada que destruir si nunca se abrio el socket.
    }
  };
  senal.addEventListener('abort', cerrar, { once: true });

  try {
    const esperaConexion = promesaAbortada(senal);
    try {
      await Promise.race([cliente.connect(), esperaConexion.promesa]);
    } finally {
      esperaConexion.cancelar();
    }

    const esperaConsulta = promesaAbortada(senal);
    let resultado;
    try {
      resultado = await Promise.race([cliente.query(SQL_CHEQUEO), esperaConsulta.promesa]);
    } finally {
      esperaConsulta.cancelar();
    }

    const fila = resultado?.rows?.[0] ?? {};
    if (!fila.version) {
      return { ok: false, categoria: 'VERSION', codigo: CODIGOS.VERSION, mensaje: HINT.VERSION };
    }
    if (fila.permiso_connect !== true || fila.permiso_schema !== true || !fila.esquema) {
      return { ok: false, categoria: 'PERMISOS', codigo: CODIGOS.PERMISOS, mensaje: HINT.PERMISOS };
    }
    return {
      ok: true,
      categoria: 'OK',
      codigo: CODIGOS.OK,
      version: String(fila.version),
      esquema: String(fila.esquema),
      mensaje: HINT.OK,
    };
  } catch (error) {
    const alterno = senal.aborted
      ? Object.assign(new Error('Tiempo agotado'), { codigo: 'ABORT_TIMEOUT' })
      : error;
    return clasificarError(alterno, secretos, { abortada: senal.aborted });
  } finally {
    if (temporizador) clearTimeout(temporizador);
    senal.removeEventListener('abort', cerrar);
    cerrar();
  }
}

export function formatearResultado(resultado, cfg = {}) {
  const destino = `host=${cfg.host ?? '127.0.0.1'} puerto=${cfg.puerto ?? '55432'} base=${cfg.nombre ?? 'campus_demo'}`;
  if (resultado.ok) {
    return `Probar conexion: OK (exit ${resultado.codigo}) | PostgreSQL ${resultado.version} | esquema ${resultado.esquema} | ${destino} | solo catalogo, sin leer datos.`;
  }
  return `Probar conexion: FALLO [${resultado.categoria}] (exit ${resultado.codigo}) | ${resultado.mensaje} | ${destino}.`;
}

function esModuloPrincipal() {
  try {
    return process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

async function main() {
  const cfg = await leerConfig();
  const validacion = validarConfig(cfg);
  if (!validacion.ok) {
    for (const error of validacion.errores) console.error(`probar-conexion: ${redactar(error, [cfg.password])}`);
    process.exitCode = CODIGOS.CONFIG;
    return;
  }
  const timeoutCrudo = process.env.SIU_DB_TEST_TIMEOUT_MS;
  const timeoutMs = timeoutCrudo === undefined ? 5000 : Number(timeoutCrudo);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    console.error('probar-conexion: SIU_DB_TEST_TIMEOUT_MS debe ser un numero positivo (ms); se usa 5000.');
  }
  const resultado = await probarConexion({
    config: validacion.config,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 5000,
    crearCliente: undefined,
  });
  console.log(formatearResultado(resultado, validacion.config));
  process.exitCode = resultado.codigo;
}

if (esModuloPrincipal()) {
  main().catch((error) => {
    console.error(`probar-conexion: error inesperado (${redactar(error?.message ?? 'desconocido', [])})`);
    process.exitCode = CODIGOS.OTRO;
  });
}
