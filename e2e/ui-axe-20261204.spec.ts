import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'

// Gate UI 360/768/1440 con axe (WCAG 2.2 AA) para las pantallas con ruta real del frontend.
// Sin sesion ni global-setup: mide el DOM que renderiza el build estatico. Las pantallas sin ruta
// (catalogo, tickets) no aparecen aqui: se reportan como NO VERIFICADO en docs/qa.
// Ejecutar con: E2E_BASE_URL=http://127.0.0.1:<PORT> npx playwright test -c e2e/ui-axe-20261204.config.ts

const RUN = 'ui-axe-20261204'
const DIR_CAPTURAS = path.resolve(__dirname, '..', '.artifacts', RUN, 'capturas')

const PANTALLAS: { id: string; ruta: string }[] = [
  { id: 'login', ruta: '/ingresar' },
  { id: 'inscripcion', ruta: '/inscripcion' },
  { id: 'notas', ruta: '/notas' },
  { id: 'pagos', ruta: '/admin/pagos' },
  { id: 'tablero', ruta: '/admin/tablero' },
  { id: 'planning', ruta: '/planning' },
  { id: 'knowledge', ruta: '/knowledge' },
  { id: 'factory', ruta: '/admin/fabrica' },
]

fs.mkdirSync(DIR_CAPTURAS, { recursive: true })

for (const pantalla of PANTALLAS) {
  test(`${pantalla.id} axe WCAG 2.2 AA y sin desborde`, async ({ page }, testInfo) => {
    await page.goto(pantalla.ruta, { waitUntil: 'networkidle' })
    const resultado = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    const graves = resultado.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    const resumen = resultado.violations.map((v) => `${v.impact}:${v.id}:${v.nodes.length}`)
    testInfo.annotations.push({ type: 'axe', description: resumen.join(' | ') || 'sin violaciones' })

    const ancho = await page.evaluate(() => document.documentElement.scrollWidth)
    const ventana = page.viewportSize()?.width ?? 0
    const captura = path.join(DIR_CAPTURAS, `${testInfo.project.name}--${pantalla.id}.png`)
    await page.screenshot({ path: captura, fullPage: false })
    testInfo.annotations.push({ type: 'scroll', description: `scrollWidth=${ancho} viewport=${ventana}` })

    expect(graves.map((v) => `${v.impact}:${v.id}`), `${pantalla.id} violaciones serious/critical`).toEqual([])
    expect(ancho, `${pantalla.id} desborde horizontal`).toBeLessThanOrEqual(ventana)
  })
}
