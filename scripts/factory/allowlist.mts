// D03 allowlist: una accion solo corre si esta en la lista aprobada. Nombres en minusculas con puntos o guiones.
// Lo no listado, lo mal formado y lo duplicado se rechaza; nunca se ejecuta por defecto.
const ACTION_RE = /^[a-z][a-z0-9]*([._-][a-z0-9]+)*$/;

// Acciones que la fabrica puede ejecutar (comandos de la CLI y runners). Cualquier otra se rechaza en ejecucion.
export const APPROVED_ACTIONS: readonly string[] = [
  'plan', 'check-base', 'event', 'report', 'redgreen', 'pr-draft', 'licencias',
];

export type AllowResult = { ok: true; actions: string[] } | { ok: false; denied: string[]; errors: string[] };

export function checkActions(requested: readonly string[], approved: readonly string[]): AllowResult {
  const errors: string[] = [];
  for (const a of approved) if (!ACTION_RE.test(a)) errors.push(`accion aprobada mal formada: ${a}`);
  const set = new Set(approved);
  const denied: string[] = [];
  for (const r of requested) {
    if (!ACTION_RE.test(r)) errors.push(`nombre de accion mal formado: ${JSON.stringify(r)}`);
    else if (!set.has(r)) denied.push(r);
  }
  if (denied.length > 0) errors.push(...denied.map((d) => `accion no aprobada: ${d}`));
  if (errors.length > 0) return { ok: false, denied, errors };
  return { ok: true, actions: [...requested] };
}
