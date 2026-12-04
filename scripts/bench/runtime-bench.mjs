// Bench reproducible Bun vs Node para backend-node: arranque, RSS/HWM y latencia de /health.
// Uso: node scripts/bench/runtime-bench.mjs <bun|node> [requests=100]
// Sin DB: DATABASE_URL apunta a un puerto cerrado; el pool es perezoso y /health no consulta DB.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const runtime = process.argv[2];
const N = Number(process.argv[3] ?? 100);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../backend-node');
const port = 18000 + Math.floor(Math.random() * 1000);
const url = `http://127.0.0.1:${port}/api/demo/v1/health`;

const cmd = runtime === 'bun' ? ['bun', ['src/main.ts']] : ['node', ['dist/main.js']];
const env = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  NODE_ENV: 'production',
  HOST: '127.0.0.1',
  PORT: String(port),
  LOG_LEVEL: 'warn',
  DATABASE_URL: 'postgres://bench:bench@127.0.0.1:1/bench',
  DB_CONNECTION_TIMEOUT_MS: '500',
};

const t0 = performance.now();
const child = spawn(cmd[0], cmd[1], { cwd: root, env, stdio: ['ignore', 'ignore', 'pipe'] });
let stderr = '';
child.stderr.on('data', (d) => (stderr += d));

function rss(pid) {
  const st = readFileSync(`/proc/${pid}/status`, 'utf8');
  const get = (k) => Number(st.match(new RegExp(`^${k}:\\s+(\\d+)`, 'm'))?.[1] ?? 0) / 1024;
  return { rssMB: +get('VmRSS').toFixed(1), hwmMB: +get('VmHWM').toFixed(1) };
}

async function until200() {
  for (;;) {
    try {
      const r = await fetch(url);
      if (r.status === 200) return;
    } catch {
      /* aun no escucha */
    }
    await new Promise((r) => setImmediate(r));
  }
}

const timeout = setTimeout(() => { child.kill('SIGKILL'); console.error('timeout arranque'); process.exit(2); }, 30000);
await until200();
const startupMs = +(performance.now() - t0).toFixed(1);
const afterStart = rss(child.pid);

const lat = [];
for (let i = 0; i < N; i++) {
  const s = performance.now();
  const r = await fetch(url);
  await r.arrayBuffer();
  if (r.status !== 200) throw new Error(`status ${r.status}`);
  lat.push(performance.now() - s);
}
const afterLoad = rss(child.pid);
clearTimeout(timeout);
child.kill('SIGTERM');
await new Promise((r) => child.once('exit', r));

lat.sort((a, b) => a - b);
const pct = (p) => +lat[Math.min(lat.length - 1, Math.ceil((p / 100) * lat.length) - 1)].toFixed(2);
const out = {
  runtime,
  runtimeVersion: runtime === 'bun' ? (await runVer('bun')) : process.version,
  requests: N,
  startupMs,
  rssAfterStartMB: afterStart.rssMB,
  rssAfterLoadMB: afterLoad.rssMB,
  peakHwmMB: afterLoad.hwmMB,
  p50ms: pct(50),
  p95ms: pct(95),
  maxms: +lat[lat.length - 1].toFixed(2),
  stderrTail: stderr.split('\n').slice(-3).join(' | ').slice(0, 300),
};
console.log(JSON.stringify(out));

async function runVer(bin) {
  return new Promise((res) => {
    const p = spawn(bin, ['--version']);
    let o = '';
    p.stdout.on('data', (d) => (o += d));
    p.on('exit', () => res(o.trim()));
  });
}
