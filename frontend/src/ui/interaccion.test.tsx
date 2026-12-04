// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AsyncState } from './AsyncState'
import { Button } from './Button'
import { DataTable } from './DataTable'
import { FormField } from './FormField'
import { PublicNav } from './PublicNav'
import { WorkspaceNav } from './WorkspaceNav'

// Interaccion y ARIA en DOM real (jsdom + user-event). El marcado estatico va en componentes.test.tsx.
afterEach(() => {
  cleanup()
})

// Texto de los elementos a los que aria-describedby apunta, en orden.
function descripcionDe(control: HTMLElement): string {
  const ids = (control.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
  return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
}

const itemsWorkspace = [
  { id: 'notas', etiqueta: 'Notas', href: '/notas' },
  { id: 'pagos', etiqueta: 'Pagos', href: '/pagos' },
]

describe('WorkspaceNav en DOM', () => {
  it('el boton de menu abre y pliega la lista, y aria-expanded sigue al estado', async () => {
    const user = userEvent.setup()
    render(<WorkspaceNav etiqueta="Espacio" actualId="notas" items={itemsWorkspace} />)
    const boton = screen.getByRole('button', { name: 'Menu' })
    const lista = screen.getByRole('list')
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(lista.getAttribute('data-abierto')).toBe('false')
    expect(boton.getAttribute('aria-controls')).toBe(lista.id)

    await user.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    expect(lista.getAttribute('data-abierto')).toBe('true')

    await user.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(lista.getAttribute('data-abierto')).toBe('false')
  })

  it('el enlace activo lleva aria-current="page" y los demas no', () => {
    render(<WorkspaceNav etiqueta="Espacio" actualId="pagos" items={itemsWorkspace} />)
    const nav = screen.getByRole('navigation', { name: 'Espacio' })
    expect(within(nav).getByRole('link', { name: 'Pagos' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link', { name: 'Notas' }).hasAttribute('aria-current')).toBe(false)
  })

  it('el boton de menu es alcanzable con teclado (Tab) y se activa con Enter', async () => {
    const user = userEvent.setup()
    render(<WorkspaceNav etiqueta="Espacio" actualId="notas" items={itemsWorkspace} />)
    await user.tab()
    const boton = screen.getByRole('button', { name: 'Menu' })
    expect(document.activeElement).toBe(boton)
    await user.keyboard('{Enter}')
    expect(boton.getAttribute('aria-expanded')).toBe('true')
  })
})

describe('PublicNav en DOM', () => {
  const enlaces = [
    { etiqueta: 'Inicio', href: '/' },
    { etiqueta: 'Ingresar', href: '/ingresar' },
  ]

  it('aria-current="page" solo en el enlace de la ruta actual', () => {
    render(<PublicNav enlaces={enlaces} rutaActual="/" />)
    expect(screen.getByRole('link', { name: 'Inicio' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Ingresar' }).hasAttribute('aria-current')).toBe(false)
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeTruthy()
  })

  it('una ruta que no coincide con ninguna no marca nada', () => {
    render(<PublicNav enlaces={enlaces} rutaActual="/otra" />)
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(0)
  })
})

describe('FormField en DOM', () => {
  it('la etiqueta da el nombre accesible y ayuda + error forman la descripcion', () => {
    render(
      <FormField etiqueta="Correo" ayuda="Usa tu correo sintetico" error="Falta el correo">
        {(control) => <input className="ui-field__input" type="email" {...control} />}
      </FormField>,
    )
    const input = screen.getByLabelText('Correo')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(descripcionDe(input)).toBe('Usa tu correo sintetico Falta el correo')
  })

  it('sin error no marca aria-invalid y la descripcion es solo la ayuda', () => {
    render(
      <FormField etiqueta="Nombre" ayuda="Como figura en el DNI">
        {(control) => <input type="text" {...control} />}
      </FormField>,
    )
    const input = screen.getByLabelText('Nombre')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
    expect(descripcionDe(input)).toBe('Como figura en el DNI')
  })

  it('el id de cada campo es unico aunque haya dos instancias', () => {
    render(
      <>
        <FormField etiqueta="A" error="e">
          {(control) => <input type="text" {...control} />}
        </FormField>
        <FormField etiqueta="B" error="e">
          {(control) => <input type="text" {...control} />}
        </FormField>
      </>,
    )
    const a = screen.getByLabelText('A').id
    const b = screen.getByLabelText('B').id
    expect(a).not.toBe(b)
  })
})

describe('DataTable en DOM', () => {
  const columnas = [
    { clave: 'materia', etiqueta: 'Materia' },
    { clave: 'nota', etiqueta: 'Nota' },
    { clave: 'accion', etiqueta: 'Accion', render: () => <Button>Ver</Button> },
  ]
  const filas = [
    { id: '1', materia: 'Algebra', nota: '8,00' },
    { id: '2', materia: 'Fisica', nota: '6,50' },
  ]

  it('cada encabezado es columnheader con scope=col, en el orden de columnas', () => {
    render(<DataTable caption="Notas" columnas={columnas} filas={filas} claveFila={(f) => f.id} vacio="Sin notas" />)
    const encabezados = screen.getAllByRole('columnheader')
    expect(encabezados.map((th) => th.textContent)).toEqual(['Materia', 'Nota', 'Accion'])
    for (const th of encabezados) {
      expect(th.getAttribute('scope')).toBe('col')
    }
  })

  it('la tabla tiene nombre accesible por caption y cada celda lleva data-label', () => {
    render(<DataTable caption="Notas" columnas={columnas} filas={filas} claveFila={(f) => f.id} vacio="Sin notas" />)
    expect(screen.getByRole('table', { name: 'Notas' })).toBeTruthy()
    const celdas = screen.getAllByRole('cell')
    expect(celdas).toHaveLength(6)
    expect(celdas[0].getAttribute('data-label')).toBe('Materia')
    expect(celdas[1].getAttribute('data-label')).toBe('Nota')
    expect(celdas[2].getAttribute('data-label')).toBe('Accion')
    expect(celdas[1].textContent).toBe('8,00')
  })

  it('sin filas muestra el mensaje vacio y ninguna tabla', () => {
    render(<DataTable caption="Notas" columnas={columnas} filas={filas.slice(0, 0)} claveFila={(f) => f.id} vacio="Sin notas todavia" />)
    expect(screen.getByText('Sin notas todavia')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('AsyncState en DOM', () => {
  it('estado error ofrece el reintento y lo ejecuta al pulsarlo', async () => {
    const user = userEvent.setup()
    const reintentar = vi.fn()
    render(
      <AsyncState
        estado="error"
        textoVacio="Sin datos"
        accionError={<Button onClick={reintentar}>Reintentar</Button>}
      />,
    )
    expect(screen.getByRole('alert').textContent).toContain('No se pudo completar la operacion')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(reintentar).toHaveBeenCalledTimes(1)
  })

  it('el reintento es alcanzable con teclado', async () => {
    const user = userEvent.setup()
    const reintentar = vi.fn()
    render(
      <AsyncState
        estado="error"
        textoVacio="Sin datos"
        accionError={<Button onClick={reintentar}>Reintentar</Button>}
      />,
    )
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reintentar' }))
    await user.keyboard('{Enter}')
    expect(reintentar).toHaveBeenCalledTimes(1)
  })

  it('cargando anuncia el estado con role=status', () => {
    render(<AsyncState estado="cargando" textoVacio="x" />)
    expect(screen.getByRole('status').textContent).toBe('Cargando...')
  })
})
