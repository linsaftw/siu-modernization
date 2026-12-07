/**
 * Lectura de solo lectura de los artefactos de la fabrica (scripts/factory).
 *
 * Estructura esperada, por run, bajo `.artifacts/factory/<run_id>/`:
 * - `informe.json`: salida de `scripts/dev.sh factory report` redirigida a archivo (InformeFabrica).
 * - `ledger.jsonl`: copia del ledger de eventos del run (una linea JSON por evento).
 *
 * Nada de este modulo escribe, ejecuta ni acepta rutas del cliente: el directorio viene de la
 * configuracion del plugin y el run se elige por fecha de modificacion.
 */
import { createReadStream } from 'node:fs';
import { lstat, readdir, stat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const NOMBRE_INFORME = 'informe.json';
export const NOMBRE_LEDGER = 'ledger.jsonl';
/** Artefactos adicionales producidos por la CLI (salida redirigida o `--write`). */
export const NOMBRE_PLAN = 'plan.json';
export const NOMBRE_REDGREEN = 'redgreen.json';
export const NOMBRE_PR_DRAFT = 'pr-draft.md';

/** Solo estos archivos hacen que un directorio sea considerado un run. */
const ARCHIVOS_RUN: readonly string[] = [
  NOMBRE_INFORME, NOMBRE_LEDGER, NOMBRE_PLAN, NOMBRE_REDGREEN, NOMBRE_PR_DRAFT,
];
const LIMITE_ARTEFACTO = 2 * 1024 * 1024;

/** Mismo patron que scripts/factory/cli.mts para los nombres de run. */
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const ORIGENES: readonly string[] = ['fixture-sintetico', 'evidencia-real'];

/** Desde src/modules/factory (o dist/modules/factory) hasta la raiz del repo. */
export const DIRECTORIO_FABRICA_POR_DEFECTO = fileURLToPath(
  new URL('../../../../.artifacts/factory', import.meta.url),
);

export interface RunLocal {
  readonly runId: string;
  readonly dir: string;
  readonly tieneInforme: boolean;
  readonly tieneLedger: boolean;
}

async function mtimeDe(archivo: string): Promise<number | null> {
  try {
    return (await stat(archivo)).mtimeMs;
  } catch (error: unknown) {
    if (esNoEncontrado(error)) return null;
    throw error;
  }
}

/** Run con mas reciente modificacion entre los que tienen informe o ledger. Sin directorio: null. */
export async function ultimoRun(base: string): Promise<RunLocal | null> {
  let entradas;
  try {
    entradas = await readdir(base, { withFileTypes: true });
  } catch (error: unknown) {
    if (esNoEncontrado(error)) return null;
    throw error;
  }
  let mejor: { run: RunLocal; mtime: number } | null = null;
  for (const entrada of entradas) {
    if (!entrada.isDirectory() || !RUN_ID.test(entrada.name)) continue;
    const dir = join(base, entrada.name);
    const mtimes = await Promise.all(ARCHIVOS_RUN.map((nombre) => mtimeDe(join(dir, nombre))));
    if (mtimes.every((valor) => valor === null)) continue;
    const mtime = Math.max(...mtimes.map((valor) => valor ?? 0));
    const mtimeInforme = mtimes[ARCHIVOS_RUN.indexOf(NOMBRE_INFORME)] ?? null;
    const mtimeLedger = mtimes[ARCHIVOS_RUN.indexOf(NOMBRE_LEDGER)] ?? null;
    if (mejor === null || mtime > mejor.mtime) {
      mejor = {
        run: {
          runId: entrada.name,
          dir,
          tieneInforme: mtimeInforme !== null,
          tieneLedger: mtimeLedger !== null,
        },
        mtime,
      };
    }
  }
  return mejor?.run ?? null;
}

export type ResultadoArchivo =
  | { readonly ok: true; readonly texto: string }
  | { readonly ok: false; readonly motivo: string };

/**
 * Lee un artefacto del run sin seguir symlinks y con tamano acotado. El nombre siempre sale de una
 * constante del modulo: nunca del cliente. Los errores se resumen en un motivo sin rutas ni stack.
 */
export async function leerArchivoRun(run: RunLocal, nombre: string): Promise<ResultadoArchivo> {
  const ruta = join(run.dir, nombre);
  try {
    const info = await lstat(ruta);
    if (!info.isFile()) return { ok: false, motivo: `${nombre} no es un archivo regular` };
    if (info.size > LIMITE_ARTEFACTO) return { ok: false, motivo: `${nombre} excede el tamano permitido` };
    return { ok: true, texto: await readFile(ruta, 'utf8') };
  } catch (error: unknown) {
    return { ok: false, motivo: esNoEncontrado(error) ? `el run no tiene ${nombre}` : `${nombre} no es legible` };
  }
}

export type ResultadoInforme =
  | { readonly ok: true; readonly informe: Record<string, unknown> }
  | { readonly ok: false; readonly motivo: string };

/** Lee informe.json y verifica solo la forma minima; la validacion completa vive en el panel. */
export async function leerInforme(run: RunLocal): Promise<ResultadoInforme> {
  const archivo = await leerArchivoRun(run, NOMBRE_INFORME);
  if (!archivo.ok) return archivo;
  let json: unknown;
  try {
    json = JSON.parse(archivo.texto);
  } catch {
    return { ok: false, motivo: 'informe.json no es JSON valido' };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return { ok: false, motivo: 'informe.json no contiene un objeto' };
  }
  const o = json as Record<string, unknown>;
  if (typeof o['source'] !== 'string' || !ORIGENES.includes(o['source'])) {
    return { ok: false, motivo: 'origen desconocido en informe.json' };
  }
  if (typeof o['metrics'] !== 'object' || o['metrics'] === null) {
    return { ok: false, motivo: 'informe.json sin metrics' };
  }
  return { ok: true, informe: o };
}

export interface PaginaLedger {
  /** Eventos JSON validos del ledger (sin contar lineas invalidas). */
  readonly total: number;
  readonly invalidas: number;
  readonly eventos: readonly unknown[];
}

/**
 * Recorre el ledger en streaming y conserva solo la ventana pedida. Memoria acotada por `limit`,
 * no por el tamano del archivo.
 */
export async function leerPaginaLedger(run: RunLocal, offset: number, limit: number): Promise<PaginaLedger | null> {
  if (!run.tieneLedger) return null;
  try {
    const info = await lstat(join(run.dir, NOMBRE_LEDGER));
    if (!info.isFile()) return null;
  } catch {
    return null;
  }
  const flujo = createReadStream(join(run.dir, NOMBRE_LEDGER), { encoding: 'utf8' });
  const lineas = createInterface({ input: flujo, crlfDelay: Number.POSITIVE_INFINITY });
  let total = 0;
  let invalidas = 0;
  const eventos: unknown[] = [];
  try {
    for await (const linea of lineas) {
      if (linea.trim() === '') continue;
      let valor: unknown;
      try {
        valor = JSON.parse(linea);
      } catch {
        invalidas += 1;
        continue;
      }
      if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
        invalidas += 1;
        continue;
      }
      if (total >= offset && eventos.length < limit) eventos.push(valor);
      total += 1;
    }
  } finally {
    lineas.close();
    flujo.destroy();
  }
  return { total, invalidas, eventos };
}

function esNoEncontrado(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ENOENT';
}
