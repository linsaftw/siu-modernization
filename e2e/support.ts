import path from 'node:path'
import { expect, request as apiRequest, type APIRequestContext, type Page, type TestInfo } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Utilidades compartidas por las suites e2e. Datos 100% sintéticos del demo.

const API = '/api/demo/v1'

export const CLAVE_DEMO = process.env.E2E_CLAVE ?? 'Clave-Sintetica-2027!'
export const CUENTA = {
  docente: 'docente.a',
  admin: 'admin.a',
  alumno: 'alumno.a',
} as const

// Cada viewport tiene su propia cuenta de alumno (seed SemillaAccesoDemo): los flujos que mutan datos
// (preinscripcion, inscripcion) corren en paralelo sin chocar ni necesitar skips.
const CUENTA_ALUMNO_POR_PROYECTO: Record<string, string> = {
  'movil-360': 'alumno.a.movil360',
  'tablet-768': 'alumno.a.tablet768',
  'escritorio-1440': 'alumno.a',
}

export function cuentaAlumnoPara(testInfo: TestInfo): string {
  return CUENTA_ALUMNO_POR_PROYECTO[testInfo.project.name] ?? CUENTA.alumno
}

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

async function postConCsrf(ctx: APIRequestContext, ruta: string, data: unknown) {
  const csrf = await ctx.get(`${API}/acceso/csrf`)
  if (!csrf.ok()) throw new Error(`csrf HTTP ${csrf.status()}`)
  const token = (await csrf.json()) as { nombreCabecera: string; token: string }
  return ctx.post(`${API}${ruta}`, { headers: { [token.nombreCabecera]: token.token }, data })
}

// Las comisiones tienen id numérico (catalogo_comision.id): "c1" no existe. Devuelve una comisión real
// del docente sintético y crea escala y acta por API si todavía no hay acta (seed 2027 no las carga).
export async function prepararActaDemo(baseURL: string | undefined): Promise<string> {
  const docente = await apiRequest.newContext({ baseURL, storageState: archivoSesion('docente') })
  const admin = await apiRequest.newContext({ baseURL, storageState: archivoSesion('admin') })
  try {
    const oferta = await docente.get(`${API}/catalogo/docentes/me/comisiones`)
    if (!oferta.ok()) throw new Error(`oferta docente HTTP ${oferta.status()}`)
    const { comisiones } = (await oferta.json()) as { comisiones: { id: string }[] }
    const comisionId = comisiones[0]?.id
    if (!comisionId) throw new Error(`${CUENTA.docente} no tiene comisiones (seed 2027)`)

    const existente = await docente.get(`${API}/notas/comisiones/${encodeURIComponent(comisionId)}/acta`)
    if (existente.ok()) return comisionId

    const NOMBRE_ESCALA = 'Escala e2e sintetica'
    // Idempotente ante workers concurrentes: reusar la escala si ya existe (409 o listado).
    const buscar = async (): Promise<string | undefined> => {
      const lista = await admin.get(`${API}/notas/escalas`)
      if (!lista.ok()) return undefined
      return ((await lista.json()) as { id: string; nombre: string }[]).find((e) => e.nombre === NOMBRE_ESCALA)?.id
    }
    let escalaId = await buscar()
    if (!escalaId) {
      const escala = await postConCsrf(admin, '/notas/escalas', {
        nombre: NOMBRE_ESCALA,
        minimo: 0,
        maximo: 10,
        decimales: 2,
        notaAprobacion: 6,
      })
      if (escala.ok()) escalaId = ((await escala.json()) as { id: string }).id
      else escalaId = await buscar()
      if (!escalaId) throw new Error(`crear escala HTTP ${escala.status()}`)
    }

    const acta = await postConCsrf(docente, '/notas/actas', {
      comisionId,
      periodo: 'E2E-2027',
      escalaId,
      inscripcionIds: ['e2e-insc-001', 'e2e-insc-002', 'e2e-insc-003'],
    })
    // 409: otro worker creo el acta primero; se verifica que exista.
    if (!acta.ok() && !(acta.status() === 409 && (await docente.get(`${API}/notas/comisiones/${encodeURIComponent(comisionId)}/acta`)).ok())) {
      throw new Error(`crear acta HTTP ${acta.status()}`)
    }
    return comisionId
  } finally {
    await docente.dispose()
    await admin.dispose()
  }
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
