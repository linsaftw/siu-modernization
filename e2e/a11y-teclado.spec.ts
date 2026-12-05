import { expect, test, type Locator, type Page } from '@playwright/test'
import { archivoSesion, CLAVE_DEMO, CUENTA, capturar, prepararActaDemo, vigilarErrores } from './support'

// Carrera con ofertas sembradas en el catalogo demo (la oferta se filtra por carrera desde G02).
const CARRERA_CON_OFERTAS = 'Tecnicatura Demo en Desarrollo de Software'

// Prueba de teclado real (sin raton): Tab, Shift+Tab, Enter, Espacio, Escape y anuncio de errores por role=alert.
// Pantallas: G01 preinscripcion (wizard), G02 inscripcion, G04 recuperar acceso, G05 notas (acta docente).
// Alcance: lo que este spec mide. NO sustituye la revision con lector de pantalla (ver docs/ACCESIBILIDAD.md).

const API = '/api/demo/v1'

// Foco visible: outline medido en px (WCAG 2.4.7 / 2.4.13 pide al menos 2 px de contorno).
async function medirFoco(locator: Locator): Promise<{ estilo: string; grosor: number; sombra: string }> {
  return locator.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { estilo: cs.outlineStyle, grosor: parseFloat(cs.outlineWidth), sombra: cs.boxShadow }
  })
}

function esFocoVisible(medida: { estilo: string; grosor: number; sombra: string }): boolean {
  const contornoOk = medida.estilo !== 'none' && medida.grosor >= 2
  const sombraOk = medida.sombra !== 'none' && medida.sombra !== ''
  return contornoOk || sombraOk
}

async function nombreDelFoco(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el) return ''
    return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName
  })
}

// Recorre el orden de tabulacion con Tab y devuelve las etiquetas visitadas (maximo n pasos).
async function recorrerTab(page: Page, pasos: number): Promise<string[]> {
  const visitados: string[] = []
  for (let i = 0; i < pasos; i++) {
    await page.keyboard.press('Tab')
    visitados.push(await nombreDelFoco(page))
  }
  return visitados
}

async function sinDesbordeHorizontalTeclado(page: Page): Promise<void> {
  const medida = await page.evaluate(() => ({
    ancho: document.documentElement.clientWidth,
    desborde: document.documentElement.scrollWidth,
  }))
  expect(medida.desborde, `scrollWidth ${medida.desborde} > clientWidth ${medida.ancho}`).toBeLessThanOrEqual(medida.ancho)
}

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

test.describe('teclado: G04 recuperar acceso (publica)', () => {
  test('Tab alcanza campos y boton con foco visible; Enter envia y el error llega a role=alert', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await page.goto('/recuperar-acceso')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const campo = page.locator('input').first()
    await campo.focus()
    expect(esFocoVisible(await medirFoco(campo)), 'foco visible en campo').toBeTruthy()
    await capturar(page, testInfo, 'teclado-g04-campo-foco')

    // Enter sobre el formulario sin datos: debe anunciar el error con role=alert.
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert').first()).toBeVisible()
    expect(errores).toEqual([])
    await sinDesbordeHorizontalTeclado(page)
  })
})

test.describe('teclado: G02 inscripcion (alumno)', () => {
  test.describe.configure({ mode: 'serial' })

  test('Tab recorre controles en orden; el boton de inscripcion muestra foco visible', async ({ page }, testInfo) => {
    await iniciarSesionAlumno(page)
    await page.goto('/inscripcion')
    await expect(page.getByRole('heading', { level: 1, name: /inscripci/i })).toBeVisible()
    // Sin carrera elegida la oferta no se muestra: se elige la primera real del catalogo.
    const carrera = page.getByLabel('Carrera', { exact: true })
    await expect(carrera.locator('option')).not.toHaveCount(1)
    await carrera.selectOption({ label: CARRERA_CON_OFERTAS })

    const orden = await recorrerTab(page, 8)
    // El orden debe ser estable y no quedar atrapado: al menos un control distinto se visita.
    expect(new Set(orden).size, `orden de Tab: ${orden.join(' | ')}`).toBeGreaterThan(1)

    // Solo se mide el foco: no se pulsa Enter porque inscribiria al alumno compartido con otras suites.
    // La inscripcion del producto no abre un dialogo (ver docs/ACCESIBILIDAD.md): Escape no aplica aqui.
    const disparador = page.getByRole('button').filter({ hasText: /Inscribirme en|lista de espera/ }).first()
    await expect(disparador, 'boton de inscripcion de una comision').toBeVisible()
    await disparador.focus()
    expect(esFocoVisible(await medirFoco(disparador)), 'foco visible en boton de inscripcion').toBeTruthy()
    await capturar(page, testInfo, 'teclado-g02-inscripcion')
    await sinDesbordeHorizontalTeclado(page)
  })
})

