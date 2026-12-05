/**
 * C06 costo de operaciones de conocimiento. El proveedor offline no reporta tarifa, por eso el costo se
 * deriva de los tokens estimados (ceil(caracteres / 4), la misma estimacion que usa cuota y auditoria)
 * multiplicados por una tarifa documentada en micro-unidades por token.
 * Tarifa: 2 micro-unidades por token (estimacion conservadora de referencia; no es un precio contratado).
 */
export const TARIFA_MICROS_POR_TOKEN = 2;

/** Costo estimado en micro-unidades para `tokens` (entero >= 0). Determinista, sin red. */
export function estimarCostoMicros(tokens: number): number {
  if (!Number.isSafeInteger(tokens) || tokens < 0) throw new RangeError('tokens debe ser entero >= 0');
  return tokens * TARIFA_MICROS_POR_TOKEN;
}

/** Tokens estimados de un texto (ceil(caracteres / 4)). */
export function estimarTokens(texto: string): number {
  return Math.ceil(texto.length / 4);
}
