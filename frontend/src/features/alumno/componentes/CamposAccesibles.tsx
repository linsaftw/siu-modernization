import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'

interface BaseCampo {
  etiqueta: string
  ayuda?: string
  error?: string
  obligatorio?: boolean
}

type CampoTextoProps = BaseCampo & InputHTMLAttributes<HTMLInputElement>

/** Campo de texto con etiqueta visible, ayuda y error asociados por aria-describedby. */
export const CampoTexto = forwardRef<HTMLInputElement, CampoTextoProps>(function CampoTexto(
  { etiqueta, ayuda, error, obligatorio, id, className, ...resto },
  ref,
) {
  const generado = useId()
  const idCampo = id ?? generado
  const idAyuda = `${idCampo}-ayuda`
  const idError = `${idCampo}-error`
  const describedby = [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ') || undefined
  return (
    <div className={`campo ${error ? 'campo--error' : ''} ${className ?? ''}`.trim()}>
      <label htmlFor={idCampo} className="campo__etiqueta">
        {etiqueta}
        {obligatorio ? <span className="campo__oblig"> (obligatorio)</span> : null}
      </label>
      {ayuda ? (
        <p id={idAyuda} className="campo__ayuda">
          {ayuda}
        </p>
      ) : null}
      <input
        ref={ref}
        id={idCampo}
        className="campo__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedby}
        required={obligatorio}
        {...resto}
      />
      {error ? (
        <p id={idError} className="campo__error">
          {error}
        </p>
      ) : null}
    </div>
  )
})

type CampoSelectProps = BaseCampo &
  SelectHTMLAttributes<HTMLSelectElement> & {
    children: ReactNode
  }

export const CampoSelect = forwardRef<HTMLSelectElement, CampoSelectProps>(function CampoSelect(
  { etiqueta, ayuda, error, obligatorio, id, className, children, ...resto },
  ref,
) {
  const generado = useId()
  const idCampo = id ?? generado
  const idAyuda = `${idCampo}-ayuda`
  const idError = `${idCampo}-error`
  const describedby = [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ') || undefined
  return (
    <div className={`campo ${error ? 'campo--error' : ''} ${className ?? ''}`.trim()}>
      <label htmlFor={idCampo} className="campo__etiqueta">
        {etiqueta}
        {obligatorio ? <span className="campo__oblig"> (obligatorio)</span> : null}
      </label>
      {ayuda ? (
        <p id={idAyuda} className="campo__ayuda">
          {ayuda}
        </p>
      ) : null}
      <select
        ref={ref}
        id={idCampo}
        className="campo__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedby}
        required={obligatorio}
        {...resto}
      >
        {children}
      </select>
      {error ? (
        <p id={idError} className="campo__error">
          {error}
        </p>
      ) : null}
    </div>
  )
})

export interface ErroresResumen {
  titulo: string
  items: { id: string; texto: string }[]
}

/** Resumen de errores al enviar. Se enfoca al aparecer y cada ítem enlaza al campo. */
export function ResumenErrores({ resumen }: { resumen: ErroresResumen | null }) {
  if (!resumen || resumen.items.length === 0) return null
  return (
    <div className="resumen-errores" role="alert" tabIndex={-1} id="resumen-errores" data-testid="resumen-errores">
      <h2 className="resumen-errores__titulo">{resumen.titulo}</h2>
      <ul>
        {resumen.items.map((item) => (
          <li key={item.id}>
            <a href={`#${item.id}`}>{item.texto}</a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Región de anuncio para lectores de pantalla (guardado, cargas, resultados). */
export function AvisoEstado({ tipo = 'info', children }: { tipo?: 'info' | 'exito' | 'alerta'; children: ReactNode }) {
  if (!children) return null
  return (
    <div className={`aviso aviso--${tipo}`} role={tipo === 'alerta' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}
