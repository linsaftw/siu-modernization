// Marca configurable por institucion. Por defecto: "Campus Abierto Demo" (sin logos ni assets de SIU).

export type Capacidad = 'preinscripcion' | 'inscripcion' | 'notas' | 'pagos' | 'tickets' | 'tablero'

export interface EnlacePublico {
  etiqueta: string
  href: string
}

export interface MarcaInstitucion {
  nombre: string
  institucion: string
  pie: string
  enlaces: EnlacePublico[]
  capacidades: Record<Capacidad, boolean>
}

export const CAPACIDADES: readonly Capacidad[] = [
  'preinscripcion',
  'inscripcion',
  'notas',
  'pagos',
  'tickets',
  'tablero',
]

export const MARCA_DEMO: MarcaInstitucion = {
  nombre: 'Campus Abierto Demo',
  institucion: 'Campus Abierto Demo',
  pie: 'Demo con datos sinteticos. No es un sistema oficial.',
  enlaces: [
    { etiqueta: 'Inicio', href: '/' },
    { etiqueta: 'Ingresar', href: '/ingresar' },
  ],
  capacidades: {
    preinscripcion: true,
    inscripcion: true,
    notas: true,
    pagos: true,
    tickets: true,
    tablero: true,
  },
}

// Combina la marca demo con los campos que una institucion sobrescribe. Las capacidades se completan con false.
export function crearMarca(parcial: Partial<Omit<MarcaInstitucion, 'capacidades'>> & {
  capacidades?: Partial<Record<Capacidad, boolean>>
}): MarcaInstitucion {
  const capacidades = { ...MARCA_DEMO.capacidades }
  for (const cap of CAPACIDADES) {
    capacidades[cap] = parcial.capacidades?.[cap] ?? false
  }
  return {
    nombre: parcial.nombre ?? MARCA_DEMO.nombre,
    institucion: parcial.institucion ?? parcial.nombre ?? MARCA_DEMO.institucion,
    pie: parcial.pie ?? MARCA_DEMO.pie,
    enlaces: parcial.enlaces ?? MARCA_DEMO.enlaces,
    capacidades,
  }
}
