// Carga reproducible Java vs Node: N workers async (fetch nativo), duracion fija por nivel,
// una sesion logueada por destino reutilizada por todos los workers.
// Uso:
//   node scripts/bench/carga.mjs --destino java=http://127.0.0.1:18090 --destino node=http://127.0.0.1:18350 \
//     [--niveles 10,100,500] [--segundos 20] [--cred <cred.json>] [--perfil alumno] [--enfriamiento 3000]
// Cada nivel se ejecuta para todos los destinos (orden: nivel -> destino) para repartir el ruido.
// Salida: una linea JSON por (nivel, destino) en stdout. Sin dependencias.
import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const opt = (nombre, defecto) => {
  const i = args.indexOf(nombre);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : defecto;
};
const destinos = args
  .flatMap((a, i) => (a === '--destino' ? [args[i + 1]] : []))
  .map((s) => {
    const i = s.indexOf('=');
    return { nombre: s.slice(0, i), base: s.slice(i + 1).replace(/\/$/, '') };
  });
if (destinos.length === 0) throw new Error('falta --destino nombre=url');
const niveles = opt('--niveles', '10,100,500').split(',').map((n) => Number(n.trim()));
const segundos = Number(opt('--segundos', '20'));
const enfriamiento = Number(opt('--enfriamiento', '3000'));
const perfil = opt('--perfil', 'alumno');
const credPath = opt('--cred', process.env.SIU_QA_CREDENCIALES);
if (!credPath) throw new Error('falta --cred o SIU_QA_CREDENCIALES');
const RUTAS = ['/api/demo/v1/catalogo/carreras', '/api/demo/v1/catalogo/periodos'];

const credenciales = JSON.parse(await readFile(credPath, 'utf8'));
const cred = credenciales.find((c) => c.perfil === perfil);
if (!cred) throw new Error(`no hay credencial para el perfil ${perfil}`);

/** Login una vez por destino: CSRF + POST sesiones; devuelve la cabecera Cookie a reutilizar. */
async function sesion(base) {
  const cookies = new Map();
  const guardar = (res) => {
    for (const sc of res.headers.getSetCookie()) {
      const par = sc.split(';')[0];
      const i = par.indexOf('=');
      if (i > 0) cookies.set(par.slice(0, i), par.slice(i + 1));
    }
  };
  const cabeceraCookie = () => [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  const csrfRes = await fetch(`${base}/api/demo/v1/acceso/csrf`, { headers: { accept: 'application/json' } });
  guardar(csrfRes);
  const csrf = await csrfRes.json();
  const login = await fetch(`${base}/api/demo/v1/acceso/sesiones`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      cookie: cabeceraCookie(),
      [csrf.nombreCabecera]: csrf.token,
    },
    body: JSON.stringify({ usuario: cred.usuario, clave: cred.clave }),
  });
  guardar(login);
  await login.arrayBuffer();
  if (login.status >= 400) throw new Error(`login en ${base} HTTP ${login.status}`);
  const cookie = cabeceraCookie();
  for (const ruta of RUTAS) {
    const r = await fetch(base + ruta, { headers: { accept: 'application/json', cookie } });
    await r.arrayBuffer();
    if (r.status !== 200) throw new Error(`precheck ${base}${ruta} HTTP ${r.status}`);
  }
  return cookie;
}

const percentil = (ordenado, q) =>
  ordenado.length === 0 ? NaN : ordenado[Math.min(ordenado.length - 1, Math.ceil(q * ordenado.length) - 1)];

async function nivel(destino, cookie, vus) {
  const latencias = [];
  const codigos = {};
  let ok = 0;
  let err = 0;
  const fin = performance.now() + segundos * 1000;
  const worker = async (w) => {
    let k = w;
    while (performance.now() < fin) {
      const ruta = RUTAS[k++ % RUTAS.length];
      const t = performance.now();
      try {
        const r = await fetch(destino.base + ruta, { headers: { accept: 'application/json', cookie } });
        await r.arrayBuffer();
        latencias.push(performance.now() - t);
        if (r.status >= 200 && r.status < 300) ok++;
        else {
          err++;
          codigos[r.status] = (codigos[r.status] ?? 0) + 1;
        }
      } catch (e) {
        latencias.push(performance.now() - t);
        err++;
        const c = e?.cause?.code ?? e?.code ?? e?.name ?? 'error';
        codigos[c] = (codigos[c] ?? 0) + 1;
      }
    }
  };
  const inicio = performance.now();
  await Promise.all(Array.from({ length: vus }, (_, w) => worker(w)));
  const durS = (performance.now() - inicio) / 1000;
  const ord = latencias.sort((a, b) => a - b);
  const r2 = (x) => Math.round(x * 100) / 100;
  return {
    destino: destino.nombre,
    vus,
    segundos: r2(durS),
    peticiones: ok + err,
    ok,
    errores: err,
    tasa_error_pct: r2(((ok + err) === 0 ? 0 : (err / (ok + err)) * 100)),
    rps: r2((ok + err) / durS),
    rps_ok: r2(ok / durS),
    p50_ms: r2(percentil(ord, 0.5)),
    p95_ms: r2(percentil(ord, 0.95)),
    p99_ms: r2(percentil(ord, 0.99)),
    codigos,
  };
}

const sesiones = new Map();
for (const d of destinos) sesiones.set(d.nombre, await sesion(d.base));
process.stderr.write(`sesiones listas: ${destinos.map((d) => d.nombre).join(', ')}\n`);

for (const vus of niveles) {
  for (const d of destinos) {
    const res = await nivel(d, sesiones.get(d.nombre), vus);
    console.log(JSON.stringify({ fecha: new Date().toISOString(), ...res, segundos_nivel: segundos }));
    await new Promise((r) => setTimeout(r, enfriamiento));
  }
}
