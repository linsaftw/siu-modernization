import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import InscripcionPage from '../InscripcionPage'
import NotasPage from '../NotasPage'
import RecuperacionAccesoPage, { MENSAJE_NEUTRO_RECUPERACION } from '../RecuperacionAccesoPage'

const contarH1 = (html: string) => (html.match(/<h1[\s>]/g) ?? []).length

describe('paginas alumno sobre la capa ui', () => {
  it('InscripcionPage usa PortalShell, un h1 y paneles con etiqueta de carrera', () => {
    const html = renderToStaticMarkup(<InscripcionPage />)
    expect(html).toContain('id="contenido"')
    expect(contarH1(html)).toBe(1)
    expect(html).toContain('Inscripción a materias')
    expect(html).toContain('Oferta de comisiones')
    expect(html).toContain('Mis inscripciones')
    expect(html).toContain('Cargando carreras…')
    expect(html).toContain('Elegí una carrera para ver sus comisiones.')
    expect(html).toContain('idempotencia')
  })

  it('NotasPage muestra el estado de carga inicial dentro de un Panel', () => {
    const html = renderToStaticMarkup(<NotasPage />)
    expect(contarH1(html)).toBe(1)
    expect(html).toContain('Mis notas')
    expect(html).toContain('Cargando tus notas…')
    expect(html).toContain('aria-label="Filtrar calificaciones"')
  })

  it('RecuperacionAccesoPage pide el dato con etiqueta visible y sin error inicial', () => {
    const html = renderToStaticMarkup(<RecuperacionAccesoPage token="" />)
    expect(contarH1(html)).toBe(1)
    expect(html).toContain('Recuperar el acceso')
    expect(html).toContain('DNI o correo electrónico')
    expect(html).not.toContain('aria-invalid')
    expect(html).toContain('Enviar enlace')
  })

  it('RecuperacionAccesoPage con token muestra el formulario de clave nueva', () => {
    const html = renderToStaticMarkup(<RecuperacionAccesoPage token="token-sintetico" />)
    expect(contarH1(html)).toBe(1)
    expect(html).toContain('Crear una clave nueva')
    expect(html).toContain('Repetí la clave')
    expect(html).toContain('Guardar clave nueva')
  })

  it('el mensaje neutro de recuperacion no cambia', () => {
    expect(MENSAJE_NEUTRO_RECUPERACION).toContain('sirve una sola vez')
  })
})
