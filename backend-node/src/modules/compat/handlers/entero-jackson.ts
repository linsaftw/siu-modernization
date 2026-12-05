/**
 * Coercion de un escalar JSON a Integer como Jackson 3 (Spring Boot 4, campo Integer de la
 * record de la peticion): numero entero o decimal (5.0 y 5.7 se truncan, ACCEPT_FLOAT_AS_INT),
 * string numerico entero ("5" se coerce), fuera de int32 -> no mapeable. Booleano, objeto,
 * arreglo, string no numerico y decimal en string -> no mapeable (Spring default 400).
 * Devuelve undefined si Java responde Spring default; null/undefined se resuelven antes (campo faltante).
 */
const INT_MIN = -2147483648;
const INT_MAX = 2147483647;

export function enteroComoJackson(valor: unknown): number | undefined {
  let n: number;
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) return undefined;
    n = Math.trunc(valor);
  } else if (typeof valor === 'string' && /^\s*-?\d+\s*$/.test(valor)) {
    n = Number(valor.trim());
  } else {
    return undefined;
  }
  return n >= INT_MIN && n <= INT_MAX ? n : undefined;
}
