// Generador de casos del diferencial: rutas concretas del inventario x variantes de cuerpo invalido.
// Sin red ni E/S: funcion pura, probada en casos.test.ts.

import { rutasConcretas, type RutaInventario } from './routes.ts';

export interface Caso {
  id: string;
  verbo: string;
  plantilla: string;
  perfil: string; // 'anonimo' o perfil de SIU_QA_CREDENCIALES
  variante?: string; // nombre de la variante de cuerpo invalido (clave "VERBO plantilla#nombre")
}

/** Perfil de prueba segun el rol y la autenticacion declarados en docs/node/routes.tsv. */
export function perfilPara(f: RutaInventario): string {
  if (f.auth.includes('Basic')) return 'compat';
  if (f.auth.includes('publica') || /\/(status|info)$/.test(f.ruta)) return 'anonimo';
  if (f.rol.includes('ADMIN') || f.rol.includes('MAINTAINER')) return 'admin';
  if (f.rol.includes('ANALISTA')) return 'analista';
  if (f.rol.includes('DOCENTE')) return 'docente';
  return 'alumno';
}

/**
 * Un caso base por ruta concreta (filtrada) y, por cada clave "VERBO plantilla#nombre" de bodies,
 * exactamente un caso extra para cada ruta base con ese "VERBO plantilla". Las variantes se expanden
 * solo desde los casos base: expandir sobre la lista ya ampliada multiplicaria cada variante.
 */
export function generarCasos(
  filas: readonly RutaInventario[],
  bodies: Readonly<Record<string, unknown>>,
  reFiltro?: RegExp,
): Caso[] {
  const base: Caso[] = rutasConcretas(filas)
    .filter((f) => reFiltro === undefined || reFiltro.test(`${f.verbo} ${f.ruta}`))
    .map((f) => ({ id: f.id, verbo: f.verbo, plantilla: f.ruta, perfil: perfilPara(f) }));
  const casos: Caso[] = [...base];
  for (const clave of Object.keys(bodies)) {
    const i = clave.indexOf('#');
    if (i < 0) continue;
    const ruta = clave.slice(0, i);
    const variante = clave.slice(i + 1);
    for (const caso of base) {
      if (`${caso.verbo} ${caso.plantilla}` === ruta) casos.push({ ...caso, variante });
    }
  }
  return casos;
}
