import type { ButtonHTMLAttributes } from 'react'

export type VarianteBoton = 'primario' | 'secundario' | 'peligro'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBoton
}

// Boton con altura minima de 44 px (objetivo tactil). type="button" por defecto para no enviar formularios por accidente.
export function Button({ variante = 'primario', className, type = 'button', ...resto }: ButtonProps) {
  const clases = ['ui-button', `ui-button--${variante}`, className].filter(Boolean).join(' ')
  return <button type={type} className={clases} {...resto} />
}
