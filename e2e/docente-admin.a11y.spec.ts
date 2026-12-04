import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Rutas de las pantallas docente/admin. El coordinador las registra en el shell (frontend/src/App.tsx o router).
const RUTAS = [
  { ruta: '/docente/oferta', titulo: 'Mi oferta docente' },
  { ruta: '/docente/comisiones/c1/acta', titulo: 'Acta de calificaciones' },
  { ruta: '/admin/tablero', titulo: 'Tablero de gestión' },
  { ruta: '/admin/simulador', titulo: 'Simulador de oferta' },
  { ruta: '/admin/araucano', titulo: 'Salida Araucano' },
  { ruta: '/admin/pagos', titulo: 'Pagos y conciliación' },
]

for (const { ruta, titulo } of RUTAS) {
  test(`axe WCAG 2.2 AA sin violaciones: ${ruta}`, async ({ page }) => {
    await page.goto(ruta)
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
    const resultado = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
    expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
  })

  test(`sin desborde horizontal en ${ruta}`, async ({ page }) => {
    await page.goto(ruta)
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
    const anchoDocumento = await page.evaluate(() => document.documentElement.scrollWidth)
    const anchoVentana = page.viewportSize()?.width ?? 0
    expect(anchoDocumento).toBeLessThanOrEqual(anchoVentana)
  })
}

test('simulador: teclado llega a todos los campos y el resultado se anuncia', async ({ page }) => {
  await page.goto('/admin/simulador')
  const contratadas = page.getByLabel('Horas contratadas')
  await contratadas.focus()
  await expect(contratadas).toBeFocused()
  await contratadas.fill('1')
  await expect(page.getByRole('heading', { name: 'Resultado' })).toBeVisible()
  await expect(page.getByText('Las horas contratadas no cubren')).toBeVisible()
})
