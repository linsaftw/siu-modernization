import type { ReactNode } from 'react'

export interface ColumnaTabla<T> {
  clave: string
  etiqueta: string
  // Si no se pasa, se muestra fila[clave] como texto.
  render?: (fila: T) => ReactNode
}

export interface DataTableProps<T> {
  caption: string
  columnas: ColumnaTabla<T>[]
  filas: T[]
  claveFila: (fila: T) => string
  // Mensaje cuando no hay filas. Siempre con accion siguiente cuando aplique.
  vacio: ReactNode
}

// Tabla de datos. En pantallas de 640 px o menos cada celda muestra su etiqueta via data-label.
export function DataTable<T>({ caption, columnas, filas, claveFila, vacio }: DataTableProps<T>) {
  if (filas.length === 0) {
    return <div className="ui-empty">{vacio}</div>
  }
  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columnas.map((col) => (
              <th key={col.clave} scope="col">
                {col.etiqueta}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={claveFila(fila)}>
              {columnas.map((col) => (
                <td key={col.clave} data-label={col.etiqueta}>
                  {col.render ? col.render(fila) : String((fila as Record<string, unknown>)[col.clave] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
