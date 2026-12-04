import { expect, test, type Page } from '@playwright/test'
import { CLAVE_DEMO, CUENTA, capturar, vigilarErrores } from './support'

// G02 inscripcion de punta a punta: login real de alumno.a, oferta del backend, inscripcion con
// Idempotency-Key y comprobante visible en la UI. Datos 100% sinteticos (INST-SINT-A).

const API = '/api/demo/v1'

async function iniciarSesionAlumno(page: Page): Promise<void> {
  const csrf = await page.request.get(`${API}/acceso/csrf`)
  expect(csrf.ok(), `csrf HTTP ${csrf.status()}`).toBeTruthy()
  const token = (await csrf.json()) as { nombreCabecera: string; token: string }
  const login = await page.request.post(`${API}/acceso/sesiones`, {
    headers: { 'Content-Type': 'application/json', [token.nombreCabecera]: token.token },
    data: { usuario: CUENTA.alumno, clave: CLAVE_DEMO },
  })
  expect(login.ok(), `login alumno HTTP ${login.status()}`).toBeTruthy()
}

test.describe('G02 inscripcion con sesion real', () => {
  // La inscripcion muta la base: una sola ejecucion por BD, en un viewport.
  test.describe.configure({ mode: 'serial' })
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'escritorio-1440', 'G02 inscripcion: una sola ejecucion por BD (escritorio-1440)')
  })

  test('alumno se inscribe en una oferta y ve el comprobante', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await iniciarSesionAlumno(page)
    await page.goto('/inscripcion')
    await expect(page.getByRole('heading', { level: 1, name: /inscripci/i })).toBeVisible()

    // La carrera no filtra la oferta en el backend, pero la UI exige elegir una: se toma la primera real.
    const carrera = page.getByLabel('Carrera', { exact: true })
    await expect(carrera.locator('option')).not.toHaveCount(1)
    await carrera.selectOption({ index: 1 })

    const boton = page.getByRole('button', { name: /^Inscribirme en / }).first()
    await expect(boton).toBeEnabled()
    await capturar(page, testInfo, 'g02-oferta')
    await boton.click()

    await expect(page.getByText(/Inscripción confirmada en /)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Comprobante de inscripción' })).toBeVisible()
    await capturar(page, testInfo, 'g02-comprobante')

    // La inscripcion queda en la lista del alumno con estado Confirmada.
    await expect(page.getByRole('cell', { name: /Confirmada/ }).first()).toBeVisible()
    expect(errores).toEqual([])
  })
})
