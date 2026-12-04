/**
 * Tipos y validacion de entrada de los adaptadores de fuente (port de adaptadores/ConsultaOrigen.java,
 * RegistroOrigen.java y PuertoFuenteOrigen.java). Solo hay adaptadores sinteticos registrados:
 * GUARANI, ARAUCANO, MAPUCHE, PILAGA y KOLLA no tienen conector real (ver docs/swarm/interop-requests.md).
 */
import type { FuenteOrigen, TipoRegistro } from './dominio.js';
import { interopError } from './errores.js';

export interface ConsultaOrigen {
  readonly institucion: string;
  readonly periodo: number;
  readonly cantidad: number;
  readonly semilla: number;
}

export function consultaOrigen(entrada: {
  institucion: string;
  periodo: number;
  cantidad: number;
  semilla: number;
}): ConsultaOrigen {
  if (!/^[0-9]{4,8}$/.test(entrada.institucion)) {
    throw interopError(400, 'entrada_invalida', 'institucion debe tener entre 4 y 8 digitos');
  }
  if (entrada.periodo < 2000 || entrada.periodo > 2100) {
    throw interopError(400, 'entrada_invalida', 'periodo fuera de rango 2000..2100');
  }
  if (entrada.cantidad < 1 || entrada.cantidad > 5000) {
    throw interopError(400, 'entrada_invalida', 'cantidad fuera de rango 1..5000');
  }
  return { institucion: entrada.institucion, periodo: entrada.periodo, cantidad: entrada.cantidad, semilla: entrada.semilla };
}

/** Registro tal como llega de una fuente, antes de validar. Campos como texto para no perder el formato original. */
export interface RegistroOrigen {
  readonly fuente: FuenteOrigen;
  readonly tipo: TipoRegistro;
  readonly linea: number;
  readonly campos: Readonly<Record<string, string>>;
}

export interface PuertoFuenteOrigen {
  fuente(): FuenteOrigen;
  leer(consulta: ConsultaOrigen): RegistroOrigen[];
}
