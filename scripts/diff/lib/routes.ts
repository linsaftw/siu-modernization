// Parser de docs/node/routes.tsv (inventario ruta+verbo del oraculo Java).
// Sin dependencias: Node >= 26 ejecuta TypeScript con type stripping.
// Solo tipos sin enums ni namespaces (sintaxis erasable).

export interface RutaInventario {
  readonly id: string;
  readonly verbo: string;
  readonly ruta: string;
  readonly controlador: string;
  readonly metodoJava: string;
  readonly dtoEntrada: string;
  readonly dtoSalida: string;
  readonly auth: string;
  readonly rol: string;
  readonly erroresConocidos: string;
  readonly idempotencia: string;
  readonly fuente: string;
}

const COLUMNAS = [
  'id', 'verbo', 'ruta', 'controlador', 'metodo_java', 'dto_entrada', 'dto_salida',
  'auth', 'rol', 'errores_conocidos', 'idempotencia', 'fuente',
] as const;

/** Parsea el TSV. Falla si el encabezado no coincide: no se interpreta un inventario desalineado. */
export function parsearRoutesTsv(contenido: string): RutaInventario[] {
  const lineas = contenido.split(/\r?\n/).filter((l) => l.length > 0);
  if (lineas.length < 2) {
    throw new Error('routes.tsv sin filas');
  }
  const encabezado = lineas[0]!.split('\t');
  if (encabezado.length !== COLUMNAS.length || COLUMNAS.some((c, i) => encabezado[i] !== c)) {
    throw new Error(`encabezado inesperado en routes.tsv: ${encabezado.join('|')}`);
  }
  const filas: RutaInventario[] = [];
  for (const [n, linea] of lineas.slice(1).entries()) {
    const c = linea.split('\t');
    if (c.length !== COLUMNAS.length) {
      throw new Error(`fila ${n + 2} con ${c.length} columnas, se esperaban ${COLUMNAS.length}`);
    }
    filas.push({
      id: c[0]!,
      verbo: c[1]!,
      ruta: c[2]!,
      controlador: c[3]!,
      metodoJava: c[4]!,
      dtoEntrada: c[5]!,
      dtoSalida: c[6]!,
      auth: c[7]!,
      rol: c[8]!,
      erroresConocidos: c[9]!,
      idempotencia: c[10]!,
      fuente: c[11]!,
    });
  }
  return filas;
}

/** Filas con verbo HTTP concreto (excluye ANY/comodines, que se prueban aparte). */
export function rutasConcretas(filas: readonly RutaInventario[]): RutaInventario[] {
  return filas.filter((f) => /^(GET|POST|PUT|PATCH|DELETE)$/.test(f.verbo));
}

/**
 * Sustituye {param} por valores sinteticos. Busca primero la clave calificada por el segmento
 * anterior (`ordenes.id`, `comisiones.id`) y despues la generica (`id`): un mismo nombre de
 * placeholder puede referirse a entidades distintas. Lanza si falta un parametro: no se inventa un id.
 */
export function instanciarRuta(plantilla: string, valores: Readonly<Record<string, string>>): string {
  return plantilla.replace(/\{([^}]+)\}/g, (_, nombre: string, desplazamiento: number) => {
    const previo = plantilla.slice(0, desplazamiento).replace(/\/$/, '');
    const segmento = previo.slice(previo.lastIndexOf('/') + 1);
    const v = valores[`${segmento}.${nombre}`] ?? valores[nombre];
    if (v === undefined) {
      throw new Error(`parametro sin valor sintetico: {${nombre}} en ${plantilla}`);
    }
    return encodeURIComponent(v);
  });
}
