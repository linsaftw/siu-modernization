/**
 * Parseo estricto de los artefactos reales de scripts/factory y del inventario de licencias.
 *
 * Solo se aceptan campos con forma conocida: un artefacto inesperado se reporta como no disponible,
 * nunca como datos. No se ejecuta la CLI, no se escriben archivos y no se devuelve texto crudo del
 * artefacto (evita inyeccion de instrucciones desde logs, PR drafts o nombres de componentes).
 */
import { lstat, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Resultado<T> = { ok: true; dato: T } | { ok: false; motivo: string };

const MOTIVO_FORMA = 'artefacto con estructura inesperada';
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SHA_RE = /^[0-9a-f]{40,64}$/;
const HASH_RE = /^sha256:[0-9a-f]{64}$/;
const DECIMAL_RE = /^\d{1,12}(\.\d{1,6})?$/;
const IMPRIMIBLE_RE = /^[\x20-\x7e]+$/;
const LIMITE_SBOM = 2 * 1024 * 1024;

/** Desde src/modules/factory (o dist/modules/factory) hasta docs/release en la raiz del repo. */
export const DIRECTORIO_SBOM_POR_DEFECTO = fileURLToPath(
  new URL('../../../../docs/release', import.meta.url),
);

function objeto(valor: unknown): Record<string, unknown> | null {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
    ? valor as Record<string, unknown>
    : null;
}

function cadena(valor: unknown, patron: RegExp, maximo: number): string | null {
  return typeof valor === 'string' && valor.length <= maximo && patron.test(valor) ? valor : null;
}

function arreglo(valor: unknown, maximo: number): unknown[] | null {
  return Array.isArray(valor) && valor.length <= maximo ? valor : null;
}

function entero(valor: unknown, minimo: number, maximo: number): number | null {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= minimo && valor <= maximo
    ? valor
    : null;
}

/** Path relativo, sin absolutos, escapes, segmentos vacios ni caracteres de shell. */
function rutaSegura(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.length === 0 || valor.length > 200) return null;
  if (valor.startsWith('/') || /^[A-Za-z]:/.test(valor) || /[\\\0]/.test(valor)) return null;
  const partes = valor.split('/');
  if (partes.some((p) => p === '' || p === '.' || p === '..' || !/^[A-Za-z0-9._-]+$/.test(p))) return null;
  return valor;
}

export interface TareaPlan {
  readonly id: string;
  readonly owner: string;
  readonly deps: readonly string[];
  readonly paths: readonly string[];
}

export interface Plan {
  readonly base_sha: string;
  readonly orden: readonly string[];
  readonly tareas: readonly TareaPlan[];
  readonly owners: Readonly<Record<string, readonly string[]>>;
}

