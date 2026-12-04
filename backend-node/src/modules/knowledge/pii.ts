/**
 * Deteccion de PII en aportes (bloqueo antes de persistir). Heuristica conservadora: prefiere bloquear de mas.
 * Patrones: correo, CUIL/CUIT, DNI (7-8 digitos sueltos) y telefono. Solo datos sinteticos en el repo.
 */
const PATRONES: readonly { readonly nombre: string; readonly re: RegExp }[] = [
  { nombre: 'correo', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ },
  { nombre: 'cuil', re: /\b\d{2}-?\d{8}-?\d\b/ },
  { nombre: 'telefono-largo', re: /(\+?\d[\d\s-]{7,}\d)/ },
  { nombre: 'dni', re: /\b\d{7,8}\b/ },
  { nombre: 'telefono', re: /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)\d{3,4}[\s-]?\d{4}\b/ },
];

/** Devuelve el nombre del tipo de PII hallado o null si el texto parece limpio. */
export function detectarPii(texto: string): string | null {
  for (const p of PATRONES) {
    if (p.re.test(texto)) return p.nombre;
  }
  return null;
}

export type CategoriaPii = 'EMAIL' | 'TELEFONO' | 'DOCUMENTO';

const CATEGORIAS: readonly { readonly categoria: CategoriaPii; readonly nombres: readonly string[] }[] = [
  { categoria: 'EMAIL', nombres: ['correo'] },
  { categoria: 'TELEFONO', nombres: ['telefono', 'telefono-largo'] },
  { categoria: 'DOCUMENTO', nombres: ['cuil', 'dni'] },
];

/** Fuente unica de verdad (STRIDE H-5): las categorias de aportes salen de los mismos patrones que detectarPii. */
export function categoriasPii(texto: string): readonly CategoriaPii[] {
  return CATEGORIAS.filter(({ nombres }) => PATRONES.some((p) => nombres.includes(p.nombre) && p.re.test(texto))).map(
    (c) => c.categoria,
  );
}

/** Reemplaza PII por marcadores usando los mismos patrones (con bandera g). */
export function redactarTextoPii(texto: string): string {
  let salida = texto;
  for (const { categoria, nombres } of CATEGORIAS) {
    for (const p of PATRONES) {
      if (nombres.includes(p.nombre)) salida = salida.replace(new RegExp(p.re.source, 'g'), `[${categoria}]`);
    }
  }
  return salida;
}
