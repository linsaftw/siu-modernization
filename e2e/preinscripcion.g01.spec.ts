import { expect, test, type Page } from '@playwright/test'
import { CLAVE_DEMO, CUENTA, axeWcag22Aa, capturar, sinDesbordeHorizontal, vigilarErrores } from './support'

// G01 preinscripcion: wizard de 5 pasos contra el backend real (PreinscripcionControlador).
// Datos 100% sinteticos. Requiere la cuenta alumno.a del seed 2027 y una carrera activa en el catalogo.

const API = '/api/demo/v1'

// El borrador y el envio son por usuario (alumno.a) y unicos por periodo: el flujo corre una sola vez por BD,
// en serie y en un viewport. Los otros viewports se cubren en alumno.journeys (axe + sin desborde).
test.describe.configure({ mode: 'serial' })
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'escritorio-1440', 'G01 wizard: una sola ejecucion por BD (escritorio-1440)')
})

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

async function avanzar(page: Page, titulo: string) {
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByText(titulo, { exact: false })).toBeVisible()
}

test('G01 wizard: sin datos no avanza y explica por que', async ({ page }) => {
  const errores = vigilarErrores(page)
  await iniciarSesionAlumno(page)
  await page.goto('/preinscripcion')
  await expect(page.getByRole('heading', { level: 1, name: /preinscripci/i })).toBeVisible()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Revisá estos datos para seguir' })).toBeVisible()
  expect(errores).toEqual([])
})

test('G01 wizard completo hasta recibo con numero PRE', async ({ page }, testInfo) => {
  const errores = vigilarErrores(page)
  await iniciarSesionAlumno(page)
  await page.goto('/preinscripcion')
  await expect(page.getByRole('heading', { level: 1, name: /preinscripci/i })).toBeVisible()

  // Paso 1: datos personales. La carrera se toma de la primera opcion real del catalogo.
  const carrera = page.getByLabel('Carrera', { exact: true })
  await expect(carrera.locator('option')).not.toHaveCount(1)
  await carrera.selectOption({ index: 1 })
  await page.getByLabel('Apellido', { exact: true }).fill('Gómez')
  await page.getByLabel('Nombre', { exact: true }).fill('María')
  await page.getByLabel('Número de documento', { exact: true }).fill('30.123.456')
  await page.getByLabel('Fecha de nacimiento', { exact: true }).fill('2005-06-15')
  await capturar(page, testInfo, 'g01-paso1')
  const axe1 = await axeWcag22Aa(page)
  expect(axe1.violations, JSON.stringify(axe1.violations, null, 2)).toEqual([])
  await sinDesbordeHorizontal(page)
  await avanzar(page, 'Paso 2 de 5')

  // Paso 2: contacto y domicilio.
  await page.getByLabel('Correo electrónico', { exact: false }).fill('maria.gomez@ejemplo.com.ar')
  await page.getByLabel('Teléfono', { exact: true }).fill('+54 11 5555-0100')
  await page.getByLabel('Calle', { exact: true }).fill('Av. Siempre Viva')
  await page.getByLabel('Altura o número', { exact: true }).fill('742')
  await page.getByLabel('Localidad', { exact: true }).fill('Villa Sintética')
  await page.getByLabel('Código postal', { exact: true }).fill('C1648ABC')
  await avanzar(page, 'Paso 3 de 5')

  // Paso 3: formacion. Sin titulo secundario no se piden institucion ni anio.
  await page.getByLabel('Turno preferido', { exact: true }).selectOption('TARDE')
  await page.getByLabel('¿Tenés título secundario?', { exact: true }).selectOption('no')
  await avanzar(page, 'Paso 4 de 5')

  // Paso 4: declaraciones obligatorias. Teclado: cada checkbox nativo se alterna con Space (ida y vuelta)
  // antes de marcarlo; el estado final es el mismo que con un clic.
  for (const etiqueta of [/Acepto el tratamiento de mis datos/, /Declaro que los datos informados son veraces/]) {
    const casilla = page.getByLabel(etiqueta)
    await casilla.focus()
    await page.keyboard.press('Space')
    await expect(casilla).toBeChecked()
    await page.keyboard.press('Space')
    await expect(casilla).not.toBeChecked()
    await page.keyboard.press('Space')
    await expect(casilla).toBeChecked()
  }
  await avanzar(page, 'Paso 5 de 5')

  // Paso 5: revision y envio.
  await expect(page.getByText('Así quedan tus datos')).toBeVisible()
  await page.getByRole('button', { name: 'Enviar preinscripción' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Preinscripción recibida' })).toBeVisible()
  await expect(page.getByText(/PRE-\d{4}-[A-Z2-9]{8}/)).toBeVisible()
  await capturar(page, testInfo, 'g01-recibo')
  expect(errores).toEqual([])
})
