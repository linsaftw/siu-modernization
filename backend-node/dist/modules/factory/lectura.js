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
import { readdir, stat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
export const NOMBRE_INFORME = 'informe.json';
export const NOMBRE_LEDGER = 'ledger.jsonl';
/** Mismo patron que scripts/factory/cli.mts para los nombres de run. */
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const ORIGENES = ['fixture-sintetico', 'evidencia-real'];
/** Desde src/modules/factory (o dist/modules/factory) hasta la raiz del repo. */
export const DIRECTORIO_FABRICA_POR_DEFECTO = fileURLToPath(new URL('../../../../../.artifacts/factory', import.meta.url));
async function mtimeDe(archivo) {
    try {
        return (await stat(archivo)).mtimeMs;
    }
    catch (error) {
        if (esNoEncontrado(error))
            return null;
        throw error;
    }
}
/** Run con mas reciente modificacion entre los que tienen informe o ledger. Sin directorio: null. */
export async function ultimoRun(base) {
    let entradas;
    try {
        entradas = await readdir(base, { withFileTypes: true });
    }
    catch (error) {
        if (esNoEncontrado(error))
            return null;
        throw error;
    }
    let mejor = null;
    for (const entrada of entradas) {
        if (!entrada.isDirectory() || !RUN_ID.test(entrada.name))
            continue;
        const dir = join(base, entrada.name);
        const mtimeInforme = await mtimeDe(join(dir, NOMBRE_INFORME));
        const mtimeLedger = await mtimeDe(join(dir, NOMBRE_LEDGER));
        if (mtimeInforme === null && mtimeLedger === null)
            continue;
        const mtime = Math.max(mtimeInforme ?? 0, mtimeLedger ?? 0);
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
/** Lee informe.json y verifica solo la forma minima; la validacion completa vive en el panel. */
export async function leerInforme(run) {
    if (!run.tieneInforme)
        return { ok: false, motivo: 'el run no tiene informe.json' };
    let json;
    try {
        json = JSON.parse(await readFile(join(run.dir, NOMBRE_INFORME), 'utf8'));
    }
    catch {
        return { ok: false, motivo: 'informe.json no es JSON valido' };
    }
    if (typeof json !== 'object' || json === null || Array.isArray(json)) {
        return { ok: false, motivo: 'informe.json no contiene un objeto' };
    }
    const o = json;
    if (typeof o['source'] !== 'string' || !ORIGENES.includes(o['source'])) {
        return { ok: false, motivo: 'origen desconocido en informe.json' };
    }
    if (typeof o['metrics'] !== 'object' || o['metrics'] === null) {
        return { ok: false, motivo: 'informe.json sin metrics' };
    }
    return { ok: true, informe: o };
}
/**
 * Recorre el ledger en streaming y conserva solo la ventana pedida. Memoria acotada por `limit`,
 * no por el tamano del archivo.
 */
export async function leerPaginaLedger(run, offset, limit) {
    if (!run.tieneLedger)
        return null;
    const flujo = createReadStream(join(run.dir, NOMBRE_LEDGER), { encoding: 'utf8' });
    const lineas = createInterface({ input: flujo, crlfDelay: Number.POSITIVE_INFINITY });
    let total = 0;
    let invalidas = 0;
    const eventos = [];
    try {
        for await (const linea of lineas) {
            if (linea.trim() === '')
                continue;
            let valor;
            try {
                valor = JSON.parse(linea);
            }
            catch {
                invalidas += 1;
                continue;
            }
            if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
                invalidas += 1;
                continue;
            }
            if (total >= offset && eventos.length < limit)
                eventos.push(valor);
            total += 1;
        }
    }
    finally {
        lineas.close();
        flujo.destroy();
    }
    return { total, invalidas, eventos };
}
function esNoEncontrado(error) {
    return typeof error === 'object' && error !== null && error.code === 'ENOENT';
}
//# sourceMappingURL=lectura.js.map