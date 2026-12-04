import { expect, test } from '@playwright/test'
import { axeWcag22Aa, sinDesbordeHorizontal, vigilarErrores } from './support'

// QA independiente (slot 47): especificaciones B01-B06, C01-C06, D01-D06 con axe a 360/768/1440
// (los proyectos movil-360, tablet-768 y escritorio-1440 de playwright.config.ts).
// Rutas PROVISIONALES: el slot 37 (frontend-planning) fija las rutas reales. Hasta entonces
// estas pruebas son baseline ROJO esperado; no se marcan skip.

const RUTA_BASE = '/planificacion'

const ESPECIFICACIONES: Record<string, { ruta: string; debe: string }> = {
  'B01': { ruta: `${RUTA_BASE}/import`, debe: 'calculo, duplicados, UNKNOWN y fecha as-of visibles' },
  'B02': { ruta: `${RUTA_BASE}/indicadores`, debe: 'reproducibilidad, fuente stale, supresion k<5 en export y filtros' },
  'B03': { ruta: `${RUTA_BASE}/revision`, debe: 'RBAC, tenant, XSS escapado, author!=reviewer' },
  'B04': { ruta: `${RUTA_BASE}/informes`, debe: 'estados, revision, ETag y hash de export' },
  'B05': { ruta: `${RUTA_BASE}/medicion`, debe: 'tiempo manual vs asistido, ahorro negativo visible' },
  'B06': { ruta: `${RUTA_BASE}/tablero`, debe: 'tablero PDI metas/estado/fuente completo' },
  'C01': { ruta: '/conocimiento/fuentes', debe: 'DOI canonico, licencia, retract visibles' },
  'C02': { ruta: '/conocimiento/edicion', debe: 'edicion comun compartida, dedupe' },
  'C03': { ruta: '/conocimiento/chat', debe: 'threads y citas con scope; sin fuga cross-tenant' },
  'C04': { ruta: '/conocimiento/resumen', debe: 'citas resolubles, abstencion si falta texto' },
  'C05': { ruta: '/conocimiento/aportes', debe: 'aporte con preview PII, reviewer distinto' },
  'C06': { ruta: '/conocimiento/cuotas', debe: 'cuotas, cancelacion, borrado' },
  'D01': { ruta: '/pipeline/dag', debe: 'DAG y dry-run' },
  'D02': { ruta: '/pipeline/baseline', debe: 'estado baseline rojo/verde con evidencia' },
  'D03': { ruta: '/pipeline/metricas', debe: 'metricas, duplicados, presupuesto, cancelacion' },
  'D04': { ruta: '/pipeline/seguridad', debe: 'secretos, injection, sandbox' },
  'D05': { ruta: '/pipeline/revision', debe: 'revision, sha, SBOM, licencias' },
  'D06': { ruta: '/pipeline/evidencia', debe: 'panel de evidencia real accesible' },
}

for (const [id, spec] of Object.entries(ESPECIFICACIONES)) {
  test(`${id}: ${spec.debe} con axe WCAG 2.2 AA`, async ({ page }, testInfo) => {
    const errores = vigilarErrores(page)
    const respuesta = await page.goto(spec.ruta)
    expect(respuesta?.ok(), `${id} ${spec.ruta} debe responder 2xx`).toBeTruthy()
    await expect(page.locator('main')).toBeVisible()
    await sinDesbordeHorizontal(page)
    const resultado = await axeWcag22Aa(page)
    expect(resultado.violations, `${id} violaciones axe`).toEqual([])
    expect(errores, `${id} errores de consola`).toEqual([])
    void testInfo
  })
}
