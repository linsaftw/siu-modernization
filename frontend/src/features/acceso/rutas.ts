// Rutas con base path variable (despliegue en subruta). La base sale de Vite (BASE_URL), nunca se escribe a mano.

export function normalizarBase(base: string): string {
  return base.replace(/\/+$/, '')
}

// Ruta lógica ("/notas") a partir del pathname real, quitando la base si la hay.
export function rutaDesdePathname(pathname: string, base: string): string {
  const b = normalizarBase(base)
  let ruta = pathname
  if (b && (ruta === b || ruta.startsWith(`${b}/`))) ruta = ruta.slice(b.length)
  ruta = ruta.replace(/\/+$/, '')
  return ruta || '/'
}

// href absoluto de una ruta lógica, con la base aplicada.
export function hrefRuta(ruta: string, base: string): string {
  const b = normalizarBase(base)
  if (ruta === '/' || ruta === '') return `${b}/`
  return `${b}${ruta}`
}

export const BASE_APP: string = import.meta.env.BASE_URL ?? '/'
