import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'

// Cobertura axe WCAG 2.2 AA y desborde horizontal para las rutas publicas y de cierre de sesion
// que no cubre ui-axe-20261204.spec.ts (preinscripcion, curricula, recuperar acceso, inicio) y para
// las rutas protegidas, que sin sesion redirigen a /ingresar (se mide la pantalla de acceso resultante).
// Ejecutar con: E2E_BASE_URL=http://127.0.0.1:<PORT> npx playwright test -c e2e/rutas-axe.config.ts

const RUN = 'rutas-axe'
const DIR_CAPTURAS = path.resolve(__dirname, '..', '.artifacts', RUN, 'capturas')

const RUTAS: { id: string; ruta: string }[] = [
  { id: 'inicio', ruta: '/' },
  { id: 'preinscripcion', ruta: '/preinscripcion' },
  { id: 'curricula', ruta: '/curricula' },
  { id: 'recuperar-acceso', ruta: '/recuperar-acceso' },
  { id: 'interop', ruta: '/interop' },
  { id: 'docente-oferta', ruta: '/docente/oferta' },
  { id: 'docente-acta', ruta: '/docente/comisiones/c1/acta' },
  { id: 'admin-simulador', ruta: '/admin/simulador' },
  { id: 'admin-araucano', ruta: '/admin/araucano' },
]

fs.mkdirSync(DIR_CAPTURAS, { recursive: true })

for (const pantalla of RUTAS) {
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
    await page.screenshot({
      path: path.join(DIR_CAPTURAS, `${testInfo.project.name}--${pantalla.id}.png`),
      fullPage: false,
    })
    testInfo.annotations.push({ type: 'scroll', description: `scrollWidth=${ancho} viewport=${ventana}` })

    expect(graves.map((v) => `${v.impact}:${v.id}`), `${pantalla.id} violaciones serious/critical`).toEqual([])
    expect(ancho, `${pantalla.id} desborde horizontal`).toBeLessThanOrEqual(ventana)
  })
}
