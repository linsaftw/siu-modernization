import { describe, expect, it } from 'vitest'
import { agruparRadar, cuotaVisible, filtrarBiblioteca, hrefDoi, puedeRevisar, validarDoi, vistaPreviaPii } from './logica'

describe('validarDoi', () => {
  it('acepta un DOI con forma 10.NNNN/sufijo', () => {
    expect(validarDoi(' 10.1000/xyz123 ')).toBeUndefined()
  })
  it('rechaza vacio y formas invalidas', () => {
    expect(validarDoi('')).toBe('Ingrese un DOI.')
    expect(validarDoi('doi:10.1000/x')).toBe('El DOI debe tener la forma 10.NNNN/sufijo.')
    expect(validarDoi('10.12/x')).toBe('El DOI debe tener la forma 10.NNNN/sufijo.')
  })
})

describe('hrefDoi', () => {
  it('convierte un DOI canonico en enlace resoluble sin exponer consulta ni sujeto', () => {
    expect(hrefDoi(' 10.1000/XYZ123 ')).toBe('https://doi.org/10.1000/xyz123')
    expect(hrefDoi('javascript:alert(1)')).toBeUndefined()
    expect(hrefDoi('')).toBeUndefined()
  })
})

describe('vistaPreviaPii', () => {
  it('redacta correo y documento sinteticos antes de enviar el aporte', () => {
    const vista = vistaPreviaPii('Contacto aula@ejemplo.edu con DNI 12345678.')
    expect(vista.detectada).toBe(true)
    expect(vista.categorias).toContain('EMAIL')
    expect(vista.categorias).toContain('DOCUMENTO')
    expect(vista.vistaPrevia).not.toContain('aula@ejemplo.edu')
    expect(vista.vistaPrevia).not.toContain('12345678')
    expect(vista.vistaPrevia).toContain('[EMAIL]')
    expect(vista.vistaPrevia).toContain('[DOCUMENTO]')
  })
  it('no marca texto sintetico limpio', () => {
    const vista = vistaPreviaPii('La retention de la cohorte mejora con tutorias.')
    expect(vista).toEqual({ detectada: false, categorias: [], vistaPrevia: 'La retention de la cohorte mejora con tutorias.' })
  })
})

describe('cuotaVisible', () => {
  it('calcula restante y porcentaje con limite de referencia', () => {
    const c = cuotaVisible(200, 50)
    expect(c).toEqual({ limite: 200, usado: 50, restante: 150, porcentajeUsado: 25, agotada: false })
  })
  it('marca agotada al llegar al limite y no baja de cero', () => {
    expect(cuotaVisible(200, 200).agotada).toBe(true)
    expect(cuotaVisible(200, 250).restante).toBe(0)
    expect(cuotaVisible(200, 250).porcentajeUsado).toBe(100)
  })
  it('usado negativo se trata como cero', () => {
    expect(cuotaVisible(10, -3).usado).toBe(0)
  })
})

describe('puedeRevisar', () => {
  it('bloquea cuando el revisor es el autor', () => {
    expect(puedeRevisar('m-1', 'm-1')).toBe(false)
    expect(puedeRevisar(' m-1 ', 'm-1')).toBe(false)
  })
  it('permite otro revisor y exige un id no vacio', () => {
    expect(puedeRevisar('m-1', 'm-2')).toBe(true)
    expect(puedeRevisar('m-1', '  ')).toBe(false)
    expect(puedeRevisar(undefined, 'm-2')).toBe(true)
  })
})

describe('agruparRadar', () => {
  it('agrupa por disciplina y cuenta por version', () => {
    const filas = agruparRadar([
      { disciplina: 'Física', version: 'PUBLISHED' },
      { disciplina: 'Biología', version: 'PREPRINT' },
      { disciplina: 'Física', version: 'PREPRINT' },
      { disciplina: 'Física', version: 'PUBLISHED' },
    ])
    expect(filas.map((f) => f.disciplina)).toEqual(['Biología', 'Física'])
    const fisica = filas[1]
    expect(fisica?.total).toBe(3)
    expect(fisica?.porVersion).toEqual({ PUBLISHED: 2, PREPRINT: 1 })
  })
})

describe('filtrarBiblioteca', () => {
  const items = [
    { titulo: 'Redes neuronales', doiCrudo: '10.1000/abc' },
    { titulo: 'Mecánica cuántica', doiCrudo: '10.2000/xyz' },
  ]
  it('vacio devuelve todo y el filtro ignora mayusculas', () => {
    expect(filtrarBiblioteca(items, '')).toHaveLength(2)
    expect(filtrarBiblioteca(items, 'REDES').map((i) => i.doiCrudo)).toEqual(['10.1000/abc'])
    expect(filtrarBiblioteca(items, '10.2000')).toHaveLength(1)
  })
})
