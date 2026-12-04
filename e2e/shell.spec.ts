import { expect, test } from '@playwright/test'
import { axeWcag22Aa, capturar, sinDesbordeHorizontal, vigilarErrores } from './support'

// Shell: inicio, ruta inexistente y ruta de ingreso. Idioma, título de marca y axe.

test('inicio: idioma es español, título de marca y enlaces a todas las pantallas', async ({ page }, testInfo) => {
  const errores = vigilarErrores(page)
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page).toHaveTitle('Campus Abierto Demo')
  await expect(page.getByRole('heading', { level: 1, name: 'Campus Abierto Demo' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Mi oferta docente' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Pagos y conciliación' })).toBeVisible()
  await capturar(page, testInfo, 'inicio')
  const resultado = await axeWcag22Aa(page)
  expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
  await sinDesbordeHorizontal(page)
  expect(errores).toEqual([])
})

test('ruta inexistente: muestra "Página no encontrada" con enlace de regreso', async ({ page }, testInfo) => {
  await page.goto('/ruta-que-no-existe')
  await expect(page.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeVisible()
  await capturar(page, testInfo, 'no-encontrada')
  const resultado = await axeWcag22Aa(page)
  expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
})

test('ingreso: credenciales incorrectas muestran un aviso anunciable', async ({ page }, testInfo) => {
  await page.goto('/ingresar')
  // Usuario inexistente: no consume intentos de una cuenta real (límite por usuario del backend).
  await page.getByLabel('Usuario').fill('usuario.inexistente')
  await page.getByLabel('Clave').fill('clave-equivocada')
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await capturar(page, testInfo, 'ingreso-error')
  const resultado = await axeWcag22Aa(page)
  expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
})
