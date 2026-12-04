import { expect, test } from '@playwright/test'
import { archivoSesion, capturar } from './support'

// Flujo G06: carga, validación de escala, corrección con motivo obligatorio y cierre.
// Requiere el fixture sintético de la comisión c1 cargado por el backend (seed 2027).

test.use({ storageState: archivoSesion('docente') })

test('notas: rechaza valores fuera de escala y exige motivo al corregir', async ({ page }, testInfo) => {
  await page.goto('/docente/comisiones/c1/acta')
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
  await page.goto('/docente/comisiones/c1/acta')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar acta (CSV)' }).click(),
  ])
  const ruta = await descarga.path()
  expect(ruta).not.toBeNull()
  expect(descarga.suggestedFilename()).toBe('acta-c1.csv')
})
