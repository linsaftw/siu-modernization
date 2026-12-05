// Runner de tests red->green. Sin shell: solo `node --test` sobre archivos de raices permitidas.
// Cada veredicto se etiqueta "synthetic" o "real" segun el origen del caso.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, join, resolve, sep } from 'node:path';
import { APPROVED_ACTIONS, checkActions } from './allowlist.mts';
import { LIMITS } from './types.mts';

const ENV_ALLOW = ['PATH', 'LANG', 'TZ'] as const;
const TEST_NAME_RE = /\.test\.(mjs|mts|ts)$/;
const SECRET_RE = /(token|secret|password|passwd|api[_-]?key|authorization)(\s*[=:]\s*)(?:(?:bearer|basic)\s+)?\S+|AKIA[0-9A-Z]{16}/gi;

export interface TapCounts {
  tests: number;
  pass: number;
  fail: number;
  skipped: number;
}

export interface RunResult {
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  tap: TapCounts;
  output: string; // stdout+stderr saneado y truncado
}

export function scrub(text: string): string {
  const cut = text.length > LIMITS.maxOutputBytes ? text.slice(0, LIMITS.maxOutputBytes) + '\n[truncado]' : text;
  return cut.replace(SECRET_RE, '$1$2[REDACTED]');
}

export function parseTap(text: string): TapCounts {
  const get = (name: string): number => {
    const m = new RegExp(`^# ${name} (\\d+)$`, 'm').exec(text);
    return m ? Number(m[1]) : 0;
  };
  return { tests: get('tests'), pass: get('pass'), fail: get('fail'), skipped: get('skipped') };
}

// Valida que el archivo exista, sea de test y resida dentro de una raiz permitida (sin symlinks que escapen).
export function validateTestFile(file: string, allowedRoots: readonly string[]): string[] {
  const errs: string[] = [];
  if (!isAbsolute(file)) errs.push(`ruta no absoluta: ${file}`);
  if (!TEST_NAME_RE.test(basename(file))) errs.push(`no es archivo de test: ${basename(file)}`);
  if (!existsSync(file)) return [...errs, `no existe: ${file}`];
  const real = realpathSync(file);
  const ok = allowedRoots.some((r) => {
    let rr: string;
    try { rr = realpathSync(r); } catch { return false; }
    return real === rr || real.startsWith(rr + sep);
  });
  if (!ok) errs.push(`fuera de raices permitidas: ${real}`);
  return errs;
}

export interface RunSpec {
  cwd: string; // checkout donde se ejecuta (baseline o parcheado)
  testFile: string; // ruta absoluta del test (dentro de allowedRoots)
  allowedRoots: readonly string[];
  timeoutMs?: number;
}

export async function runTest(spec: RunSpec): Promise<RunResult> {
  const errs = validateTestFile(spec.testFile, spec.allowedRoots);
  if (errs.length > 0) throw new Error(errs.join('; '));
  const timeout = Math.min(Math.max(spec.timeoutMs ?? LIMITS.defaultTimeoutMs, 1), LIMITS.maxTimeoutMs);
  const env: NodeJS.ProcessEnv = {};
  for (const k of ENV_ALLOW) if (process.env[k] !== undefined) env[k] = process.env[k];
  const started = Date.now();
  return await new Promise<RunResult>((done) => {
    const child = spawn(process.execPath, ['--test', '--test-reporter=tap', spec.testFile], {
      cwd: resolve(spec.cwd),
      env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let timedOut = false;
    const cap = LIMITS.maxOutputBytes * 4;
    const append = (chunk: Buffer): void => {
      if (out.length < cap) out += chunk.toString('utf8');
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeout);
    child.on('close', (code) => {
      clearTimeout(timer);
      done({
        exitCode: timedOut ? null : code,
        timedOut,
        durationMs: Date.now() - started,
        tap: parseTap(out),
        output: scrub(out),
      });
    });
  });
}

export function sha256Of(file: string): string {
  return 'sha256:' + createHash('sha256').update(readFileSync(file)).digest('hex');
}

export interface RedGreenInput {
  label: 'synthetic' | 'real';
  baselineDir: string; // checkout con el bug (debe fallar)
  patchedDir: string; // checkout con el parche (debe pasar)
  testRel: string; // ruta relativa del test, igual en ambos checkouts
  allowedRoots: readonly string[];
  timeoutMs?: number;
}

export interface RedGreenVerdict {
  verdict: 'PASS' | 'FAIL' | 'INVALID';
  label: 'synthetic' | 'real';
  reason: string;
  test_hash: string | null;
  red: RunResult | null;
  green: RunResult | null;
}

// PASS solo si: baseline rojo con fallos reales, parche verde sin fallos, y el archivo de test tiene el mismo hash en ambos.
export async function redGreen(input: RedGreenInput): Promise<RedGreenVerdict> {
  const gate = checkActions(['redgreen'], APPROVED_ACTIONS);
  if (!gate.ok) return { verdict: 'INVALID', label: input.label, reason: gate.errors.join('; '), test_hash: null, red: null, green: null };
  const redFile = join(input.baselineDir, input.testRel);
  const greenFile = join(input.patchedDir, input.testRel);
  if (!existsSync(redFile) || !existsSync(greenFile)) {
    return { verdict: 'INVALID', label: input.label, reason: 'test ausente en uno de los checkouts', test_hash: null, red: null, green: null };
  }
  const errsRaiz = [...validateTestFile(redFile, input.allowedRoots), ...validateTestFile(greenFile, input.allowedRoots)];
  if (errsRaiz.length > 0) {
    return { verdict: 'INVALID', label: input.label, reason: errsRaiz.join('; '), test_hash: null, red: null, green: null };
  }
  const hashRed = sha256Of(redFile);
  const hashGreen = sha256Of(greenFile);
  if (hashRed !== hashGreen) {
    return { verdict: 'INVALID', label: input.label, reason: 'el archivo de test cambio entre baseline y parche (debilitado)', test_hash: null, red: null, green: null };
  }
  const red = await runTest({ cwd: input.baselineDir, testFile: redFile, allowedRoots: input.allowedRoots, ...(input.timeoutMs !== undefined ? { timeoutMs: input.timeoutMs } : {}) });
  const green = await runTest({ cwd: input.patchedDir, testFile: greenFile, allowedRoots: input.allowedRoots, ...(input.timeoutMs !== undefined ? { timeoutMs: input.timeoutMs } : {}) });
  const base = { label: input.label, test_hash: hashRed, red, green };
  if (red.timedOut || green.timedOut) return { ...base, verdict: 'FAIL', reason: 'timeout' };
  if (red.exitCode === 0 || red.tap.fail === 0) {
    return { ...base, verdict: 'INVALID', reason: 'el baseline no reproduce el fallo (no hay rojo)' };
  }
  if (green.exitCode !== 0 || green.tap.fail > 0 || green.tap.pass === 0) {
    return { ...base, verdict: 'FAIL', reason: 'el parche no pasa el test' };
  }
  return { ...base, verdict: 'PASS', reason: `rojo ${red.tap.fail} fallo(s) -> verde ${green.tap.pass} ok, hash de test igual` };
}
