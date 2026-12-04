/**
 * Formato de error JSON de la plataforma Node, alineado con ErroresAcceso del backend Java:
 *   { "codigo": "<estable>", "mensaje": "<texto sin detalles internos>" }
 * y, cuando aplica, cabecera Retry-After. Sin stack traces ni valores de entrada.
 */

export interface ErrorBody {
  readonly codigo: string;
  readonly mensaje: string;
}

export interface ErrorResponse {
  readonly statusCode: number;
  readonly body: ErrorBody;
  readonly headers: Readonly<Record<string, string>>;
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly codigo: string;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    statusCode: number,
    codigo: string,
    mensaje: string,
    options: { retryAfterSeconds?: number } = {},
  ) {
    super(mensaje);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.codigo = codigo;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

const FASTIFY_STATUS_CODES: Readonly<Record<number, { codigo: string; mensaje: string }>> = {
  400: { codigo: 'SOLICITUD_INVALIDA', mensaje: 'Solicitud invalida' },
  401: { codigo: 'NO_AUTENTICADO', mensaje: 'Se requiere autenticacion' },
  403: { codigo: 'PROHIBIDO', mensaje: 'Operacion no permitida' },
  404: { codigo: 'NO_ENCONTRADO', mensaje: 'Recurso no encontrado' },
  405: { codigo: 'METODO_NO_PERMITIDO', mensaje: 'Metodo no permitido' },
  409: { codigo: 'CONFLICTO', mensaje: 'Conflicto con el estado actual' },
  413: { codigo: 'PAYLOAD_DEMASIADO_GRANDE', mensaje: 'Cuerpo de la solicitud demasiado grande' },
  415: { codigo: 'TIPO_NO_SOPORTADO', mensaje: 'Tipo de contenido no soportado' },
  429: { codigo: 'DEMASIADAS_SOLICITUDES', mensaje: 'Demasiadas solicitudes' },
};

const INTERNAL: ErrorBody = { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' };

function statusOf(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const value = (error as { statusCode: unknown }).statusCode;
    return typeof value === 'number' ? value : undefined;
  }
  return undefined;
}

/** Traduce cualquier error (AppError, error de Fastify/validacion o desconocido) a respuesta HTTP. */
export function errorToResponse(error: unknown): ErrorResponse {
  if (error instanceof AppError) {
    const headers: Record<string, string> = {};
    if (error.retryAfterSeconds !== undefined) {
      headers['retry-after'] = String(error.retryAfterSeconds);
    }
    return {
      statusCode: error.statusCode,
      body: { codigo: error.codigo, mensaje: error.message },
      headers,
    };
  }

  const status = statusOf(error);
  if (status !== undefined && status >= 400 && status < 500) {
    const known = FASTIFY_STATUS_CODES[status];
    return {
      statusCode: status,
      body: known ?? { codigo: 'SOLICITUD_INVALIDA', mensaje: 'Solicitud invalida' },
      headers: {},
    };
  }

  return { statusCode: 500, body: INTERNAL, headers: {} };
}

/**
 * Formato RFC 9457 usado hoy por los handlers ProblemDetail de catalogo y notas en Java.
 * Se expone para los modulos que lo necesiten; el formato por defecto es ErrorBody.
 */
export interface ProblemDetailBody {
  readonly type: 'about:blank';
  readonly title: string;
  readonly status: number;
  readonly detail: string;
}

export function toProblemDetail(statusCode: number, title: string, detail: string): ProblemDetailBody {
  return { type: 'about:blank', title, status: statusCode, detail };
}
