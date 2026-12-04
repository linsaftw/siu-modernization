import { expect, request as apiRequest, test, type BrowserContext, type Page } from '@playwright/test'
import {
  CLAVE_DEMO,
  axeWcag22Aa,
  capturar,
  sinDesbordeHorizontal,
  vigilarErrores,
} from './support'

// Tablero de gestión (W02) del tenant sintetico INST-SINT-A. Datos reales del seed demo, supresion k=5
// (grupos con menos de 5 personas sin poblacion ni retencion), axe y sin desborde.
// Nota: la ruta /admin/tablero del frontend solo admite ADMIN (App.tsx, coordinador). El analista.a
// se verifica por API (el backend le permite leer agregados); la UI se verifica con admin.a.

const TITULO = 'Tablero de gestión'
const PERIODO = '2027-1'

type Cookies = Awaited<ReturnType<BrowserContext['cookies']>>

// Login por API una vez por worker (el backend limita 20 logins por usuario / 15 min).
async function loginCookies(usuario: string, baseURL: string | undefined): Promise<Cookies> {
  const contexto = await apiRequest.newContext({ baseURL })
  try {
    const csrf = await contexto.get('/api/demo/v1/acceso/csrf')
    if (!csrf.ok()) throw new Error(`csrf HTTP ${csrf.status()}`)
    const token = (await csrf.json()) as { nombreCabecera: string; token: string }
    const login = await contexto.post('/api/demo/v1/acceso/sesiones', {
      headers: { 'Content-Type': 'application/json', [token.nombreCabecera]: token.token },
      data: { usuario, clave: CLAVE_DEMO },
    })
    if (!login.ok()) throw new Error(`login ${usuario} HTTP ${login.status()}`)
    return (await contexto.storageState()).cookies
  } finally {
    await contexto.dispose()
  }
}

test.describe('tablero: datos reales por API (analista.a)', () => {
  let cookieHeader = ''

  test.beforeAll(async ({}, testInfo) => {
    const cookies = await loginCookies('analista.a', testInfo.project.use.baseURL)
    cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
  })

  test('analista.a lee agregados reales de su tenant y suprime bajo k=5', async ({ request }) => {
    const r = await request.get(`/api/demo/v1/tablero/agregados?periodo=${PERIODO}`, {
      headers: { cookie: cookieHeader },
    })
    expect(r.status()).toBe(200)
    const cuerpo = (await r.json()) as {
      filas: Array<{ grupo: string; poblacion: number | null; retenidos: number | null; suprimido: boolean }>
    }
    const adm = cuerpo.filas.find((f) => f.grupo === 'CAR-ADM')
    expect(adm, 'CAR-ADM publicado para INST-SINT-A').toBeDefined()
    expect(adm!.suprimido).toBe(false)
    expect(adm!.poblacion).toBeGreaterThanOrEqual(5)
    const pequeno = cuerpo.filas.find((f) => f.grupo === 'CAR-OPT')
    expect(pequeno, 'CAR-OPT presente').toBeDefined()
    expect(pequeno!.suprimido).toBe(true)
    expect(pequeno!.poblacion).toBeNull()
    expect(pequeno!.retenidos).toBeNull()
  })
})

test.describe('tablero: UI como admin.a (mismo tenant INST-SINT-A)', () => {
  let cookies: Cookies = []

  test.beforeAll(async ({}, testInfo) => {
    cookies = await loginCookies('admin.a', testInfo.project.use.baseURL)
  })

  test.beforeEach(async ({ context }) => {
    await context.addCookies(cookies)
  })

  async function abrirTablero(page: Page) {
    await page.goto('/admin/tablero')
    await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible()
    await page.getByRole('button', { name: 'Consultar' }).click()
    await expect(page.getByRole('table')).toBeVisible()
  }

  test('muestra datos reales de INST-SINT-A con grupos publicados', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await abrirTablero(page)
    const filas = page.getByRole('table').getByRole('row').filter({ has: page.getByRole('rowheader') })
    await expect(filas.first()).toBeVisible()
    expect(await filas.count()).toBeGreaterThanOrEqual(3)

    const admin = filas.filter({ hasText: 'CAR-ADM' })
    await expect(admin).toHaveCount(1)
    await expect(admin.getByRole('cell').nth(0)).toHaveText(/^\d+$/)
    await expect(admin.getByRole('cell').nth(1)).toHaveText(/%$/)
    await capturar(page, testInfo, 'tablero-admin-datos')
    expect(errores).toEqual([])
  })

  test('grupo bajo k=5 aparece suprimido, sin poblacion ni retencion', async ({ page }) => {
    await abrirTablero(page)
    const pequeno = page.getByRole('table').getByRole('row').filter({ hasText: 'CAR-OPT' })
    await expect(pequeno).toHaveCount(1)
    // Poblacion: solo el texto de supresion (el 5 es el umbral, no una cifra del grupo).
    await expect(pequeno.getByRole('cell').nth(0)).toHaveText('Suprimido (menos de 5)')
    // Retencion: suprimida, sin porcentaje.
    await expect(pequeno.getByRole('cell').nth(1)).toHaveText('Suprimido')
    await expect(pequeno.getByRole('cell').nth(1)).not.toContainText('%')
  })

  test('axe WCAG 2.2 AA sin violaciones en /admin/tablero', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await abrirTablero(page)
    const resultado = await axeWcag22Aa(page)
    expect(resultado.violations, JSON.stringify(resultado.violations, null, 2)).toEqual([])
    await capturar(page, testInfo, 'tablero-admin-axe')
    expect(errores).toEqual([])
  })

  test('sin desborde horizontal en /admin/tablero', async ({ page }) => {
    await abrirTablero(page)
    await sinDesbordeHorizontal(page)
  })
})

// El analista entra a la UI del tablero (ruta y navegacion permiten ANALISTA; el backend ya lo permitia).
test.describe('tablero: UI como analista.a (mismo tenant INST-SINT-A)', () => {
  let cookies: Cookies = []

  test.beforeAll(async ({}, testInfo) => {
    cookies = await loginCookies('analista.a', testInfo.project.use.baseURL)
  })

  test.beforeEach(async ({ context }) => {
    await context.addCookies(cookies)
  })

  test('analista.a abre /admin/tablero y ve grupos publicados y suprimidos', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await page.goto('/admin/tablero')
    await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible()
    await page.getByRole('button', { name: 'Consultar' }).click()
    const tabla = page.getByRole('table')
    await expect(tabla).toBeVisible()
    const admin = tabla.getByRole('row').filter({ hasText: 'CAR-ADM' })
    await expect(admin).toHaveCount(1)
    await expect(admin.getByRole('cell').nth(0)).toHaveText(/^\d+$/)
    const pequeno = tabla.getByRole('row').filter({ hasText: 'CAR-OPT' })
    await expect(pequeno.getByRole('cell').nth(0)).toHaveText('Suprimido (menos de 5)')
    await capturar(page, testInfo, 'tablero-analista-datos')
    expect(errores).toEqual([])
  })
})
