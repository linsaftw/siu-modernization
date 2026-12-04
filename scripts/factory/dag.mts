// DAG de tareas: aciclico, paths dentro de la whitelist, sin escapes ni symlinks, owners exclusivos.
import { lstatSync, realpathSync, existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { LIMITS } from './types.mts';

export interface TaskSpec {
  id: string;
  owner: string; // slot o agente dueño (distinto del id de tarea por diseño)
  deps: string[];
  paths: string[];
}

export interface DagSpec {
  base_sha: string;
  owners: Record<string, string[]>; // owner -> prefijos que puede tocar
  tasks: TaskSpec[];
}

export interface DagOptions {
  repoRoot: string;
  whitelist: readonly string[]; // prefijos relativos permitidos, p.ej. "scripts/factory/"
}

export type DagResult = { ok: true; order: string[] } | { ok: false; errors: string[] };

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SHA_RE = /^[0-9a-f]{40,64}$/;

export function checkPath(rel: string, opts: DagOptions): string[] {
  const errs: string[] = [];
  if (rel.length === 0) return ['path vacio'];
  if (rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) errs.push(`path absoluto: ${rel}`);
  if (rel.includes('\\') || rel.includes('\0')) errs.push(`caracteres no permitidos: ${rel}`);
  const segs = rel.split('/');
  if (segs.some((s) => s === '..' || s === '.')) errs.push(`escape de directorio: ${rel}`);
  if (segs.some((s, i) => s === '' && i < segs.length - 1)) errs.push(`segmento vacio: ${rel}`);
  if (errs.length > 0) return errs;
  const allowed = opts.whitelist.some((p) => rel === p || rel.startsWith(p.endsWith('/') ? p : `${p}/`));
  if (!allowed) errs.push(`fuera de whitelist: ${rel}`);
  // Symlinks: ningun componente existente puede ser enlace; el destino real debe quedar dentro de la raiz.
  const root = resolve(opts.repoRoot);
  let cur = root;
  for (const s of segs) {
    cur = join(cur, s);
    if (!existsSync(cur)) break;
    if (lstatSync(cur).isSymbolicLink()) {
      errs.push(`symlink no permitido: ${rel}`);
      return errs;
    }
  }
  if (existsSync(join(root, rel))) {
    const real = realpathSync(join(root, rel));
    const realRoot = realpathSync(root);
    if (real !== realRoot && !real.startsWith(realRoot + sep)) errs.push(`destino real fuera de la raiz: ${rel}`);
  }
  return errs;
}

function norm(p: string): string {
  return p.endsWith('/') ? p.slice(0, -1) : p;
}

function overlaps(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
}

export function checkDag(spec: DagSpec, opts: DagOptions): DagResult {
  const errors: string[] = [];
  if (!SHA_RE.test(spec.base_sha)) errors.push('base_sha debe ser hex de 40-64 caracteres');
  if (!Array.isArray(spec.tasks) || spec.tasks.length === 0) return { ok: false, errors: ['sin tareas'] };
  if (spec.tasks.length > LIMITS.maxTasks) errors.push(`mas de ${LIMITS.maxTasks} tareas`);

  const byId = new Map<string, TaskSpec>();
  for (const t of spec.tasks) {
    if (!ID_RE.test(t.id)) errors.push(`id invalido: ${t.id}`);
    if (byId.has(t.id)) errors.push(`id duplicado: ${t.id}`);
    byId.set(t.id, t);
    if (t.owner === t.id) errors.push(`${t.id}: owner y task id deben ser distintos`);
    const ownerPrefixes = spec.owners[t.owner];
    if (!ownerPrefixes) errors.push(`${t.id}: owner desconocido ${t.owner}`);
    if (t.paths.length === 0) errors.push(`${t.id}: sin paths`);
    for (const p of t.paths) {
      errors.push(...checkPath(p, opts).map((e) => `${t.id}: ${e}`));
      if (ownerPrefixes && !ownerPrefixes.some((o) => norm(p) === norm(o) || norm(p).startsWith(`${norm(o)}/`))) {
        errors.push(`${t.id}: ${p} fuera de los prefijos del owner ${t.owner}`);
      }
    }
  }
  for (const t of spec.tasks) {
    for (const d of t.deps) {
      if (d === t.id) errors.push(`${t.id}: dependencia sobre si misma`);
      else if (!byId.has(d)) errors.push(`${t.id}: dependencia desconocida ${d}`);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  // Kahn: orden topologico; si sobran nodos hay ciclo.
  const indeg = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const t of spec.tasks) {
    indeg.set(t.id, t.deps.length);
    for (const d of t.deps) out.set(d, [...(out.get(d) ?? []), t.id]);
  }
  const queue = spec.tasks.filter((t) => t.deps.length === 0).map((t) => t.id);
  const order: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift() as string;
    order.push(id);
    for (const n of out.get(id) ?? []) {
      const left = (indeg.get(n) ?? 0) - 1;
      indeg.set(n, left);
      if (left === 0) queue.push(n);
    }
  }
  if (order.length !== spec.tasks.length) {
    const stuck = spec.tasks.map((t) => t.id).filter((id) => !order.includes(id));
    return { ok: false, errors: [`ciclo en el DAG: ${stuck.join(', ')}`] };
  }

  // Paths de tareas sin dependencia ordenada no pueden solaparse (owners exclusivos).
  const reach = reachability(spec.tasks);
  for (let i = 0; i < spec.tasks.length; i++) {
    for (let j = i + 1; j < spec.tasks.length; j++) {
      const a = spec.tasks[i] as TaskSpec;
      const b = spec.tasks[j] as TaskSpec;
      if (reach.get(a.id)?.has(b.id) || reach.get(b.id)?.has(a.id)) continue;
      for (const pa of a.paths) {
        for (const pb of b.paths) {
          if (overlaps(pa, pb)) errors.push(`solapamiento sin orden: ${a.id} (${pa}) y ${b.id} (${pb})`);
        }
      }
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, order };
}

// Cierre transitivo de dependencias: reach[x] = tareas que dependen (directa o indirectamente) de x.
function reachability(tasks: readonly TaskSpec[]): Map<string, Set<string>> {
  const direct = new Map<string, string[]>();
  for (const t of tasks) for (const d of t.deps) direct.set(d, [...(direct.get(d) ?? []), t.id]);
  const res = new Map<string, Set<string>>();
  for (const t of tasks) {
    const seen = new Set<string>();
    const stack = [...(direct.get(t.id) ?? [])];
    while (stack.length > 0) {
      const n = stack.pop() as string;
      if (seen.has(n)) continue;
      seen.add(n);
      stack.push(...(direct.get(n) ?? []));
    }
    res.set(t.id, seen);
  }
  return res;
}

// Base limpia: recibe la salida de `git status --porcelain`. Cualquier linea es sucio.
export function dirtyEntries(porcelain: string): string[] {
  return porcelain.split('\n').filter((l) => l.trim() !== '');
}
