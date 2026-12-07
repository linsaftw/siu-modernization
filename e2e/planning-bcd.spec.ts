import { expect, test, type Locator, type Page } from '@playwright/test'
import { archivoSesion, axeWcag22Aa, sinDesbordeHorizontal, vigilarErrores } from './support'

// B3-U01: rutas reales de frontend/src/App.tsx (/planning, /knowledge, /admin/fabrica).
// Las rutas /planificacion, /conocimiento y /pipeline NO existen: el fallback SPA devolvía 200 con
// <h1>Página no encontrada</h1> y las pruebas pasaban en falso. Ya no hay "baseline rojo esperado":
// el h1 real se asevera antes de axe. Los GAP son ausencias reales de UI y fallan a propósito con
// un mensaje accionable; no se marcan skip ni se weaken.
//
// Las tres pantallas requieren sesión; ADMIN puede verlas todas (ver RequiereSesion en App.tsx).
test.use({ storageState: archivoSesion('admin') })

type Capacidad =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'selector'; selector: string }

interface Especificacion {
  ruta: string
  titulo: string
  capacidades: Capacidad[]
  gaps: { texto: string; accion: string }[]
  preparar?: (pagina: Page) => Promise<void>
}

function localizar(pagina: Page, capacidad: Capacidad): Locator {
  return capacidad.tipo === 'texto'
    ? pagina.getByText(capacidad.texto, { exact: false }).first()
    : pagina.locator(capacidad.selector).first()
}

const text = (valor: string): Capacidad => ({ tipo: 'texto', texto: valor })
const selector = (valor: string): Capacidad => ({ tipo: 'selector', selector: valor })

// Panel técnico de la fábrica: en cualquier estado carga muestra status o alert (o el informe).
const PANEL_FABRICA: Capacidad[] = [selector('[role="status"], [role="alert"]')]

