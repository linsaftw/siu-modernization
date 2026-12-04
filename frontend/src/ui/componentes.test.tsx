import { describe, expect, it } from 'vitest'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AsyncState } from './AsyncState'
import { Dialog } from './Dialog'
import { AuthPanel } from './AuthPanel'
import { Button } from './Button'
import { DataTable } from './DataTable'
import { FormField } from './FormField'
import { PageHeader } from './PageHeader'
import { Panel } from './Panel'
import { PortalShell } from './PortalShell'
import { PublicNav } from './PublicNav'
import { Receipt } from './Receipt'
import { Status } from './Status'
import { WorkspaceNav } from './WorkspaceNav'
import { MARCA_DEMO } from './marca'

// Pruebas de marcado y ARIA en servidor (sin DOM). El teclado del Dialog va en dialog.test.tsx.
function html(el: ReactElement): string {
  return renderToStaticMarkup(el)
}

describe('Dialog (marcado en reposo)', () => {
  it('cerrado no renderiza nada', () => {
    expect(html(<Dialog abierto={false} onCerrar={() => {}} titulo="Confirmar">x</Dialog>)).toBe('')
  })

  it('abierto marca role=dialog, aria-modal y titulo ligado', () => {
    const salida = html(<Dialog abierto onCerrar={() => {}} titulo="Confirmar">x</Dialog>)
    expect(salida).toContain('role="dialog"')
    expect(salida).toContain('aria-modal="true"')
    const id = /aria-labelledby="([^"]+)"/.exec(salida)?.[1] ?? ''
    expect(salida).toContain(`<h2 id="${id}" class="ui-dialog__title">Confirmar</h2>`)
  })
})

describe('PortalShell', () => {
  it('tiene skip-link, landmarks y el nombre de la marca demo', () => {
    const salida = html(
      <PortalShell>
        <p>contenido</p>
      </PortalShell>,
    )
    expect(salida).toContain('class="ui-skip-link" href="#contenido"')
    expect(salida).toContain('<header')
    expect(salida).toContain('<main id="contenido" tabindex="-1"')
    expect(salida).toContain('<footer')
    expect(salida).toContain('Campus Abierto Demo')
    expect(salida).not.toMatch(/siu/i)
  })

  it('usa la marca que se le pasa', () => {
    const salida = html(
      <PortalShell marca={{ ...MARCA_DEMO, nombre: 'Instituto Ejemplo', pie: 'Pie de prueba' }}>x</PortalShell>,
    )
    expect(salida).toContain('Instituto Ejemplo')
    expect(salida).toContain('Pie de prueba')
    expect(salida).not.toContain('Campus Abierto Demo')
  })
})

describe('PublicNav y WorkspaceNav', () => {
  it('marca aria-current="page" solo en la ruta actual', () => {
    const salida = html(
      <PublicNav
        rutaActual="/ingresar"
        enlaces={[
          { etiqueta: 'Inicio', href: '/' },
          { etiqueta: 'Ingresar', href: '/ingresar' },
        ]}
      />,
    )
    expect(salida).toContain('aria-label="Principal"')
    expect(salida.match(/aria-current="page"/g)).toHaveLength(1)
    expect(salida).toMatch(/href="\/ingresar" aria-current="page"/)
  })

  it('WorkspaceNav tiene boton de menu con aria-expanded=false y controles', () => {
    const salida = html(
      <WorkspaceNav
        etiqueta="Espacio de trabajo"
        actualId="notas"
        items={[
          { id: 'notas', etiqueta: 'Notas', href: '/notas' },
          { id: 'pagos', etiqueta: 'Pagos', href: '/pagos' },
        ]}
      />,
    )
    expect(salida).toContain('aria-expanded="false"')
    expect(salida).toMatch(/aria-controls="[^"]+"/)
    expect(salida).toMatch(/href="\/notas" aria-current="page"/)
    expect(salida).toContain('data-abierto="false"')
  })
})

describe('Button', () => {
  it('usa type=button por defecto y la variante', () => {
    const salida = html(<Button variante="peligro">Borrar</Button>)
    expect(salida).toContain('type="button"')
    expect(salida).toContain('class="ui-button ui-button--peligro"')
  })
})

describe('FormField', () => {
  it('liga la ayuda y el error al control con aria-describedby y aria-invalid', () => {
    const salida = html(
      <FormField etiqueta="Correo" ayuda="Usa tu correo sintetico" error="Falta el correo">
        {(control) => <input className="ui-field__input" type="email" {...control} />}
      </FormField>,
    )
    expect(salida).toMatch(/<label class="ui-field__label" for="([^"]+)">Correo<\/label>/)
    const id = /for="([^"]+)"/.exec(salida)?.[1] ?? ''
    expect(id.length).toBeGreaterThan(0)
    expect(salida).toContain(`id="${id}"`)
    expect(salida).toContain('aria-invalid="true"')
    const describedby = /aria-describedby="([^"]+)"/.exec(salida)?.[1] ?? ''
    expect(describedby.split(' ')).toHaveLength(2)
    expect(salida).toContain('class="ui-field__error"')
    expect(salida).toContain('class="ui-field__ayuda"')
  })

  it('sin error ni ayuda no pone aria-describedby', () => {
    const salida = html(
      <FormField etiqueta="Nombre">{(control) => <input type="text" {...control} />}</FormField>,
    )
    expect(salida).not.toContain('aria-describedby')
    expect(salida).not.toContain('aria-invalid')
  })
})