/** `plan.json`: salida de `factory plan <dag.json> --write`, con el orden calculado por dag.mts. */
export function parsePlan(texto: string): Resultado<Plan> {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    return { ok: false, motivo: 'plan.json no es JSON valido' };
  }
  const raiz = objeto(json);
  if (raiz === null) return { ok: false, motivo: MOTIVO_FORMA };
  const baseSha = cadena(raiz['base_sha'], SHA_RE, 64);
  const orden = arreglo(raiz['order'], 200);
  const tareas = arreglo(raiz['tasks'], 200);
  const owners = objeto(raiz['owners']);
  if (baseSha === null || orden === null || tareas === null || tareas.length === 0 || owners === null) {
    return { ok: false, motivo: MOTIVO_FORMA };
  }

  const prefijosOwners: Record<string, readonly string[]> = {};
  for (const [owner, valor] of Object.entries(owners)) {
    const lista = arreglo(valor, 50);
    if (!ID_RE.test(owner) || lista === null || Object.keys(prefijosOwners).length >= 50) {
      return { ok: false, motivo: MOTIVO_FORMA };
    }
    const rutas: string[] = [];
    for (const entrada of lista) {
      const ruta = rutaSegura(entrada);
      if (ruta === null) return { ok: false, motivo: MOTIVO_FORMA };
      rutas.push(ruta);
    }
    prefijosOwners[owner] = rutas;
  }

  const vistas: TareaPlan[] = [];
  for (const tarea of tareas) {
    const t = objeto(tarea);
    if (t === null) return { ok: false, motivo: MOTIVO_FORMA };
    const id = cadena(t['id'], ID_RE, 128);
    const owner = cadena(t['owner'], ID_RE, 128);
    const deps = arreglo(t['deps'], 200);
    const paths = arreglo(t['paths'], 50);
    if (id === null || owner === null || deps === null || paths === null || paths.length === 0
        || !(owner in prefijosOwners)) {
      return { ok: false, motivo: MOTIVO_FORMA };
    }
    const dependencias: string[] = [];
    for (const d of deps) {
      const dep = cadena(d, ID_RE, 128);
      if (dep === null) return { ok: false, motivo: MOTIVO_FORMA };
      dependencias.push(dep);
    }
    const rutas: string[] = [];
    for (const p of paths) {
      const ruta = rutaSegura(p);
      if (ruta === null) return { ok: false, motivo: MOTIVO_FORMA };
      rutas.push(ruta);
    }
    vistas.push({ id, owner, deps: dependencias, paths: rutas });
  }

  const ids = new Set(vistas.map((t) => t.id));
  const ordenIds = orden.map((valor) => cadena(valor, ID_RE, 128));
  if (ids.size !== vistas.length || ordenIds.length !== vistas.length
      || ordenIds.some((id) => id === null) || new Set(ordenIds).size !== vistas.length
      || ordenIds.some((id) => id !== null && !ids.has(id))) {
    return { ok: false, motivo: MOTIVO_FORMA };
  }
  return {
    ok: true,
    dato: {
      base_sha: baseSha,
      orden: ordenIds as string[],
      tareas: vistas,
      owners: prefijosOwners,
    },
  };
}

export interface Tap {
  readonly tests: number;
  readonly pass: number;
  readonly fail: number;
  readonly skipped: number;
}

export interface ResultadoRun {
  readonly exitCode: number | null;
  readonly timedOut: boolean;
  readonly durationMs: number;
  readonly tap: Tap;
}

export interface Baseline {
  readonly veredicto: 'PASS' | 'FAIL' | 'INVALID';
  readonly etiqueta: 'synthetic' | 'real';
  readonly motivo: string;
  readonly test_hash: string | null;
  readonly rojo: ResultadoRun | null;
  readonly verde: ResultadoRun | null;
}

function resultadoRun(valor: unknown): ResultadoRun | null {
  if (valor === null) return null;
  const o = objeto(valor);
  if (o === null || typeof o['timedOut'] !== 'boolean') return null;
  const tap = objeto(o['tap']);
  if (tap === null) return null;
  const tests = entero(tap['tests'], 0, 1_000_000);
  const pass = entero(tap['pass'], 0, 1_000_000);
  const fail = entero(tap['fail'], 0, 1_000_000);
  const skipped = entero(tap['skipped'], 0, 1_000_000);
  const duracion = entero(o['durationMs'], 0, 86_400_000);
  const salida = o['exitCode'];
  const exitCode = salida === null ? null : entero(salida, -255, 255);
  if (!('exitCode' in o) || tests === null || pass === null || fail === null || skipped === null
      || duracion === null || (salida !== null && exitCode === null)) {
    return null;
  }
  // `output` del runner se descarta: puede contener salida de tests y nunca se publica.
  return { exitCode, timedOut: o['timedOut'], durationMs: duracion, tap: { tests, pass, fail, skipped } };
}

