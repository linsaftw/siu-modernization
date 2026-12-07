/** Decision de arranque ante un error de configuracion, sin repetir efectos. */

import { createHash } from 'node:crypto';
import {
  crearEstadoInicial,
  transicion,
  type EstadoInstalacion,
  type RegistroInstalacion,
} from './estado.js';
import type { StoreInstalacion } from './store.js';

/** Espejo de las variables leidas por platform/config. Solo nombres, nunca valores. */
export const VARIABLES_CONFIG = [
  'NODE_ENV',
  'HOST',
  'PORT',
  'LOG_LEVEL',
  'BODY_LIMIT_BYTES',
  'SHUTDOWN_TIMEOUT_MS',
  'DATABASE_URL',
  'DB_POOL_MAX',
  'DB_IDLE_TIMEOUT_MS',
  'DB_CONNECTION_TIMEOUT_MS',
  'DB_STATEMENT_TIMEOUT_MS',
] as const;

export interface ResultadoFalloConfig {
  readonly id: string;
  readonly estado: EstadoInstalacion;
  readonly mensaje: string;
  readonly registro: RegistroInstalacion;
  /** El mismo error ya estaba persistido: no se reintenta ni se reescribe. */
  readonly repetido: boolean;
  readonly escrito: boolean;
}

/** ID estable y sin secretos: depende solo de los motivos, no de los valores. */
export function idErrorConfig(issues: readonly string[]): string {
  const resumen = createHash('sha256').update(issues.join('\n'), 'utf8').digest('hex').slice(0, 12);
  return `CFG-${resumen}`;
}

export function variablesDeIssues(issues: readonly string[]): readonly string[] {
  const encontradas = new Set<string>();
  for (const issue of issues) {
    for (const nombre of VARIABLES_CONFIG) {
      if (issue.includes(nombre)) encontradas.add(nombre);
    }
  }
  return [...encontradas].sort();
}

export function clasificarIssues(issues: readonly string[]): {
  readonly estado: 'NEEDS_CONFIG' | 'SECURITY_BLOCKED';
  readonly mensaje: string;
} {
  const faltan = issues.filter((issue) => issue.includes('must have required property'));
  if (faltan.length > 0 && faltan.length === issues.length) {
    return {
      estado: 'NEEDS_CONFIG',
      mensaje: 'Faltan variables de entorno obligatorias. Definalas en el entorno del servicio y reinicie; no se abrio la base de datos.',
    };
  }
  return {
    estado: 'SECURITY_BLOCKED',
    mensaje: 'La configuracion fue rechazada antes de crear el pool. Revise los nombres de variables listados y corrija sus valores sin imprimirlos.',
  };
}

/**
 * Registra un fallo de configuracion. Con el mismo ID no vuelve a escribir ni
 * a incrementar intentos: evita el restart-loop con `restart: unless-stopped`.
 */
export async function registrarFalloConfig(
  issues: readonly string[],
  deps: { readonly store: StoreInstalacion; readonly ahora?: () => string },
): Promise<ResultadoFalloConfig> {
  const id = idErrorConfig(issues);
  const variables = variablesDeIssues(issues);
  const { estado, mensaje } = clasificarIssues(issues);
  const anterior = await deps.store.leer();

  if (anterior !== null && anterior.id === id) {
    return {
      id,
      estado: anterior.estado,
      mensaje: anterior.mensaje ?? mensaje,
      registro: anterior,
      repetido: true,
      escrito: false,
    };
  }

  const base = anterior ?? crearEstadoInicial(deps.ahora);
  const { registro, cambio } = transicion(base, estado, {
    id,
    variables,
    mensaje,
    ...(deps.ahora === undefined ? {} : { ahora: deps.ahora }),
  });
  const escrito = cambio ? (await deps.store.escribir(registro)).escrito : false;
  return { id, estado, mensaje, registro, repetido: false, escrito };
}