const ESPECIFICACIONES: Record<string, Especificacion> = {
  B01: {
    ruta: '/planning',
    titulo: 'Planificacion',
    preparar: async (pagina) => {
      await pagina.locator('input[type="file"]').setInputFiles({
        name: 'cohorte-e2e.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('cohorte,estudiante,retenido\n2027,e2e-1,\n2027,e2e-2,\n'),
      })
    },
    capacidades: [
      text('Cohorte: importar CSV y retencion'),
      selector('input[type="file"]'),
      text('queda en estado desconocido'),
      text('UNKNOWN (sin datos)'),
      text('Desconocidos'),
      text('CSV importado'),
    ],
    gaps: [
      { texto: 'Detección de duplicados en CSV', accion: 'detectar y mostrar filas duplicadas al importar la cohorte' },
      { texto: 'Fecha as-of de la medición', accion: 'exponer la fecha as-of usada para calcular la retención' },
    ],
  },
  B02: {
    ruta: '/planning',
    titulo: 'Planificacion',
    capacidades: [
      text('Linaje de metricas'),
      text('Origen y regla de cada metrica'),
      text('Retencion de cohorte'),
      text('Exportar informe en CSV'),
    ],
    gaps: [
      { texto: 'Fuente stale', accion: 'marcar en la UI cuando la fuente de un indicador está desactualizada' },
      { texto: 'Supresión k<5 en exportación', accion: 'mostrar la regla de supresión k<5 aplicada al export' },
      { texto: 'Filtros de indicadores', accion: 'exponer filtros de indicadores en la pantalla de planificación' },
    ],
  },
  B03: {
    ruta: '/planning',
    titulo: 'Planificacion',
    capacidades: [
      text('Informe: revision y aprobacion'),
      text('Codigo'),
      text('Titulo'),
      text('Crear informe'),
    ],
    gaps: [
      { texto: 'RBAC por rol en la revisión', accion: 'mostrar quién puede revisar según su rol' },
      { texto: 'Aislamiento por tenant en la revisión', accion: 'mostrar el tenant del informe y su comprobación de aislamiento' },
      { texto: 'Escape XSS verificado', accion: 'exponer evidencia visible de que el contenido del informe se escapa' },
    ],
  },
  B04: {
    ruta: '/planning',
    titulo: 'Planificacion',
    capacidades: [
      text('Informe: revision y aprobacion'),
      text('Crear informe'),
      text('Exportar informe en CSV'),
    ],
    gaps: [
      { texto: 'ETag de exportación', accion: 'mostrar el ETag del informe exportado' },
      { texto: 'Hash de exportación', accion: 'mostrar el hash del CSV exportado' },
    ],
  },
  B05: {
    ruta: '/planning',
    titulo: 'Planificacion',
    preparar: async (pagina) => {
      await pagina.getByLabel('Minutos linea base').fill('10')
      await pagina.getByLabel('Minutos reales').fill('20')
      await pagina.getByLabel('Minutos de retrabajo').fill('0')
      await pagina.getByRole('button', { name: 'Calcular', exact: true }).click()
    },
    capacidades: [
      text('Medicion de tiempo neto'),
      text('Tiempo neto'),
      text('Ahorro'),
      text('-10 min'),
      text('Guardar medicion'),
    ],
    gaps: [
      { texto: 'Modo asistido de medición', accion: 'ofrecer selector entre medición manual y asistida' },
    ],
  },
  B06: {
    ruta: '/planning',
    titulo: 'Planificacion',
    capacidades: [
      text('PDI UNTREF: objetivos configurables'),
      text('No hay objetivos cargados.'),
      text('Agregar objetivo'),
      text('Meta (opcional)'),
    ],
    gaps: [
      { texto: 'Fuente del objetivo PDI', accion: 'mostrar la fuente de cada objetivo del PDI' },
      { texto: 'Estado de la meta PDI', accion: 'mostrar el estado de cumplimiento de cada meta' },
    ],
  },
  C01: {
    ruta: '/knowledge',
    titulo: 'Conocimiento académico',
    capacidades: [
      text('Biblioteca de fuentes'),
      text('El DOI se canonicaliza en el servidor.'),
      text('DOI'),
      text('Licencia'),
      text('Retractación'),
    ],
    gaps: [],
  },
  C02: {
    ruta: '/knowledge',
    titulo: 'Conocimiento académico',
    capacidades: [
      text('Solo el rol OWNER del scope puede ingerir fuentes.'),
      text('Agregar al lote'),
      text('Filtrar biblioteca'),
    ],
    gaps: [
      { texto: 'Edición común compartida', accion: 'exponer la edición compartida de fuentes entre miembros del scope' },
      { texto: 'Deduplicación de fuentes', accion: 'mostrar las fuentes descartadas como duplicadas en la biblioteca' },
    ],
  },
  C03: {
    ruta: '/knowledge',
    titulo: 'Conocimiento académico',
    capacidades: [
      text('Scope de trabajo'),
      text('INSTITUTION'),
      text('Identificador del scope'),
      text('Preguntar con citas'),
    ],
    gaps: [
      { texto: 'Historial de threads', accion: 'mostrar los hilos de conversación con sus citas' },
      { texto: 'Verificación de fuga cross-tenant', accion: 'exponer evidencia visible del aislamiento entre tenants' },
    ],
  },
  C04: {
    ruta: '/knowledge',
    titulo: 'Conocimiento académico',
    capacidades: [
      text('La respuesta solo incluye afirmaciones con cita.'),
      text('Si no hay evidencia, el sistema se abstiene.'),
      text('Buscar fuentes'),
      text('Preguntar con citas'),
    ],
    gaps: [
      { texto: 'Citas resolubles con enlace a la fuente', accion: 'convertir cada cita en un enlace resoluble a su fuente autorizada' },
    ],
  },
  C05: {
    ruta: '/knowledge',
    titulo: 'Conocimiento académico',
    capacidades: [
      text('Aportes y cola de revisión'),
      text('Requiere rol CONTRIBUTOR.'),
      text('El revisor debe ser otro miembro que el autor.'),
      text('Texto del aporte'),
      text('Enviar aporte'),
    ],
    gaps: [
      { texto: 'Vista previa de PII', accion: 'mostrar una vista previa con los datos personales detectados antes de enviar' },
    ],
  },
  C06: {
    ruta: '/knowledge',
    titulo: 'Conocimiento académico',
    capacidades: [
      text('Cuotas'),
      selector('[role="meter"]'),
      text('Llamadas usadas en la sesión'),
    ],
    gaps: [
      { texto: 'Cancelación de cuota', accion: 'permitir cancelar una solicitud que consuma cuota' },
      { texto: 'Borrado de aportes', accion: 'permitir borrar los aportes de la sesión desde la UI' },
    ],
  },
  D01: {
    ruta: '/admin/fabrica',
    titulo: 'Fabrica de ingenieria (panel tecnico)',
    capacidades: PANEL_FABRICA,
    gaps: [
      { texto: 'DAG de ejecución', accion: 'dibujar el DAG de pasos de la fábrica en el panel' },
      { texto: 'Dry-run', accion: 'ofrecer una ejecución de prueba (dry-run) desde el panel' },
    ],
  },
  D02: {
    ruta: '/admin/fabrica',
    titulo: 'Fabrica de ingenieria (panel tecnico)',
    capacidades: PANEL_FABRICA,
    gaps: [
      { texto: 'Baseline rojo/verde con evidencia', accion: 'mostrar el semáforo de la baseline con su evidencia verificable' },
    ],
  },
  D03: {
    ruta: '/admin/fabrica',
    titulo: 'Fabrica de ingenieria (panel tecnico)',
    capacidades: PANEL_FABRICA,
    gaps: [
      { texto: 'Control de presupuesto', accion: 'mostrar el presupuesto consumido y su límite' },
      { texto: 'Cancelación de ejecución', accion: 'permitir cancelar una ejecución de la fábrica desde el panel' },
    ],
  },
  D04: {
    ruta: '/admin/fabrica',
    titulo: 'Fabrica de ingenieria (panel tecnico)',
    capacidades: PANEL_FABRICA,
    gaps: [
      { texto: 'Gestión de secretos', accion: 'exponer el estado de los secretos sin revelarlos' },
      { texto: 'Protección contra inyección', accion: 'mostrar evidencia de los controles contra inyección' },
      { texto: 'Aislamiento sandbox', accion: 'mostrar el estado del sandbox de ejecución' },
    ],
  },
  D05: {
    ruta: '/admin/fabrica',
    titulo: 'Fabrica de ingenieria (panel tecnico)',
    capacidades: PANEL_FABRICA,
    gaps: [
      { texto: 'Revisión con SHA', accion: 'mostrar el SHA revisado de cada artefacto' },
      { texto: 'SBOM', accion: 'publicar el SBOM del artefacto en el panel' },
      { texto: 'Licencias del artefacto', accion: 'listar las licencias del artefacto' },
    ],
  },
  D06: {
    ruta: '/admin/fabrica',
    titulo: 'Fabrica de ingenieria (panel tecnico)',
    capacidades: PANEL_FABRICA,
    gaps: [],
  },
}

