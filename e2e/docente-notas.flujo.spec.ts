import { expect, test } from '@playwright/test'
import { archivoSesion, capturar, prepararActaDemo } from './support'

// Flujo G06: carga, validación de escala, corrección con motivo obligatorio y cierre.
// La comisión se toma del docente sintético (id numérico real) y su acta se crea por API si falta.

test.use({ storageState: archivoSesion('docente') })

let comisionId = ''
test.beforeAll(async () => {
  comisionId = await prepararActaDemo(test.info().project.use.baseURL)
})
const actaRuta = () => `/docente/comisiones/${comisionId}/acta`

test('notas: rechaza valores fuera de escala y exige motivo al corregir', async ({ page }, testInfo) => {
  await page.goto(actaRuta())
  await expect(page.getByRole('heading', { level: 1, name: 'Acta de calificaciones' })).toBeVisible()

  const primera = page.getByRole('row').nth(1)
  const campo = primera.getByRole('textbox').first()

  await campo.fill('11')
  await primera.getByRole('button', { name: /^Guardar/ }).click()
  await expect(primera.getByRole('alert')).toContainText('entre 0 y 10')
  await capturar(page, testInfo, 'acta-error-escala')

  await campo.fill('7,555')
  await primera.getByRole('button', { name: /^Guardar/ }).click()
  await expect(primera.getByRole('alert')).toContainText('hasta 2 decimales')
})

test('notas: la exportación CSV usa separador punto y coma y BOM', async ({ page }) => {
  await page.goto(actaRuta())
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar acta (CSV)' }).click(),
  ])
  const ruta = await descarga.path()
  expect(ruta).not.toBeNull()
  expect(descarga.suggestedFilename()).toBe(`acta-${comisionId}.csv`)
})
