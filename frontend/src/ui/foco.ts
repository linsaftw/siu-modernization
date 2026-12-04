// Orden de foco y atrapado de Tab para dialogos y menus. Funciones puras: el componente las llama.

export const SELECTOR_FOCUSABLE = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(',')

// Indice del siguiente elemento al pulsar Tab (shift invierte). Da la vuelta al llegar a un extremo.
// Si el foco esta fuera de la lista (actual = -1) entra por el primero o el ultimo.
export function siguienteIndiceFoco(actual: number, total: number, atras: boolean): number {
  if (total <= 0) return -1
  if (actual < 0 || actual >= total) return atras ? total - 1 : 0
  if (atras) return actual === 0 ? total - 1 : actual - 1
  return actual === total - 1 ? 0 : actual + 1
}