describe('Status y AsyncState', () => {
  it('error usa role=alert; exito usa role=status y siempre lleva texto', () => {
    expect(html(<Status tipo="error">Fallo</Status>)).toContain('role="alert"')
    const exito = html(<Status tipo="exito">Listo</Status>)
    expect(exito).toContain('role="status"')
    expect(exito).toContain('Listo')
    expect(exito).toContain('ui-alert--exito')
  })

  it('badge conserva el texto y oculta el icono', () => {
    const salida = html(<Status tipo="alerta" forma="badge">Pendiente</Status>)
    expect(salida).toContain('class="ui-badge ui-badge--alerta"')
    expect(salida).toContain('aria-hidden="true"')
    expect(salida).toContain('Pendiente')
  })

  it('cargando es role=status, error es role=alert, vacio muestra accion', () => {
    expect(html(<AsyncState estado="cargando" textoVacio="x" />)).toContain('role="status"')
    expect(html(<AsyncState estado="error" textoVacio="x" />)).toContain('role="alert"')
    const vacio = html(
      <AsyncState estado="vacio" textoVacio="Sin inscripciones" accionVacio={<Button>Inscribirme</Button>} />,
    )
    expect(vacio).toContain('Sin inscripciones')
    expect(vacio).toContain('Inscribirme')
  })

  it('listo renderiza los hijos', () => {
    expect(html(<AsyncState estado="listo" textoVacio="x"><b>dato</b></AsyncState>)).toContain('<b>dato</b>')
  })
})

describe('DataTable', () => {
  const filas = [
    { id: '1', materia: 'Algebra', nota: '8,00' },
    { id: '2', materia: 'Fisica', nota: '6,50' },
  ]

  it('agrega data-label a cada celda y caption', () => {
    const salida = html(
      <DataTable
        caption="Notas"
        columnas={[
          { clave: 'materia', etiqueta: 'Materia' },
          { clave: 'nota', etiqueta: 'Nota' },
        ]}
        filas={filas}
        claveFila={(f) => f.id}
        vacio="Sin notas"
      />,
    )
    expect(salida).toContain('<caption>Notas</caption>')
    expect(salida).toContain('data-label="Materia"')
    expect(salida).toContain('data-label="Nota"')
    expect(salida).toContain('scope="col"')
    expect(salida).toContain('Algebra')
  })

  it('sin filas muestra el mensaje vacio y no la tabla', () => {
    const salida = html(
      <DataTable caption="Notas" columnas={[{ clave: 'materia', etiqueta: 'Materia' }]} filas={[]} claveFila={() => 'x'} vacio="Sin notas todavia" />,
    )
    expect(salida).toContain('Sin notas todavia')
    expect(salida).not.toContain('<table')
  })
})

describe('Panel, PageHeader, Receipt, AuthPanel', () => {
  it('Panel liga el titulo con aria-labelledby', () => {
    const salida = html(<Panel titulo="Datos">cuerpo</Panel>)
    const id = /aria-labelledby="([^"]+)"/.exec(salida)?.[1] ?? ''
    expect(id.length).toBeGreaterThan(0)
    expect(salida).toContain(`<h2 id="${id}" class="ui-panel__title">Datos</h2>`)
  })

  it('PageHeader tiene un h1', () => {
    const salida = html(<PageHeader titulo="Notas" descripcion="Periodo 2027" />)
    expect(salida.match(/<h1/g)).toHaveLength(1)
    expect(salida).toContain('Periodo 2027')
  })

  it('Receipt usa lista de definicion y referencia fuera de la lista', () => {
    const salida = html(
      <Receipt titulo="Comprobante" filas={[{ etiqueta: 'Importe', valor: '$ 1.000' }]} codigo="REF-SINT-001" />,
    )
    expect(salida).toContain('<dl class="ui-receipt">')
    expect(salida).toContain('<dt class="ui-receipt__term">Importe</dt>')
    expect(salida).toContain('<dd class="ui-receipt__value">$ 1.000</dd>')
    expect(salida.indexOf('</dl>')).toBeLessThan(salida.indexOf('REF-SINT-001'))
  })

  it('AuthPanel muestra el error con role=alert y deshabilita el envio pendiente', () => {
    const salida = html(
      <AuthPanel titulo="Ingresar" accion="Entrar" onEnviar={() => {}} error="Clave incorrecta" pendiente>
        <input />
      </AuthPanel>,
    )
    expect(salida).toContain('role="alert"')
    expect(salida).toContain('Clave incorrecta')
    expect(salida).toContain('Procesando...')
    expect(salida).toMatch(/<button[^>]*disabled/)
    // React SSR serializa noValidate con esa capitalizacion.
    expect(salida).toContain('noValidate=""')
  })
})
