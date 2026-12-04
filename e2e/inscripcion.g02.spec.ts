import { expect, test, type Page } from '@playwright/test'
import { axeWcag22Aa, CLAVE_DEMO, capturar, cuentaAlumnoPara, sinDesbordeHorizontal, vigilarErrores } from './support'

// G02 inscripcion de punta a punta: login real de alumno.a, oferta del backend, inscripcion con
// Idempotency-Key y comprobante visible en la UI. Datos 100% sinteticos (INST-SINT-A).

const API = '/api/demo/v1'
// El catalogo demo tiene dos carreras (TDS y LCD) y solo TDS tiene ofertas sembradas: la oferta se filtra por carrera.
const CARRERA_CON_OFERTAS = 'Tecnicatura Demo en Desarrollo de Software'

async function iniciarSesionAlumno(page: Page, usuario: string): Promise<void> {
  const csrf = await page.request.get(`${API}/acceso/csrf`)
  expect(csrf.ok(), `csrf HTTP ${csrf.status()}`).toBeTruthy()
  const token = (await csrf.json()) as { nombreCabecera: string; token: string }
  const login = await page.request.post(`${API}/acceso/sesiones`, {
    headers: { 'Content-Type': 'application/json', [token.nombreCabecera]: token.token },
    data: { usuario, clave: CLAVE_DEMO },
  })
  expect(login.ok(), `login alumno HTTP ${login.status()}`).toBeTruthy()
}

test.describe('G02 inscripcion con sesion real', () => {
  // La inscripcion muta la base: cada viewport usa su propia cuenta de alumno (cuentaAlumnoPara).
  test.describe.configure({ mode: 'serial' })

  // Solo lectura: se ejecuta en los tres viewports (accesibilidad y sin desborde horizontal).
  test('pantalla de inscripcion sin violaciones WCAG 2.2 AA ni desborde en cada viewport', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await iniciarSesionAlumno(page, cuentaAlumnoPara(testInfo))
    await page.goto('/inscripcion')
    await expect(page.getByRole('heading', { level: 1, name: /inscripci/i })).toBeVisible()
    await page.getByLabel('Carrera', { exact: true }).selectOption({ label: CARRERA_CON_OFERTAS })
    await expect(page.getByRole('button', { name: /^Inscribirme en |^Anotarme en lista de espera/ }).first()).toBeVisible()
    await expect(page.locator('.ui-table th', { hasText: 'Turno' })).toHaveCount(0)
    await capturar(page, testInfo, 'g02-listado')

    const resultado = await axeWcag22Aa(page)
    expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
    await sinDesbordeHorizontal(page)
    expect(errores).toEqual([])
  })

  // Solo lectura: Escape cierra el dialogo sin enviar nada y el foco vuelve al boton de la oferta.
  test('dialogo de confirmacion: Escape cancela sin inscribir y devuelve el foco', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await iniciarSesionAlumno(page, cuentaAlumnoPara(testInfo))
    await page.goto('/inscripcion')
    await page.getByLabel('Carrera', { exact: true }).selectOption({ label: CARRERA_CON_OFERTAS })
    const boton = page.getByRole('button', { name: /^Inscribirme en |^Anotarme en lista de espera/ }).first()
    await expect(boton).toBeEnabled()
    await boton.focus()
    await page.keyboard.press('Enter')
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialogo).toHaveCount(0)
    await expect(boton).toBeFocused()
    await expect(page.getByText(/Inscripción confirmada en /)).toHaveCount(0)
    expect(errores).toEqual([])
  })

  test('alumno se inscribe en una oferta y ve materia y recibo en el comprobante', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await iniciarSesionAlumno(page, cuentaAlumnoPara(testInfo))
    await page.goto('/inscripcion')
    await expect(page.getByRole('heading', { level: 1, name: /inscripci/i })).toBeVisible()

    // La carrera filtra la oferta en el backend y viaja en el POST: se toma la primera real.
    const carrera = page.getByLabel('Carrera', { exact: true })
    await expect(carrera.locator('option')).not.toHaveCount(1)
    await carrera.selectOption({ label: CARRERA_CON_OFERTAS })

    const boton = page.getByRole('button', { name: /^Inscribirme en / }).first()
    await expect(boton).toBeEnabled()
    // 'Inscribirme en <materia>': el nombre de la materia es lo que debe verse despues, no el ofertaId.
    const nombreMateria = ((await boton.textContent()) ?? '').replace(/^Inscribirme en /, '').trim()
    expect(nombreMateria).not.toMatch(/^OFE-/)
    await capturar(page, testInfo, 'g02-oferta')
    await boton.click()

    // Antes de enviar, un dialogo accesible pide confirmacion: la inscripcion no sale con el solo clic.
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toBeVisible()
    await expect(dialogo).toHaveAttribute('aria-modal', 'true')
    await dialogo.getByRole('button', { name: /^Confirmar (inscripción|lista de espera)$/ }).click()

    await expect(page.getByText(/Inscripción confirmada en /)).toBeVisible()
    const comprobante = page.getByRole('region', { name: 'Comprobante de inscripción' })
    await expect(page.getByRole('heading', { name: 'Comprobante de inscripción' })).toBeVisible()
    // Materia con nombre real (no el ofertaId) y numero de recibo REC-AAAA-NNNNNN (no '—' ni un id interno).
    await expect(page.getByText(nombreMateria, { exact: false }).first()).toBeVisible()
    await expect(page.getByText(/^OFE-2027-/)).toHaveCount(0)
    // Lista de definicion del comprobante: el valor de 'Recibo' es el numero (dd posterior a dt 'Recibo').
    const valorRecibo = comprobante.locator('.ui-receipt__term', { hasText: 'Recibo' }).locator('xpath=following-sibling::dd[1]')
    await expect(valorRecibo).toHaveText(/^REC-\d{4}-\d{6}$/)
    await expect(page.getByText(/Recibo REC-\d{4}-\d{6}\./)).toBeVisible()
    await capturar(page, testInfo, 'g02-comprobante')

    // La inscripcion queda en la lista del alumno: materia por nombre, estado Confirmada y recibo visible.
    const fila = page.getByRole('row').filter({ hasText: nombreMateria }).filter({ hasText: 'Confirmada' })
    await expect(fila.first()).toBeVisible()
    await expect(fila.first().getByRole('cell').nth(3)).toHaveText(/^REC-\d{4}-\d{6}$/)
    await capturar(page, testInfo, 'g02-lista')

    const resultado = await axeWcag22Aa(page)
    expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
    await sinDesbordeHorizontal(page)
    expect(errores).toEqual([])
  })
})
