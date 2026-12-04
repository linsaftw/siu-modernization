import { expect, test, type Page } from '@playwright/test'
import { axeWcag22Aa, capturar, sinDesbordeHorizontal, vigilarErrores } from './support'

// Journeys del alumno: G01 preinscripción, G02 inscripción, G04 recuperación de acceso, G05 UX móvil/teclado.
// Requieren las APIs por modulo del backend (/api/demo/v1/preinscripcion, /inscripcion, /acceso, /catalogo; ver frontend/src/features/alumno/api/alumnoApi.ts). Si no responde, la UI debe mostrar un error accionable.

const PANTALLAS = [
  { ruta: '/preinscripcion', titulo: /preinscripci/i, slug: 'alumno-preinscripcion', journey: 'G01' },
  { ruta: '/inscripcion', titulo: /inscripci/i, slug: 'alumno-inscripcion', journey: 'G02' },
  { ruta: '/notas', titulo: /notas/i, slug: 'alumno-notas', journey: 'G05' },
  { ruta: '/recuperar-acceso', titulo: /recuperar el acceso/i, slug: 'alumno-recuperar', journey: 'G04' },
] as const

for (const { ruta, titulo, slug, journey } of PANTALLAS) {
  test(`${journey} axe WCAG 2.2 AA sin violaciones: ${ruta}`, async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await page.goto(ruta)
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
    await capturar(page, testInfo, slug)
    const resultado = await axeWcag22Aa(page)
    expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
    expect(errores).toEqual([])
  })

  test(`${journey} sin desborde horizontal: ${ruta}`, async ({ page }) => {
    await page.goto(ruta)
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
    await sinDesbordeHorizontal(page)
  })
}

// Estados de error de la API alumno: la UI debe anunciar el mensaje del servidor (formato {codigo, mensaje}).
async function fallarApiAlumno(page: Page, patron: string, estado: number, cuerpo: object, cabeceras: Record<string, string> = {}) {
  await page.route(patron, (ruta) =>
    ruta.fulfill({
      status: estado,
      contentType: 'application/json',
      headers: cabeceras,
      body: JSON.stringify(cuerpo),
    }),
  )
}

test('G01 error 503 de carreras: muestra mensaje accionable y anuncia el error', async ({ page }, testInfo) => {
  await fallarApiAlumno(page, '**/api/demo/v1/catalogo/carreras', 503, { codigo: 'SERVICIO_NO_DISPONIBLE', mensaje: 'El servicio no está disponible. Intentá más tarde.' })
  // Borrador sintético en el paso 3 (carrera, índice 2): la pantalla abre directamente donde falla la carga.
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'campus-demo:alumno:preinscripcion:borrador:v1',
      JSON.stringify({ version: 1, guardadoEn: new Date().toISOString(), paso: 2, datos: {} }),
    )
  })
  await page.goto('/preinscripcion')
  await expect(page.getByRole('alert').first()).toContainText('El servicio no está disponible')
  await capturar(page, testInfo, 'alumno-preinscripcion-503')
})

test('G04 rate limit 429: el pedido de enlace indica cuándo reintentar', async ({ page }, testInfo) => {
  // Ruta real: POST /api/demo/v1/acceso/recuperaciones. Mock de 429 (el límite real requiere arranque dedicado con DEMO_ACCESO_RECUPERACIONPORIP bajo).
  await page.route('**/api/demo/v1/acceso/recuperaciones', (ruta) =>
    ruta.fulfill({
      status: 429,
      contentType: 'application/json',
      headers: { 'Retry-After': '60' },
      body: JSON.stringify({ codigo: 'DEMASIADOS_PEDIDOS', mensaje: 'Hiciste demasiados pedidos.', reintentarEn: 60 }),
    }),
  )
  await page.goto('/recuperar-acceso')
  await page.getByLabel(/documento|usuario|correo|identificador/i).first().fill('alumno.a')
  await page.getByRole('button', { name: /enviar|pedir|recuperar/i }).first().click()
  await expect(page.getByRole('alert').first()).toContainText(/demasiados|reintent/i)
  await capturar(page, testInfo, 'alumno-recuperar-429')
})

test('G04 respuesta uniforme: pedido de enlace muestra el mismo aviso exista o no la cuenta', async ({ page }) => {
  await page.route('**/api/demo/v1/acceso/recuperaciones', (ruta) =>
    ruta.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({}) }),
  )
  await page.goto('/recuperar-acceso')
  await page.getByLabel(/documento|usuario|correo|identificador/i).first().fill('no-existe.zz')
  await page.getByRole('button', { name: /enviar|pedir|recuperar/i }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: /revis|enviad|correo/i })).toBeVisible()
})

// Recuperacion real contra el backend (sin mock): la respuesta es uniforme y no revela si la cuenta existe.
test('G04 recuperacion real: pedido de enlace para cuenta inexistente responde el aviso uniforme', async ({ page }, testInfo) => {
  const errores = vigilarErrores(page)
  await page.goto('/recuperar-acceso')
  await page.getByLabel(/documento|usuario|correo|identificador/i).first().fill('no-existe.zz')
  await page.getByRole('button', { name: /enviar|pedir|recuperar/i }).first().click()
  await expect(page.getByRole('heading', { name: 'Enlace enviado' })).toBeVisible()
  await capturar(page, testInfo, 'alumno-recuperar-real')
  expect(errores).toEqual([])
})

test('G05 teclado: el enlace "Saltar al contenido" es el primer foco y lleva al contenido', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  const salto = page.getByRole('link', { name: 'Saltar al contenido' })
  await expect(salto).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#contenido')).toBeFocused()
})
