// Smoke HTTP sin autenticacion: fixture sintetica, no ejecuta servicios.
// Uso: node scripts/bench/smoke.mjs <url> [--pid <pid>] [--salida <archivo>]
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--'));
const valor = (nombre) => {
  const i = args.indexOf(nombre);
  return i < 0 ? undefined : args[i + 1];
};
if (!url || !/^https?:\/\//.test(url)) throw new Error('uso: smoke.mjs <url> [--pid <pid>] [--salida <archivo>]');
const pid = valor('--pid');
if (pid !== undefined && !/^\d+$/.test(pid)) throw new Error('--pid debe ser numerico');
const concurrencias = [10, 100, 500];
const ventanas = 3;
const warmupMs = 200;
const ventanaMs = 1000;

async function muestrearRss() {
  if (!pid) return null;
  try {
    const status = await (await import('node:fs/promises')).readFile(`/proc/${pid}/status`, 'utf8');
    const kb = Number(status.match(/^VmRSS:\s+(\d+)/m)?.[1]);
    return Number.isFinite(kb) ? +(kb / 1024).toFixed(1) : null;
  } catch {
    return null;
  }
}
async function solicitar() {
  const inicio = performance.now();
  try {
    const respuesta = await fetch(url);
    await respuesta.arrayBuffer();
    return { ms: performance.now() - inicio, ok: respuesta.ok, error: respuesta.ok ? null : `HTTP_${respuesta.status}` };
  } catch (error) {
    return { ms: performance.now() - inicio, ok: false, error: error?.cause?.code ?? error?.name ?? 'error' };
  }
}
async function carga(vus, hasta) {
  const latencias = [];
  let errores = 0;
  const erroresPorTipo = {};
  await Promise.all(Array.from({ length: vus }, async () => {
    while (performance.now() < hasta) {
      const resultado = await solicitar();
      if (performance.now() < hasta) {
        latencias.push(resultado.ms);
        if (!resultado.ok) {
          errores++;
          erroresPorTipo[resultado.error] = (erroresPorTipo[resultado.error] ?? 0) + 1;
        }
      }
    }
  }));
  latencias.sort((a, b) => a - b);
  const pct = (p) => latencias.length ? +latencias[Math.min(latencias.length - 1, Math.ceil(p * latencias.length) - 1)].toFixed(2) : null;
  return { peticiones: latencias.length, errores, erroresPorTipo, rps: +(latencias.length / (ventanaMs / 1000)).toFixed(2), p50ms: pct(0.5), p95ms: pct(0.95) };
}

await carga(1, performance.now() + warmupMs);
const resultados = [];
for (const concurrencia of concurrencias) {
  const ventanasResultado = [];
  let rssMB = null;
  for (let i = 0; i < ventanas; i++) {
    const fin = performance.now() + ventanaMs;
    const muestra = await carga(concurrencia, fin);
    ventanasResultado.push(muestra);
    rssMB = await muestrearRss();
  }
  resultados.push({ concurrencia, ventanas: ventanasResultado, rssMB });
}
const reporte = { fixture: 'synthetic-http-smoke', url, ventanasMs: ventanaMs, repeticiones: ventanas, resultados };
const salida = valor('--salida');
if (salida) {
  await mkdir(dirname(salida), { recursive: true });
  await writeFile(salida, `${JSON.stringify(reporte, null, 2)}\n`);
}
console.log(JSON.stringify(reporte));
