// G03: 100 peticiones simultaneas sobre el ultimo cupo, contra Node (y opcionalmente el oraculo).
//
// Criterios (mandato, gate 5): exactamente 1 solicitud confirmada, 99 en espera (si el contrato
// de espera lo confirma: ver docs/qa/PLAN-A.md, punto abierto), cero sobreventa, cupo_ocupado == cupo_total.
// Umbral de latencia: se mide p50/p95/p99 y se compara con baseline; el umbral se fija ANTES de medir
// (ver PLAN-A.md). Este script no decide umbrales; solo reporta.
//
// Uso:
//   SIU_QA_NODE=http://127.0.0.1:8080 SIU_QA_G03_USUARIOS=<ruta JSON sintetico [{usuario,clave}] de 100 entradas> \
//   SIU_QA_G03_OFERTA=<id oferta con cupo 1 libre> node scripts/diff/g03-concurrencia.ts --repeticiones 3 --salida <dir>
//
// Antes de cada repeticion se restaura el snapshot sintetico con SIU_QA_G03_RESET (comando explicito).
// Sin SIU_QA_G03_RESET el script se niega a correr repeticiones > 1: no mide sobre estado sucio.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';

const execAsync = promisify(execFile);

interface Usuario { usuario: string; clave: string }
interface Respuesta { idx: number; status: number; estado: string | null; ms: number }

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
function requerirEnv(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`falta variable ${nombre}`);
  return v;
}

async function login(base: string, u: Usuario): Promise<string> {
  // El token CSRF esta ligado a la sesion anonima: se envian juntas la cookie y el token.
  const pre = await fetch(`${base}/api/demo/v1/acceso/csrf`);
  const csrf = (await pre.json()) as { nombreCabecera: string; token: string };
  const cookiePrevia = pre.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const res = await fetch(`${base}/api/demo/v1/acceso/sesiones`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookiePrevia, [csrf.nombreCabecera]: csrf.token },
    body: JSON.stringify({ usuario: u.usuario, clave: u.clave }),
  });
  if (res.status !== 200 && res.status !== 201) throw new Error(`login sintetico fallo: ${res.status}`);
  // Cookie de sesion autenticada (la de login reemplaza a la anonima).
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

async function unaRepeticion(base: string, oferta: string, usuarios: Usuario[], rep: number): Promise<{
  respuestas: Respuesta[];
  confirmadas: number;
  espera: number;
  cupoRechazos: number;
  otros: number;
  p50: number;
  p95: number;
  p99: number;
  sobreventa: boolean;
}> {
  // Login secuencial: el login no es parte de la medicion.
  const cookies = [];
  for (const u of usuarios) cookies.push(await login(base, u));
  const respuestas = await Promise.all(usuarios.map(async (_, idx): Promise<Respuesta> => {
    const csrf = (await (await fetch(`${base}/api/demo/v1/acceso/csrf`, { headers: { cookie: cookies[idx]! } })).json()) as { nombreCabecera: string; token: string };
    const t0 = performance.now();
    const res = await fetch(`${base}/api/demo/v1/inscripcion/solicitudes`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookies[idx]!,
        [csrf.nombreCabecera]: csrf.token,
        'idempotency-key': `g03-rep${rep}-${idx}`,
      },
      body: JSON.stringify({ ofertaId: oferta }),
      signal: AbortSignal.timeout(30_000),
    });
    const ms = performance.now() - t0;
    let estado: string | null = null;
    try {
      const j = (await res.json()) as { estado?: string };
      estado = j.estado ?? null;
    } catch { estado = null; }
    return { idx, status: res.status, estado, ms };
  }));

  const confirmadas = respuestas.filter((r) => r.status === 201 && r.estado === 'CONFIRMADA').length;
  const espera = respuestas.filter((r) => r.status === 202).length;
  const cupoRechazos = respuestas.filter((r) => r.status === 409).length;
  const otros = respuestas.length - confirmadas - espera - cupoRechazos;
  const lat = respuestas.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (p: number) => lat[Math.min(lat.length - 1, Math.ceil((p / 100) * lat.length) - 1)] ?? NaN;
  return {
    respuestas,
    confirmadas,
    espera,
    cupoRechazos,
    otros,
    p50: pct(50), p95: pct(95), p99: pct(99),
    sobreventa: confirmadas > 1,
  };
}

async function main(): Promise<void> {
  const base = requerirEnv('SIU_QA_NODE');
  const oferta = requerirEnv('SIU_QA_G03_OFERTA');
  const usuarios = JSON.parse(await readFile(requerirEnv('SIU_QA_G03_USUARIOS'), 'utf8')) as Usuario[];
  if (usuarios.length !== 100) throw new Error(`se esperan 100 usuarios sinteticos, hay ${usuarios.length}`);
  const repeticiones = Number(argumento('--repeticiones') ?? '1');
  const salida = resolve(argumento('--salida') ?? '.artifacts/g03-sin-nombre');
  if (repeticiones > 1 && !process.env['SIU_QA_G03_RESET']) {
    throw new Error('repeticiones > 1 requieren SIU_QA_G03_RESET (restaurar snapshot sintetico entre corridas)');
  }

  const reps = [];
  for (let r = 1; r <= repeticiones; r++) {
    if (r > 1) await execAsync('bash', ['-c', requerirEnv('SIU_QA_G03_RESET')]);
    reps.push({ rep: r, ...(await unaRepeticion(base, oferta, usuarios, r)) });
  }
  const criterios = reps.map((x) => ({
    rep: x.rep,
    confirmadas_exactamente_1: x.confirmadas === 1,
    sin_sobreventa: !x.sobreventa,
    espera_99: x.espera === 99,
    sin_otros_estados: x.otros === 0,
  }));
  const veredicto = criterios.every((c) => c.confirmadas_exactamente_1 && c.sin_sobreventa && c.sin_otros_estados)
    ? 'CUMPLE_CUPO'
    : 'FALLA_CUPO';
  await mkdir(salida, { recursive: true });
  const resumen = {
    base_sin_credenciales: 'SIU_QA_NODE',
    repeticiones,
    criterios,
    veredicto,
    detalle: reps.map(({ respuestas: _r, ...rest }) => rest),
  };
  await writeFile(resolve(salida, 'g03.json'), JSON.stringify(resumen, null, 2));
  console.log(JSON.stringify({ veredicto, salida }));
  process.exitCode = veredicto === 'CUMPLE_CUPO' && reps.every((x) => x.espera === 99) ? 0 : 1;
}

await main();
