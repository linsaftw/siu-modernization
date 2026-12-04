// Reglas de clave para la recuperación de acceso (G04). Sin dependencias de DOM.

export const LONGITUD_MINIMA_CLAVE = 12
export const LONGITUD_MAXIMA_CLAVE = 128

export interface RequisitoClave {
  id: 'longitud' | 'mayuscula' | 'minuscula' | 'numero' | 'distinta-documento'
  texto: string
  cumple: boolean
}

export function evaluarClave(clave: string, identificador = ''): RequisitoClave[] {
  const sinEspacios = clave.trim()
  const ident = identificador.trim().toLowerCase()
  return [
    {
      id: 'longitud',
      texto: `Tiene al menos ${LONGITUD_MINIMA_CLAVE} caracteres`,
      cumple: clave.length >= LONGITUD_MINIMA_CLAVE && clave.length <= LONGITUD_MAXIMA_CLAVE,
    },
    { id: 'mayuscula', texto: 'Tiene una letra mayúscula', cumple: /\p{Lu}/u.test(clave) },
    { id: 'minuscula', texto: 'Tiene una letra minúscula', cumple: /\p{Ll}/u.test(clave) },
    { id: 'numero', texto: 'Tiene un número', cumple: /\d/.test(clave) },
    {
      id: 'distinta-documento',
      texto: 'No es igual a tu documento o correo',
      cumple: sinEspacios.length > 0 && (ident === '' || sinEspacios.toLowerCase() !== ident),
    },
  ]
}

export function claveValida(clave: string, identificador = ''): boolean {
  return evaluarClave(clave, identificador).every((r) => r.cumple)
}