/** `redgreen.json`: veredicto de runner.mts. Se publican contadores, nunca la salida cruda. */
export function parseBaseline(texto: string): Resultado<Baseline> {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    return { ok: false, motivo: 'redgreen.json no es JSON valido' };
  }
  const o = objeto(json);
  if (o === null) return { ok: false, motivo: MOTIVO_FORMA };
  const veredicto = cadena(o['verdict'], /^(PASS|FAIL|INVALID)$/, 8);
  const etiqueta = cadena(o['label'], /^(synthetic|real)$/, 10);
  const motivo = cadena(o['reason'], IMPRIMIBLE_RE, 300);
  const hash = o['test_hash'];
  const testHash = hash === null ? null : cadena(hash, HASH_RE, 71);
  if (veredicto === null || etiqueta === null || motivo === null || hash === undefined
      || (hash !== null && testHash === null)) {
    return { ok: false, motivo: MOTIVO_FORMA };
  }
  if (!('red' in o) || !('green' in o)) return { ok: false, motivo: MOTIVO_FORMA };
  const rojo = resultadoRun(o['red']);
  const verde = resultadoRun(o['green']);
  if (rojo === undefined || verde === undefined) return { ok: false, motivo: MOTIVO_FORMA };
  return {
    ok: true,
    dato: {
      veredicto: veredicto as Baseline['veredicto'],
      etiqueta: etiqueta as Baseline['etiqueta'],
      motivo,
      test_hash: testHash,
      rojo,
      verde,
    },
  };
}

export interface ArtefactoRevision {
  readonly path: string;
  readonly sha256: string;
}

export interface Revision {
  readonly run_id: string;
  readonly base_sha: string;
  readonly head_sha: string;
  readonly artifact_hash: string;
  readonly revisor: string | null;
  readonly decision: 'APPROVE' | 'REJECT' | null;
  readonly hallazgos: number | null;
  readonly aprobada: boolean;
  readonly artefactos: readonly ArtefactoRevision[];
}