for (const [id, espec] of Object.entries(ESPECIFICACIONES)) {
  test(`${id}: ${espec.ruta} con h1 real, axe WCAG 2.2 AA, desborde y errores`, async ({ page }) => {
    const errores = vigilarErrores(page)
    const respuesta = await page.goto(espec.ruta)
    expect(respuesta?.ok(), `${id} ${espec.ruta} debe responder 2xx`).toBeTruthy()

    // La página 404 del fallback SPA también responde 200: el h1 es la comprobación de integridad.
    const titular = page.getByRole('heading', { level: 1, name: espec.titulo, exact: true })
    await expect(titular, `${id}: ${espec.ruta} debe mostrar el h1 "${espec.titulo}"`).toHaveCount(1)
    await expect(titular, `${id}: h1 de la pantalla real`).toBeVisible()
    for (const prohibido of ['Página no encontrada', 'Acceso no permitido', 'Cargando sesión…']) {
      await expect(page.getByText(prohibido, { exact: false }), `${id}: no debe aparecer "${prohibido}"`).toHaveCount(0)
    }

    await expect(page.locator('main').first(), `${id}: main de la pantalla real`).toBeVisible()
    await sinDesbordeHorizontal(page)
    const resultado = await axeWcag22Aa(page)
    expect(resultado.violations, `${id} violaciones axe`).toEqual([])
    expect(errores, `${id} errores de consola`).toEqual([])

    if (espec.preparar) await espec.preparar(page)
    for (const capacidad of espec.capacidades) {
      const descripcion = capacidad.tipo === 'texto' ? capacidad.texto : capacidad.selector
      await expect(localizar(page, capacidad), `${id}: capacidad real faltante "${descripcion}" en ${espec.ruta}`).toBeVisible()
    }
    // Ausencias reales de UI: fallan con instrucción concreta; nunca se omiten ni se disfrazan.
    for (const gap of espec.gaps) {
      await expect(
        page.getByText(gap.texto, { exact: false }).first(),
        `${id}: GAP real en ${espec.ruta}: falta "${gap.texto}". Hay que ${gap.accion}.`,
      ).toBeVisible()
    }
  })
}
