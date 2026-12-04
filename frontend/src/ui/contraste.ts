// Contraste WCAG 2.2 y lectura de tokens --ui-* desde los CSS (fuente unica de valores).

export function luminanciaRelativa(hex: string): number {
  const limpio = hex.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(limpio)) {
    throw new Error(`Color no valido: ${hex}`)
  }
  const canales = [0, 2, 4].map((i) => parseInt(limpio.slice(i, i + 2), 16) / 255)
  const [r, g, b] = canales.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function razonContraste(a: string, b: string): number {
  const la = luminanciaRelativa(a)
  const lb = luminanciaRelativa(b)
  const claro = Math.max(la, lb)
  const oscuro = Math.min(la, lb)
  return (claro + 0.05) / (oscuro + 0.05)
}

// Lee declaraciones `--ui-nombre: #hex;` de un bloque CSS. Ignora comentarios y valores no hex.
export function leerTokensColor(css: string): Record<string, string> {
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const tokens: Record<string, string> = {}
  const re = /(--ui-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g
  let m: RegExpExecArray | null
  while ((m = re.exec(sinComentarios)) !== null) {
    tokens[m[1]] = m[2].toLowerCase()
  }
  return tokens
}