/** `pr-draft.md`: solo campos validados del borrador local; el titulo libre nunca se publica. */
export function parseRevision(texto: string): Resultado<Revision> {
  const encontrar = (patron: RegExp): string | null => patron.exec(texto)?.[1] ?? null;
  const runId = encontrar(/^- Run: `([A-Za-z0-9][A-Za-z0-9._-]{0,127})`$/m);
  const baseSha = encontrar(/^- Base SHA: `([0-9a-f]{40,64})`$/m);
  const headSha = encontrar(/^- Head SHA: `([0-9a-f]{40,64})`$/m);
  const hash = encontrar(/^- Hash de artefactos: `(sha256:[0-9a-f]{64})`$/m);
  if (runId === null || baseSha === null || headSha === null || hash === null) {
    return { ok: false, motivo: 'pr-draft.md sin SHA o hash verificables' };
  }
  const revisor = encontrar(/^- Revisor: `([A-Za-z0-9][A-Za-z0-9._-]{0,127})`/m);
  const decision = encontrar(/^- Decision: (APPROVE|REJECT); hallazgos: (\d{1,6})$/m);
  const textoHallazgos = encontrar(/^- Decision: (?:APPROVE|REJECT); hallazgos: (\d{1,6})$/m);
  const hallazgos = textoHallazgos === null ? null : entero(Number(textoHallazgos), 0, 999_999);
  const aprobada = /^- Revision independiente: APROBADA para este SHA/m.test(texto);
  if (decision !== null && hallazgos === null) return { ok: false, motivo: MOTIVO_FORMA };

  const artefactos: ArtefactoRevision[] = [];
  for (const linea of texto.split('\n')) {
    const coincidencia = /^\| `([^`]+)` \| `(sha256:[0-9a-f]{64})` \|$/.exec(linea);
    if (coincidencia === null) continue;
    const ruta = rutaSegura(coincidencia[1]);
    const sha = cadena(coincidencia[2], HASH_RE, 71);
    if (ruta === null || sha === null || artefactos.length >= 200) {
      return { ok: false, motivo: MOTIVO_FORMA };
    }
    artefactos.push({ path: ruta, sha256: sha });
  }
  return {
    ok: true,
    dato: {
      run_id: runId,
      base_sha: baseSha,
      head_sha: headSha,
      artifact_hash: hash,
      revisor,
      decision: decision === null ? null : decision as 'APPROVE' | 'REJECT',
      hallazgos,
      aprobada,
      artefactos,
    },
  };
}

export interface Presupuesto {
  readonly limite: string | null;
  readonly consumo: string | null;
  readonly estado_costo: 'unknown' | 'partial' | 'known';
  readonly excedido: boolean | null;
}

/** Presupuesto del informe real: nunca se inventa un limite cuando el informe no lo trae. */
export function presupuestoDe(informe: Record<string, unknown>): Resultado<Presupuesto> {
  const metricas = objeto(informe['metrics']);
  if (metricas === null) return { ok: false, motivo: MOTIVO_FORMA };
  const costo = objeto(metricas['cost']);
  const presupuesto = objeto(metricas['budget']);
  if (costo === null || presupuesto === null) return { ok: false, motivo: MOTIVO_FORMA };
  const estado = cadena(costo['status'], /^(unknown|partial|known)$/, 10);
  if (estado === null) return { ok: false, motivo: MOTIVO_FORMA };
  const consumo = estado === 'unknown' ? null : cadena(costo['known_total'], DECIMAL_RE, 20);
  if (estado !== 'unknown' && consumo === null) return { ok: false, motivo: MOTIVO_FORMA };
  const limite = presupuesto['limit'] === null ? null : cadena(presupuesto['limit'], DECIMAL_RE, 20);
  const excedido = presupuesto['exceeded'];
  if (limite === undefined || (limite === null && excedido !== null)
      || (excedido !== null && typeof excedido !== 'boolean')) {
    return { ok: false, motivo: MOTIVO_FORMA };
  }
  return {
    ok: true,
    dato: { limite, consumo, estado_costo: estado as Presupuesto['estado_costo'], excedido: excedido as boolean | null },
  };
}

export interface FilaLicencia {
  readonly proyecto: string;
  readonly licencia: string;
  readonly componentes: number;
  readonly clasificacion: string;
}

export interface InventarioLicencias {
  readonly filas: readonly FilaLicencia[];
  readonly total: number;
  readonly sboms: number;
  readonly componentes_sin_licencia: number;
  readonly licencias_prohibidas: number;
}

const FORBIDDEN_RE = /^(A?GPL|SSPL)-/i;
const FORBIDDEN_NAME_RE = /\b(GNU (Affero )?General Public|Server Side Public)\b/i;

/** Misma regla que scripts/factory/licenses.mts: AND exige todas; OR basta una permitida. */
function licenciaProhibida(expresion: string): boolean {
  if (FORBIDDEN_NAME_RE.test(expresion)) return true;
  const alternativas = expresion.split(/\s+OR\s+/i).map((a) => a.replace(/[()]/g, '').trim());
  if (alternativas.length > 1) return alternativas.every(licenciaProhibida);
  return expresion.split(/\s+AND\s+/i)
    .some((p) => FORBIDDEN_RE.test(p.replace(/[()]/g, '').trim()));
}

function clasificacion(licencia: string): string {
  if (licencia === 'DESCONOCIDA') return 'desconocida; revisar antes de distribuir';
  if (/GPL|MPL|EPL|CDDL/i.test(licencia)) return 'copyleft; revisar condiciones';
  return 'declarada; validar obligaciones';
}

function licenciaDe(componente: unknown): string | null {
  const c = objeto(componente);
  if (c === null) return null;
  const licencias = arreglo(c['licenses'], 20);
  if (licencias === null || licencias.length === 0) return 'DESCONOCIDA';
  const primera = objeto(licencias[0]);
  if (primera === null) return null;
  const expression = primera['expression'];
  if (typeof expression === 'string' && expression.trim() !== '') return cadena(expression.trim(), IMPRIMIBLE_RE, 100);
  const licencia = objeto(primera['license']);
  if (licencia === null) return null;
  const id = licencia['id'];
  if (typeof id === 'string' && id.trim() !== '') return cadena(id.trim(), IMPRIMIBLE_RE, 100);
  const nombre = licencia['name'];
  if (typeof nombre === 'string' && nombre.trim() !== '') return cadena(nombre.trim(), IMPRIMIBLE_RE, 100);
  return null;
}

/** Inventario derivado de los SBOM CycloneDX versionados: ni un solo dato estimado. */
export async function leerInventarioLicencias(directorio: string): Promise<Resultado<InventarioLicencias>> {
  let entradas;
  try {
    entradas = await readdir(directorio, { withFileTypes: true });
  } catch {
    return { ok: false, motivo: 'sin SBOM CycloneDX disponibles' };
  }
  const archivos = entradas
    .filter((e) => e.isFile() && /^sbom-.+\.json$/.test(e.name))
    .map((e) => e.name)
    .sort();
  if (archivos.length === 0) return { ok: false, motivo: 'sin SBOM CycloneDX disponibles' };

  const conteos = new Map<string, number>();
  let sinLicencia = 0;
  let prohibidas = 0;
  for (const archivo of archivos) {
    const ruta = join(directorio, archivo);
    try {
      if (!(await lstat(ruta)).isFile()) return { ok: false, motivo: MOTIVO_FORMA };
    } catch {
      return { ok: false, motivo: MOTIVO_FORMA };
    }
    let texto: string;
    try {
      if ((await lstat(ruta)).size > LIMITE_SBOM) return { ok: false, motivo: MOTIVO_FORMA };
      texto = await readFile(ruta, 'utf8');
    } catch {
      return { ok: false, motivo: MOTIVO_FORMA };
    }
    let json: unknown;
    try {
      json = JSON.parse(texto);
    } catch {
      return { ok: false, motivo: 'SBOM invalido: JSON mal formado' };
    }
    const sbom = objeto(json);
    if (sbom === null || sbom['bomFormat'] !== 'CycloneDX' || !Array.isArray(sbom['components'])) {
      return { ok: false, motivo: 'SBOM invalido: no es CycloneDX' };
    }
    if (sbom['components'].length > 20_000) return { ok: false, motivo: MOTIVO_FORMA };
    const proyecto = cadena(archivo.replace(/^sbom-/, '').replace(/\.json$/, ''), ID_RE, 64);
    if (proyecto === null) return { ok: false, motivo: MOTIVO_FORMA };
    for (const componente of sbom['components']) {
      const licencia = licenciaDe(componente);
      if (licencia === null) return { ok: false, motivo: MOTIVO_FORMA };
      if (licencia === 'DESCONOCIDA') sinLicencia += 1;
      else if (licenciaProhibida(licencia)) prohibidas += 1;
      const clave = `${proyecto}\u0000${licencia}`;
      conteos.set(clave, (conteos.get(clave) ?? 0) + 1);
    }
  }
  const filas: FilaLicencia[] = [...conteos.entries()]
    .map(([clave, componentes]) => {
      const [proyecto = '', licencia = ''] = clave.split('\u0000');
      return { proyecto, licencia, componentes, clasificacion: clasificacion(licencia) };
    })
    .sort((a, b) => a.proyecto.localeCompare(b.proyecto) || a.licencia.localeCompare(b.licencia));
  return {
    ok: true,
    dato: {
      filas,
      total: filas.length,
      sboms: archivos.length,
      componentes_sin_licencia: sinLicencia,
      licencias_prohibidas: prohibidas,
    },
  };
}

export interface Control {
  readonly id: string;
  readonly titulo: string;
  readonly estado: 'activo';
  readonly evidencia: string;
  readonly detalle: string;
}

/** Controles reales declarados en el codigo de scripts/factory; sin valores secretos. */
export const CONTROLES: readonly Control[] = [
  {
    id: 'secretos',
    titulo: 'Redaccion de secretos',
    estado: 'activo',
    evidencia: 'scripts/factory/runner.mts:scrub',
    detalle: 'La salida de los tests se redacta antes de publicarse; esta API no devuelve salida cruda ni valores de secretos.',
  },
  {
    id: 'inyeccion',
    titulo: 'Sin shell ni entorno heredado',
    estado: 'activo',
    evidencia: 'scripts/factory/runner.mts:runTest',
    detalle: 'Los tests corren con node --test, shell: false y entorno limitado a PATH, LANG y TZ; la API no ejecuta comandos.',
  },
  {
    id: 'sandbox',
    titulo: 'Raices permitidas y timeout',
    estado: 'activo',
    evidencia: 'scripts/factory/runner.mts:validateTestFile',
    detalle: 'Solo archivos de test dentro de raices permitidas, sin symlinks que escapen y con timeout acotado.',
  },
];

/** Duplicado de APPROVED_ACTIONS de scripts/factory/allowlist.mts; un test comprueba la sincronizacion. */
export const ACCIONES_APROBADAS: readonly string[] = [
  'plan', 'check-base', 'event', 'report', 'redgreen', 'pr-draft', 'licencias',
];
