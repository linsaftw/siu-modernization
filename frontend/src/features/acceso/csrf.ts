// Token CSRF de la API demo. El backend usa CSRF basado en sesión: el token llega en
// GET /api/demo/v1/acceso/csrf (cabecera nombreCabecera) y no en una cookie XSRF-TOKEN.

const BASE_ACCESO = '/api/demo/v1/acceso'

interface TokenCsrf {
  nombreCabecera: string
  token: string
}

let cacheado: Promise<TokenCsrf> | null = null

export function obtenerCsrf(): Promise<TokenCsrf> {
  if (!cacheado) {
    cacheado = fetch(`${BASE_ACCESO}/csrf`, { credentials: 'same-origin' })
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error(`csrf HTTP ${respuesta.status}`)
        return (await respuesta.json()) as TokenCsrf
      })
      .catch((error: unknown) => {
        cacheado = null
        throw error
      })
  }
  return cacheado
}

// Tras cerrar o iniciar sesión la sesión cambia; el token se vuelve a pedir.
export function olvidarCsrf(): void {
  cacheado = null
}

export async function cabeceraCsrf(): Promise<Record<string, string>> {
  try {
    const { nombreCabecera, token } = await obtenerCsrf()
    return { [nombreCabecera]: token }
  } catch {
    return {}
  }
}
