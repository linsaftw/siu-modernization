// D05 SBOM y licencias: lee SBOM CycloneDX (docs/release/sbom-*.json) y LICENCIAS.md.
// Falla con licencias copyleft fuertes (GPL, AGPL, SSPL) y con componentes sin licencia declarada.
// Cada licencia presente en un SBOM debe aparecer en LICENCIAS.md.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const FORBIDDEN_RE = /^(A?GPL|SSPL)-/i;
export const FORBIDDEN_NAME_RE = /\b(GNU (Affero )?General Public|Server Side Public)\b/i;

export interface SbomComponent {
  name?: string;
  version?: string;
  licenses?: Array<{ license?: { id?: string; name?: string }; expression?: string }>;
}
export interface SbomDoc { project: string; components: SbomComponent[] }

// Devuelve los ids/expresiones de licencia de un componente, o [] si no declara ninguna.
export function componentLicenses(c: SbomComponent): string[] {
  const out: string[] = [];
  for (const l of c.licenses ?? []) {
    if (typeof l.expression === 'string' && l.expression.trim() !== '') out.push(l.expression.trim());
    else if (l.license?.id) out.push(l.license.id.trim());
    else if (l.license?.name) out.push(l.license.name.trim());
  }
  return out;
}

// Una expresion AND exige todas sus licencias; una OR basta con una permitida.
export function isForbidden(expr: string): boolean {
  if (FORBIDDEN_NAME_RE.test(expr)) return true;
  const alts = expr.split(/\s+OR\s+/i).map((a) => a.replace(/[()]/g, '').trim());
  if (alts.length > 1) return alts.every((a) => isForbidden(a));
  return expr.split(/\s+AND\s+/i).some((p) => FORBIDDEN_RE.test(p.replace(/[()]/g, '').trim()));
}

export function licenseIds(expr: string): string[] {
  return expr.split(/\s+(?:AND|OR)\s+/i).map((p) => p.replace(/[()]/g, '').trim()).filter(Boolean);
}

export function checkLicenses(sboms: readonly SbomDoc[], licenciasMd: string): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const doc of sboms) {
    if (doc.components.length === 0) errors.push(`${doc.project}: SBOM sin componentes`);
    for (const c of doc.components) {
      const label = `${doc.project}:${c.name ?? '?'}@${c.version ?? '?'}`;
      const lics = componentLicenses(c);
      if (lics.length === 0) { errors.push(`${label}: sin licencia declarada`); continue; }
      for (const e of lics) {
        if (isForbidden(e)) errors.push(`${label}: licencia no permitida ${e}`);
        for (const id of licenseIds(e)) seen.add(id);
      }
    }
  }
  for (const id of seen) {
    if (!licenciasMd.includes(id)) errors.push(`licencia ${id} ausente en LICENCIAS.md`);
  }
  return errors;
}

// Lee docs/release/sbom-<proyecto>.json (CycloneDX). El nombre del proyecto sale del archivo.
export function loadSboms(dir: string): SbomDoc[] {
  return readdirSync(dir)
    .filter((f) => /^sbom-.+\.json$/.test(f))
    .sort()
    .map((f) => {
      const j = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { bomFormat?: unknown; components?: unknown };
      if (j.bomFormat !== 'CycloneDX' || !Array.isArray(j.components)) throw new Error(`${f}: no es CycloneDX valido`);
      return { project: f.replace(/^sbom-/, '').replace(/\.json$/, ''), components: j.components as SbomComponent[] };
    });
}

export const MPL_NOTE = 'MPL-2.0 es copyleft debil y por archivo: obliga a publicar el codigo fuente de los archivos cubiertos por la licencia que se modifiquen, no al resto del proyecto. Este proyecto usa los paquetes MPL-2.0 (lightningcss, axe-core, playwright y similares) sin modificarlos; las dependencias de build y test no entran en el bundle de produccion. Ver docs/qa/AUDITORIA-SEGURIDAD-PARIDAD.md (B4). No constituye dictamen legal.';

export function classOf(lic: string): string {
  if (lic === 'DESCONOCIDA') return 'desconocida; revisar antes de distribuir';
  if (/GPL|MPL|EPL|CDDL/i.test(lic)) return 'copyleft; revisar condiciones';
  return 'declarada; validar obligaciones';
}

// Inventario de docs/release/LICENCIAS.md generado solo desde los SBOM. Orden determinista (proyecto, licencia).
export function renderLicencias(sboms: readonly SbomDoc[]): string {
  const rows: string[] = [];
  const byProject = [...sboms].sort((a, b) => (a.project < b.project ? -1 : a.project > b.project ? 1 : 0));
  for (const doc of byProject) {
    const counts = new Map<string, number>();
    for (const c of doc.components) {
      const lic = componentLicenses(c)[0] ?? 'DESCONOCIDA';
      counts.set(lic, (counts.get(lic) ?? 0) + 1);
    }
    for (const lic of [...counts.keys()].sort()) {
      rows.push(`| ${doc.project} | ${lic} | ${counts.get(lic)} | ${classOf(lic)} |`);
    }
  }
  return [
    '# Inventario de licencias',
    '',
    'Generado desde los SBOM CycloneDX en `docs/release/`; incluye dependencias declaradas en los lockfiles, incluidas las de desarrollo. No constituye dictamen legal.',
    '',
    '| Proyecto | Licencia | Componentes | Clasificacion |',
    '|---|---|---:|---|',
    ...rows,
    '',
    '## Nota MPL-2.0',
    '',
    MPL_NOTE,
    '',
  ].join('\n');
}

// Falla si el LICENCIAS.md versionado no es byte a byte lo que sale de los SBOM.
export function checkLicenciasSync(sboms: readonly SbomDoc[], licenciasMd: string): string[] {
  return licenciasMd === renderLicencias(sboms)
    ? []
    : ['docs/release/LICENCIAS.md no coincide con lo generado desde los SBOM (regenerar: node scripts/release/licencias.mts)'];
}
