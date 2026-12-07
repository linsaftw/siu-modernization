/**
 * Maquina de estados persistida de la instalacion (mandato B3 7).
 * Funcion pura: ninguna transicion ejecuta efectos por si misma. El llamador
 * decide que efecto ejecutar usando el campo `efecto` del resultado.
 */

export const ESTADOS_INSTALACION = [
  'BOOTSTRAP',
  'NEEDS_CONFIG',
  'CHECKING',
  'READY_TO_INSTALL',
  'READY_TO_UPGRADE',
  'APPLYING',
  'READY',
  'RECOVERABLE_ERROR',
  'INCOMPATIBLE',
  'SECURITY_BLOCKED',
] as const;

export type EstadoInstalacion = (typeof ESTADOS_INSTALACION)[number];

export interface RegistroInstalacion {
  readonly estado: EstadoInstalacion;
  /** ID estable del ultimo error o evento; nunca un mensaje libre. */
  readonly id: string | null;
  /** SHA del artefacto instalado, cuando se conoce. */
  readonly sha: string | null;
  readonly timestamp: string;
  readonly intentos: number;
  readonly checkpoint: string | null;
  /** Solo nombres de variables de entorno; jamas sus valores. */
  readonly variables: readonly string[];
  readonly mensaje: string | null;
}

export interface OpcionesTransicion {
  readonly id?: string | null;
  readonly sha?: string | null;
  readonly checkpoint?: string | null;
  readonly variables?: readonly string[];
  readonly mensaje?: string | null;
  readonly ahora?: () => string;
}

export interface ResultadoTransicion {
  readonly registro: RegistroInstalacion;
  /** true cuando el estado cambio y debe persistirse. */
  readonly cambio: boolean;
  /** true solo en la primera aplicacion de un checkpoint. */
  readonly efecto: boolean;
}

export class TransicionInvalidaError extends Error {
  readonly id = 'ESTADO_TRANSICION_INVALIDA';

  constructor(desde: EstadoInstalacion, hasta: EstadoInstalacion) {
    super(`Transicion de instalacion no permitida: ${desde} -> ${hasta}`);
    this.name = 'TransicionInvalidaError';
  }
}

const TRANSICIONES: Readonly<Record<EstadoInstalacion, readonly EstadoInstalacion[]>> = {
  BOOTSTRAP: ['NEEDS_CONFIG', 'CHECKING', 'RECOVERABLE_ERROR', 'INCOMPATIBLE', 'SECURITY_BLOCKED'],
  NEEDS_CONFIG: ['NEEDS_CONFIG', 'CHECKING', 'RECOVERABLE_ERROR', 'INCOMPATIBLE', 'SECURITY_BLOCKED'],
  CHECKING: ['CHECKING', 'READY_TO_INSTALL', 'READY_TO_UPGRADE', 'NEEDS_CONFIG', 'RECOVERABLE_ERROR', 'INCOMPATIBLE', 'SECURITY_BLOCKED'],
  READY_TO_INSTALL: ['READY_TO_INSTALL', 'APPLYING', 'CHECKING', 'NEEDS_CONFIG', 'RECOVERABLE_ERROR', 'INCOMPATIBLE', 'SECURITY_BLOCKED'],
  READY_TO_UPGRADE: ['READY_TO_UPGRADE', 'APPLYING', 'CHECKING', 'NEEDS_CONFIG', 'RECOVERABLE_ERROR', 'INCOMPATIBLE', 'SECURITY_BLOCKED'],
  APPLYING: ['APPLYING', 'READY', 'RECOVERABLE_ERROR', 'INCOMPATIBLE', 'SECURITY_BLOCKED'],
  READY: ['READY', 'CHECKING', 'NEEDS_CONFIG', 'RECOVERABLE_ERROR', 'SECURITY_BLOCKED'],
  RECOVERABLE_ERROR: ['RECOVERABLE_ERROR', 'CHECKING', 'NEEDS_CONFIG', 'SECURITY_BLOCKED', 'INCOMPATIBLE'],
  INCOMPATIBLE: ['INCOMPATIBLE', 'CHECKING', 'NEEDS_CONFIG', 'SECURITY_BLOCKED'],
  SECURITY_BLOCKED: ['SECURITY_BLOCKED', 'NEEDS_CONFIG', 'CHECKING'],
};

/** Elimina DSN, credenciales y tokens de cualquier mensaje que se vaya a persistir. */
export function sanitizarMensaje(mensaje: string | null): string | null {
  if (mensaje === null) return null;
  return mensaje
    .replace(/\b(?:postgres(?:ql)?):\/\/[^ \t\r\n"']+/gi, '[DSN redactado]')
    .replace(/\b(?:password|passwd|pwd|token|secret|api[_-]?key)\s*=\s*\S+/gi, '[valor redactado]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [valor redactado]')
    .trim();
}

/** Solo nombres de variables validos, sin valores ni duplicados. */
export function normalizarVariables(variables: readonly string[]): readonly string[] {
  const nombres = new Set<string>();
  for (const variable of variables) {
    if (/^[A-Z][A-Z0-9_]*$/.test(variable)) nombres.add(variable);
  }
  return [...nombres].sort();
}

function iguales(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((valor, indice) => valor === b[indice]);
}

export function crearEstadoInicial(ahora: () => string = () => new Date().toISOString()): RegistroInstalacion {
  return {
    estado: 'BOOTSTRAP',
    id: null,
    sha: null,
    timestamp: ahora(),
    intentos: 0,
    checkpoint: null,
    variables: [],
    mensaje: null,
  };
}

/**
 * Transicion validada e idempotente. Repetir la misma transicion (mismo estado,
 * id, sha, checkpoint, variables y mensaje) no cambia el registro ni pide efecto.
 */
export function transicion(
  actual: RegistroInstalacion,
  hasta: EstadoInstalacion,
  opciones: OpcionesTransicion = {},
): ResultadoTransicion {
  if (!TRANSICIONES[actual.estado].includes(hasta)) {
    throw new TransicionInvalidaError(actual.estado, hasta);
  }

  const id = opciones.id ?? actual.id;
  const sha = opciones.sha ?? actual.sha;
  const checkpoint = opciones.checkpoint ?? actual.checkpoint;
  const variables = normalizarVariables(opciones.variables ?? actual.variables);
  const mensaje = sanitizarMensaje(opciones.mensaje ?? actual.mensaje);

  const sinCambio =
    actual.estado === hasta &&
    actual.id === id &&
    actual.sha === sha &&
    actual.checkpoint === checkpoint &&
    iguales([...actual.variables], [...variables]) &&
    actual.mensaje === mensaje;

  if (sinCambio) return { registro: actual, cambio: false, efecto: false };

  const efecto = hasta === 'APPLYING' && checkpoint !== null && actual.checkpoint !== checkpoint;
  const registro: RegistroInstalacion = {
    estado: hasta,
    id,
    sha,
    timestamp: (opciones.ahora ?? (() => new Date().toISOString()))(),
    intentos: actual.intentos + 1,
    checkpoint,
    variables,
    mensaje,
  };
  return { registro, cambio: true, efecto };
}