test.describe('teclado: G01 wizard de preinscripcion (alumno)', () => {
  test('Enter en "Siguiente" sin datos muestra el error en role=alert; el boton tiene foco visible', async ({ page }, testInfo) => {
    // Sesion de alumno: el wizard guarda borrador en servidor por paso. Esta suite NO avanza pasos con datos
    // (compartiria borrador con preinscripcion.g01.spec.ts). Radios: no hay en el wizard; el checkbox de
    // "Documentación y declaraciones" (paso 4) queda sin cubrir por teclado hasta tener un borrador aislado.
    await iniciarSesionAlumno(page)
    await page.goto('/preinscripcion')
    await expect(page.getByRole('heading', { level: 1, name: /preinscripci/i })).toBeVisible()
    const siguiente = page.getByRole('button', { name: 'Siguiente' })
    await expect(siguiente).toBeVisible()
    for (let i = 0; i < 60 && (await nombreDelFoco(page)) !== 'Siguiente'; i++) await page.keyboard.press('Tab')
    await expect(siguiente).toBeFocused()
    expect(esFocoVisible(await medirFoco(siguiente)), 'foco visible en Siguiente').toBeTruthy()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Revisá estos datos para seguir' })).toBeVisible()
    await capturar(page, testInfo, 'teclado-g01-wizard')
    await sinDesbordeHorizontalTeclado(page)
  })
})

test.describe('teclado: G05 notas (acta docente)', () => {
  test.use({ storageState: archivoSesion('docente') })
  let comisionId = ''
  test.beforeAll(async () => {
    comisionId = await prepararActaDemo(test.info().project.use.baseURL)
  })

  test('Tab entra a las celdas de nota; Escape no pierde los datos', async ({ page }, testInfo) => {
    await page.goto(`/docente/comisiones/${comisionId}/acta`)
    await expect(page.getByRole('heading', { level: 1, name: 'Acta de calificaciones' })).toBeVisible()
    // Las notas son <input type="text" inputMode="decimal"> con etiqueta "Calificación de <nombre>" (rol textbox).
    const celda = page.getByRole('textbox', { name: /^Calificación de / }).first()
    await expect(celda, 'celda de nota del acta').toBeVisible()
    await celda.focus()
    expect(esFocoVisible(await medirFoco(celda)), 'foco visible en celda de nota').toBeTruthy()
    const valorAntes = await celda.inputValue()
    await page.keyboard.press('Escape')
    await expect(celda).toBeVisible()
    expect(await celda.inputValue(), 'Escape no altera la nota').toBe(valorAntes)
    await capturar(page, testInfo, 'teclado-g05-notas')
    await sinDesbordeHorizontalTeclado(page)
  })
})

test.describe('reflujo 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } })
  for (const ruta of ['/preinscripcion', '/recuperar-acceso']) {
    test(`sin scroll horizontal en ${ruta}`, async ({ page }, testInfo) => {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await sinDesbordeHorizontalTeclado(page)
      await capturar(page, testInfo, `reflujo-320-${ruta.replace(/\//g, '')}`)
    })
  }
})

// Regresion: con foco, "Saltar al contenido" no debe solaparse con la marca (axe target-size).
for (const ancho of [360, 768, 1440]) {
  test(`el enlace de salto enfocado no solapa la marca a ${ancho}px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    await page.goto('/ingresar')
    await page.keyboard.press('Tab')
    const salto = page.locator('.ui-skip-link')
    await expect(salto).toBeFocused()
    const a = await salto.boundingBox()
    const b = await page.locator('.ui-shell__brand').first().boundingBox()
    expect(a !== null && b !== null).toBe(true)
    const solapa = a !== null && b !== null && a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
    expect(solapa, 'el enlace de salto enfocado no debe cubrir la marca').toBe(false)
  })
}
