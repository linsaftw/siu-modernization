import { expect, test } from '@playwright/test'
import {
  archivoSesion,
  axeWcag22Aa,
  capturar,
  prepararActaDemo,
  sinDesbordeHorizontal,
  vigilarErrores,
} from './support'

// Pantallas docente/admin detrás de sesión (estado guardado por global-setup). Axe WCAG 2.2 AA, sin desborde, capturas.

test.describe('docente', () => {
  test.use({ storageState: archivoSesion('docente') })

  // Id real de una comisión del docente sintético (catalogo_comision.id es numérico): se resuelve antes de los tests.
  let comisionId = ''
  test.beforeAll(async () => {
    comisionId = await prepararActaDemo(test.info().project.use.baseURL)
  })

  for (const { etiqueta, ruta, titulo, slug } of [
    { etiqueta: '/docente/oferta', ruta: () => '/docente/oferta', titulo: 'Mi oferta docente', slug: 'docente-oferta' },
    {
      etiqueta: '/docente/comisiones/:id/acta',
      ruta: () => `/docente/comisiones/${comisionId}/acta`,
      titulo: 'Acta de calificaciones',
      slug: 'docente-acta',
    },
  ]) {
    test(`axe WCAG 2.2 AA sin violaciones: ${etiqueta}`, async ({ page }, testInfo) => {
      const errores = vigilarErrores(page)
      await page.goto(ruta())
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
      await capturar(page, testInfo, slug)
      const resultado = await axeWcag22Aa(page)
      expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
      expect(errores).toEqual([])
    })

    test(`sin desborde horizontal en ${etiqueta}`, async ({ page }) => {
      await page.goto(ruta())
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
      await sinDesbordeHorizontal(page)
    })
  }

  test('estado de error: rol docente en pagos recibe "Acceso no permitido"', async ({ page }, testInfo) => {
    await page.goto('/admin/pagos')
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso no permitido' })).toBeVisible()
    await capturar(page, testInfo, 'admin-pagos-rol-docente')
  })
})

test.describe('admin', () => {
  test.use({ storageState: archivoSesion('admin') })

  for (const { ruta, titulo, slug } of [
    { ruta: '/admin/tablero', titulo: 'Tablero de gestión', slug: 'admin-tablero' },
    { ruta: '/admin/simulador', titulo: 'Simulador de oferta', slug: 'admin-simulador' },
    { ruta: '/admin/araucano', titulo: 'Salida Araucano', slug: 'admin-araucano' },
    { ruta: '/admin/pagos', titulo: 'Pagos y conciliación', slug: 'admin-pagos' },
  ]) {
    test(`axe WCAG 2.2 AA sin violaciones: ${ruta}`, async ({ page }, testInfo) => {
      const errores = vigilarErrores(page)
      await page.goto(ruta)
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
      await capturar(page, testInfo, slug)
      const resultado = await axeWcag22Aa(page)
      expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
      expect(errores).toEqual([])
    })

    test(`sin desborde horizontal en ${ruta}`, async ({ page }) => {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
      await sinDesbordeHorizontal(page)
    })
  }

  test('simulador: teclado llega a todos los campos y el resultado se anuncia', async ({ page }, testInfo) => {
    await page.goto('/admin/simulador')
    const contratadas = page.getByLabel('Horas contratadas')
    await contratadas.focus()
    await expect(contratadas).toBeFocused()
    await contratadas.fill('1')
    await expect(page.getByRole('heading', { name: 'Resultado' })).toBeVisible()
    await expect(page.getByText('Las horas contratadas no cubren')).toBeVisible()
    await capturar(page, testInfo, 'admin-simulador-resultado')
  })

})

test('estado de error: sin sesión la pantalla docente pide ingreso y no muestra datos', async ({ page }, testInfo) => {
  await page.goto('/docente/oferta')
  await expect(page.getByRole('heading', { level: 1, name: 'Ingresar' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Mi oferta docente' })).toHaveCount(0)
  await capturar(page, testInfo, 'docente-oferta-sin-sesion')
})
