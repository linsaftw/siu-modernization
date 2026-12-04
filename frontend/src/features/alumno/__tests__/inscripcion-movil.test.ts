import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Contrato CSS de movil (360 / 768 / 1440) para la pagina de inscripcion.
// Las reglas deben estar acotadas a .inscripcion-pagina: un caption o select global
// desborda la tabla del acta docente en 360 (probado).
const css = readFileSync(fileURLToPath(new URL('../alumno.css', import.meta.url)), 'utf8')

describe('alumno.css: inscripcion en movil', () => {
  it('no usa la clase inexistente .alumno-pagina para la pagina de inscripcion', () => {
    const tramo = css.slice(css.indexOf('Inscripcion: el select de carrera'))
    expect(tramo).not.toMatch(/\.alumno-pagina/)
  })

  it('el caption de comisiones se ajusta en bloque solo dentro de .inscripcion-pagina', () => {
    expect(css).toMatch(/\.inscripcion-pagina \.ui-table caption \{[^}]*display: block/)
    expect(css).toMatch(/\.inscripcion-pagina \.ui-table caption \{[^}]*overflow-wrap: anywhere/)
    // Ninguna regla global sobre caption.
    expect(css).not.toMatch(/(^|\n)\s*caption\s*\{/)
  })

  it('el select de carrera ocupa el ancho sin fijar minimo rigido', () => {
    expect(css).toMatch(/\.inscripcion-pagina \.ui-field__input \{[^}]*width: 100%/)
    expect(css).toMatch(/\.inscripcion-pagina \.ui-field__input \{[^}]*min-width: 0/)
  })

  it('los estados vacio y carga conservan salto de linea', () => {
    expect(css).toMatch(/\.inscripcion-pagina \.ui-empty,\s*\.inscripcion-pagina \.ui-loading \{[^}]*overflow-wrap: anywhere/)
  })
})
