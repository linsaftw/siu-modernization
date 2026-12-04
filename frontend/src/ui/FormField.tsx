import { useId, type ReactNode } from 'react'

export interface CampoControl {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

export interface FormFieldProps {
  etiqueta: string
  ayuda?: string
  error?: string | null
  // Funcion que recibe las props del control (id, aria-describedby, aria-invalid) y devuelve el input.
  children: (control: CampoControl) => ReactNode
}

// Campo con etiqueta siempre visible. Ayuda y error se ligan al control con aria-describedby.
export function FormField({ etiqueta, ayuda, error, children }: FormFieldProps) {
  const id = useId()
  const idAyuda = `${id}-ayuda`
  const idError = `${id}-error`
  const describedBy = [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ') || undefined
  return (
    <div className="ui-field">
      <label className="ui-field__label" htmlFor={id}>
        {etiqueta}
      </label>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {ayuda ? (
        <p id={idAyuda} className="ui-field__ayuda">
          {ayuda}
        </p>
      ) : null}
      {error ? (
        <p id={idError} className="ui-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
