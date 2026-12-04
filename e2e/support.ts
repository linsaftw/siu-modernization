import path from 'node:path'
import { expect, type Page, type TestInfo } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Utilidades compartidas por las suites e2e. Datos 100% sintéticos del demo.

export const CLAVE_DEMO = process.env.E2E_CLAVE ?? 'Clave-Sintetica-2027!'
export const CUENTA = {
  docente: 'docente.a',
  admin: 'admin.a',
  alumno: 'alumno.a',
} as const

const RAIZ = path.resolve(__dirname, '..', '.artifacts')
const DIR_CAPTURAS = path.join(RAIZ, 'screens', 'e2e')
export const DIR_SESION = path.join(RAIZ, 'e2e', 'sesion')

export function archivoSesion(rol: 'docente' | 'admin'): string {
  return path.join(DIR_SESION, `${rol}.json`)
}

export async function capturar(page: Page, testInfo: TestInfo, nombre: string): Promise<string> {
  const archivo = path.join(DIR_CAPTURAS, `${testInfo.project.name}--${nombre}.png`)
  await page.screenshot({ path: archivo, fullPage: true })
  await testInfo.attach(nombre, { path: archivo, contentType: 'image/png' })
  return archivo
}

export async function axeWcag22Aa(page: Page) {
  return new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
}

export async function sinDesbordeHorizontal(page: Page): Promise<void> {
  const anchoDocumento = await page.evaluate(() => document.documentElement.scrollWidth)
  const anchoVentana = page.viewportSize()?.width ?? 0
  expect(anchoDocumento, 'desborde horizontal').toBeLessThanOrEqual(anchoVentana)
}

// Registra errores de página no capturados y de consola (salvo los HTTP esperados de la API).
export function vigilarErrores(page: Page): string[] {
  const errores: string[] = []
  page.on('pageerror', (error) => errores.push(`pageerror: ${error.message}`))
  page.on('console', (mensaje) => {
    // Los 401/404 esperados de la API llegan como "Failed to load resource": se valida la UI, no el HTTP.
    if (mensaje.type() === 'error' && !mensaje.text().startsWith('Failed to load resource')) {
      errores.push(`console: ${mensaje.text()}`)
    }
  })
  return errores
}
