import { readFile } from 'node:fs/promises'
import { expect, request as apiRequest, test, type BrowserContext } from '@playwright/test'
import { CLAVE_DEMO, capturar, vigilarErrores } from './support'

// Salida Araucano (A01, archivo 1) del tenant sintetico INST-SINT-A. El formato es el del backend
// (PROVISIONAL-V0): separador "|", sin encabezado, 8 campos por registro. Se siembra la fuente sintetica
// del periodo por API (idempotente; la siembra exige araucano.sintetico.habilitado en el stack demo).

type Cookies = Awaited<ReturnType<BrowserContext['cookies']>>
const ANIO = 2027
const PERIODO = '2027-1'
const CAMPOS = 8

// Login por API una vez por worker (el backend limita 20 logins por usuario / 15 min).
async function sesionApi(usuario: string, baseURL: string | undefined) {
  const contexto = await apiRequest.newContext({ baseURL })
  const csrf = await contexto.get('/api/demo/v1/acceso/csrf')
  if (!csrf.ok()) throw new Error(`csrf HTTP ${csrf.status()}`)
  const token = (await csrf.json()) as { nombreCabecera: string; token: string }
  const login = await contexto.post('/api/demo/v1/acceso/sesiones', {
    headers: { 'Content-Type': 'application/json', [token.nombreCabecera]: token.token },
    data: { usuario, clave: CLAVE_DEMO },
  })
  if (!login.ok()) throw new Error(`login ${usuario} HTTP ${login.status()}`)
  return { contexto, token }
}

test.describe('araucano: exporta y descarga el archivo 1 (formato del backend)', () => {
  let cookies: Cookies = []

  test.beforeAll(async ({}, testInfo) => {
    const { contexto, token } = await sesionApi('admin.a', testInfo.project.use.baseURL)
    try {
      const siembra = await contexto.post(`/api/demo/v1/araucano/fuente-sintetica/${ANIO}`, {
        headers: { [token.nombreCabecera]: token.token },
      })
      expect(siembra.status(), 'siembra de fuente sintetica').toBeLessThan(300)
      cookies = (await contexto.storageState()).cookies
    } finally {
      await contexto.dispose()
    }
  })

  test.beforeEach(async ({ context }) => {
    await context.addCookies(cookies)
  })

  test('genera, valida y descarga sin error de encabezado', async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    await page.goto('/admin/araucano')
    await expect(page.getByRole('heading', { level: 1, name: 'Salida Araucano' })).toBeVisible()
    await expect(page.getByText(/Layout PROVISIONAL-V0/).first()).toBeVisible()
    await page.getByRole('button', { name: 'Generar salida' }).click()
    await expect(page.getByText(/^Salida válida:/)).toBeVisible()
    await expect(page.getByText('Salida con errores')).toHaveCount(0)

    const [descarga] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: 'Descargar archivo 1 (.txt)' }).click(),
    ])
    expect(descarga.suggestedFilename()).toBe(`araucano-${PERIODO}-archivo1.txt`)
    const ruta = await descarga.path()
    expect(ruta, 'descarga completada').toBeTruthy()
    const texto = await readFile(ruta!, 'utf8')
    const lineas = texto.split(/\r?\n/).filter((l) => l.length > 0)
    expect(lineas.length).toBeGreaterThan(0)
    // Sin fila de encabezado: la primera linea ya es un registro con clave ALU-NNNNNN.
    expect(lineas[0]).toMatch(/^ALU-\d{6}\|/)
    for (const linea of lineas) expect(linea.split('|')).toHaveLength(CAMPOS)
    await capturar(page, testInfo, 'araucano-descarga')
    expect(errores).toEqual([])
  })
})
