import { createContext, useContext, type ReactNode } from 'react'
import { Button } from './Button'

export interface Cuenta {
  nombre: string
  rol: string
  onSalir?: () => void
}

const AccountContext = createContext<Cuenta | null>(null)

export function AccountProvider({ cuenta, children }: { cuenta: Cuenta | null; children: ReactNode }) {
  return <AccountContext.Provider value={cuenta}>{children}</AccountContext.Provider>
}

export function useCuenta(): Cuenta | null {
  return useContext(AccountContext)
}

// Muestra la cuenta activa en la cabecera. Sin cuenta no renderiza nada.
export function AccountSummary() {
  const cuenta = useCuenta()
  if (!cuenta) return null
  return (
    <div className="ui-row" data-testid="cuenta">
      <span>
        <span className="ui-visually-hidden">Sesion iniciada como </span>
        <strong>{cuenta.nombre}</strong> <span>({cuenta.rol})</span>
      </span>
      {cuenta.onSalir ? (
        <Button variante="secundario" onClick={cuenta.onSalir}>
          Salir
        </Button>
      ) : null}
    </div>
  )
}
