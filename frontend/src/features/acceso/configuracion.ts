import { MARCA_DEMO, type Capacidad, type MarcaInstitucion } from '../../ui'

// Ingreso con proveedor externo (SSO) configurable por marca. Es solo una puerta de inicio:
// no hay SAML real en el demo. El proveedor se muestra únicamente si la marca lo declara.
export interface ProveedorSso {
  id: string
  etiqueta: string
  // Ruta lógica donde arranca el flujo del proveedor (sin base path).
  inicio: string
}

export interface ConfiguracionAcceso {
  proveedoresSso: ProveedorSso[]
  // Ruta lógica de recuperación de acceso.
  rutaRecuperacion: string
}

const CONFIGURACION_DEFECTO: ConfiguracionAcceso = {
  proveedoresSso: [],
  rutaRecuperacion: '/recuperar-acceso',
}

// Clave: nombre institucional de la marca (MarcaInstitucion.institucion).
const CONFIGURACION_POR_INSTITUCION: Record<string, Partial<ConfiguracionAcceso>> = {
  // Ejemplo sintetico, desactivado en el demo: { proveedoresSso: [{ id: 'cuenta-institucional', etiqueta: 'cuenta institucional', inicio: '/sso/cuenta-institucional' }] }
}

export function configuracionAcceso(marca: MarcaInstitucion = MARCA_DEMO): ConfiguracionAcceso {
  const sobre = CONFIGURACION_POR_INSTITUCION[marca.institucion] ?? {}
  return {
    proveedoresSso: sobre.proveedoresSso ?? CONFIGURACION_DEFECTO.proveedoresSso,
    rutaRecuperacion: sobre.rutaRecuperacion ?? CONFIGURACION_DEFECTO.rutaRecuperacion,
  }
}

export function puedeUsar(marca: MarcaInstitucion, capacidad: Capacidad): boolean {
  return marca.capacidades[capacidad] === true
}
