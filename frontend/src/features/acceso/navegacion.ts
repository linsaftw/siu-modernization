import { CAPACIDADES, MARCA_DEMO, type Capacidad, type EnlacePublico, type ItemNavegacion, type MarcaInstitucion } from '../../ui'
import { hrefRuta } from './rutas'

// Navegacion publica: se arma desde la marca y las capacidades activas. Sin capacidad no hay enlace.
const RUTA_PUBLICA: Partial<Record<Capacidad, { etiqueta: string; ruta: string }>> = {
  preinscripcion: { etiqueta: 'Preinscripción', ruta: '/preinscripcion' },
  inscripcion: { etiqueta: 'Inscripción a materias', ruta: '/inscripcion' },
  notas: { etiqueta: 'Mis notas', ruta: '/notas' },
}

export function enlacesPublicos(marca: MarcaInstitucion = MARCA_DEMO): EnlacePublico[] {
  const capacidades = CAPACIDADES.filter((c) => marca.capacidades[c] && RUTA_PUBLICA[c])
  const modulos = capacidades.map((c) => {
    const { etiqueta, ruta } = RUTA_PUBLICA[c]!
    return { etiqueta, href: ruta }
  })
  return [...marca.enlaces.slice(0, 1), ...modulos, ...marca.enlaces.slice(1)]
}

export interface ItemTrabajo extends ItemNavegacion {
  roles: readonly string[]
  capacidad?: Capacidad
}

// Navegacion de workspace: cada item se muestra solo a los roles que lo usan.
export const ITEMS_TRABAJO: readonly ItemTrabajo[] = [
  { id: '/docente/oferta', etiqueta: 'Mi oferta docente', href: '/docente/oferta', roles: ['DOCENTE', 'ADMIN'] },
  {
    id: '/docente/comisiones/c1/acta',
    etiqueta: 'Acta de calificaciones',
    href: '/docente/comisiones/c1/acta',
    roles: ['DOCENTE', 'ADMIN'],
  },
  {
    id: '/admin/tablero',
    etiqueta: 'Tablero de gestión',
    href: '/admin/tablero',
    roles: ['ANALISTA', 'ADMIN'],
    capacidad: 'tablero',
  },
  { id: '/admin/simulador', etiqueta: 'Simulador de oferta', href: '/admin/simulador', roles: ['ADMIN'] },
  { id: '/admin/araucano', etiqueta: 'Salida Araucano', href: '/admin/araucano', roles: ['ADMIN'] },
  { id: '/admin/pagos', etiqueta: 'Pagos y conciliación', href: '/admin/pagos', roles: ['ADMIN'], capacidad: 'pagos' },
  { id: '/interop', etiqueta: 'Interoperabilidad', href: '/interop', roles: ['ANALISTA', 'ADMIN'] },
]

export function itemsPorRol(rol: string, marca: MarcaInstitucion = MARCA_DEMO): ItemNavegacion[] {
  return ITEMS_TRABAJO.filter(
    (item) => item.roles.includes(rol) && (!item.capacidad || marca.capacidades[item.capacidad]),
  ).map(({ id, etiqueta, href }) => ({ id, etiqueta, href }))
}

// Enlaces publicos con la base de despliegue ya aplicada (href listo para usar).
export function navegacionPublica(base: string, marca: MarcaInstitucion = MARCA_DEMO): EnlacePublico[] {
  return enlacesPublicos(marca).map((e) => ({ ...e, href: hrefRuta(e.href, base) }))
}
