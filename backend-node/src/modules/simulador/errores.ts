/**
 * Errores del simulador (port de SimuladorNoEncontradoException, SimuladorManejadorErrores y los
 * errores de Spring que el controlador Java deja pasar). Respuesta RFC 9457 application/problem+json
 * con type about:blank, title (frase del status), status, detail y campos[] en validacion.
 */

export const CONTENT_TYPE_PROBLEM = 'application/problem+json';

const FRASES: Readonly<Record<number, string>> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  404: 'Not Found',
  409: 'Conflict',
  500: 'Internal Server Error',
};

export interface ProblemaSimulador {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly campos?: readonly string[];
}

export class SimuladorError extends Error {
  readonly estado: number;
  readonly campos: readonly string[] | undefined;

  constructor(estado: number, mensaje: string, campos?: readonly string[]) {
    super(mensaje);
    this.name = 'SimuladorError';
    this.estado = estado;
    this.campos = campos;
  }
}

/** Equivalente a SimuladorNoEncontradoException: 404 con el mismo texto que Java. */
export function noEncontrado(recurso: string, id: string): SimuladorError {
  return new SimuladorError(404, `${recurso} no encontrado: ${id}`);
}

/** Equivalente a IllegalArgumentException: 400 con el mensaje de la regla. */
export function reglaInvalida(mensaje: string): SimuladorError {
  return new SimuladorError(400, mensaje);
}

/** Equivalente a MethodArgumentNotValidException / cuerpo ilegible: 400 con campos. */
export function validacion(campos: readonly string[]): SimuladorError {
  return new SimuladorError(400, 'La solicitud no cumple las validaciones.', [...new Set(campos)]);
}

/** 400 por cuerpo ilegible o parametro de ruta/query con tipo invalido. */
export function solicitudInvalida(): SimuladorError {
  return new SimuladorError(400, 'La solicitud no se pudo leer o contiene un parametro invalido.');
}

/** 409 por violacion de integridad (SQLSTATE clase 23), como DataIntegrityViolationException. */
export function conflicto(): SimuladorError {
  return new SimuladorError(409,
    'el registro entra en conflicto con uno existente o con una regla de integridad');
}

/** 401 sin sesion: la plataforma exige autenticacion en /api/demo/v1. */
export function noAutenticado(): SimuladorError {
  return new SimuladorError(401, 'Se requiere sesion autenticada.');
}

export function problemaDe(error: SimuladorError): ProblemaSimulador {
  const base = {
    type: 'about:blank',
    title: FRASES[error.estado] ?? 'Error',
    status: error.estado,
    detail: error.message,
  };
  return error.campos === undefined ? base : { ...base, campos: error.campos };
}

/** 500 generico, sin detalle interno (como el handler por defecto de Spring). */
export function problemaInterno(): ProblemaSimulador {
  return {
    type: 'about:blank',
    title: FRASES[500] ?? 'Internal Server Error',
    status: 500,
    detail: 'An unexpected error occurred',
  };
}
