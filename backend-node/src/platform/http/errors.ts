/**
 * Formato de error JSON de la plataforma Node, alineado con el oraculo Java por modulo.
 * Regla completa en docs/CONTRACTS.md, seccion "Formato de errores".
 *
 *  - Sin sesion (401): cuerpo vacio y sin Content-Type (Spring Security no escribe cuerpo).
 *  - Modulos con ProblemDetail (notas, catalogo, simulador, inscripcion, preinscripcion, compat):
 *    application/problem+json con status, title, detail, instance (ruta sin query) y codigo si lo hay.
 *    El campo type se omite cuando vale about:blank (como Spring), salvo que el modulo lo fije.
 *  - Resto de modulos (acceso, interop, tablero, tickets, pagos, araucano, ...):
 *    { "codigo": "<estable>", "mensaje": "<texto sin detalles internos>" }.
 * Cabecera Retry-After cuando aplica. Sin stack traces ni valores de entrada.
 */

export interface ErrorBody {
  readonly codigo: string;
  readonly mensaje: string;
}

/** ProblemDetail (RFC 9457) como lo serializa Spring: type solo si no es about:blank. */
export interface ProblemDetailErrorBody {
  readonly type?: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance?: string;
  readonly codigo?: string;
}

/** Cuerpo por defecto de Spring Boot (BasicErrorController): timestamp, status, error, path. */
export interface SpringErrorBody {
  readonly timestamp: string;
  readonly status: number;
  readonly error: string;
  readonly path: string;
}

export interface ErrorResponse {
  readonly statusCode: number;
  /** undefined: sin cuerpo (401 sin sesion, como Spring Security). Fastify envia payload vacio. */
  readonly body?: ErrorBody | ProblemDetailErrorBody | SpringErrorBody;
  readonly headers: Readonly<Record<string, string>>;
}

/** Cuerpo Spring por defecto para rutas inexistentes y validaciones fuera de los modulos ProblemDetail. */
export function cuerpoSpringDefault(status: number, ruta: string): SpringErrorBody {
  return {
    timestamp: new Date().toISOString(),
    status,
    error: REASON_PHRASE[status] ?? 'Error',
    path: ruta,
  };
}

export interface ContextoError {
  /** Ruta sin query, por ejemplo /api/demo/v1/notas/actas/1. Se usa para el modulo y para instance. */
  readonly ruta?: string;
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

const REASON_PHRASE: Readonly<Record<number, string>> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  409: 'Conflict',
  413: 'Payload Too Large',
  415: 'Unsupported Media Type',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
};

const INTERNAL: ErrorBody = { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' };

/** Modulos cuyo oraculo Java responde ProblemDetail (application/problem+json). */
const MODULOS_PROBLEMA: ReadonlySet<string> = new Set([
  'notas',
  'catalogo',
  'simulador',
  'inscripcion',
  'preinscripcion',
  'guarani',
]);

const CT_PROBLEMA = 'application/problem+json; charset=utf-8';

/** Modulo de una ruta: segmento tras /api/demo/vN/ o "guarani" para /guarani/rest/vN/. */
export function moduloDeRuta(ruta: string | undefined): string | undefined {
  if (ruta === undefined) return undefined;
  if (ruta.startsWith('/guarani/rest/')) return 'guarani';
  const m = /^\/api\/demo\/v\d+\/([^/]+)/.exec(ruta);
  return m?.[1];
}

function statusOf(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const value = (error as { statusCode: unknown }).statusCode;
    return typeof value === 'number' ? value : undefined;
  }
  return undefined;
}

function codigoFastify(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const value = (error as { code: unknown }).code;
    return typeof value === 'string' ? value : undefined;
  }
  return undefined;
}

function headersDe(error: AppError): Record<string, string> {
  const headers: Record<string, string> = {};
  if (error.retryAfterSeconds !== undefined) {
    headers['retry-after'] = String(error.retryAfterSeconds);
  }
  return headers;
}

function cuerpoProblema(
  status: number,
  detail: string,
  ctx: ContextoError,
  codigo: string | undefined,
): ProblemDetailErrorBody {
  return {
    title: REASON_PHRASE[status] ?? 'Error',
    status,
    detail,
    ...(ctx.ruta !== undefined ? { instance: ctx.ruta } : {}),
    ...(codigo !== undefined ? { codigo } : {}),
  };
}

/**
 * Traduce cualquier error (AppError, error de Fastify/validacion o desconocido) a respuesta HTTP.
 * El formato depende del modulo de la ruta (ver cabecera del archivo).
 */
export function errorToResponse(error: unknown, ctx: ContextoError = {}): ErrorResponse {
  const modulo = moduloDeRuta(ctx.ruta);
  const problema = modulo !== undefined && MODULOS_PROBLEMA.has(modulo);

  let statusCode = 500;
  let codigo: string;
  let mensaje: string;
  let headers: Record<string, string> = {};
  let codigoExplicito = false;

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    codigo = error.codigo;
    mensaje = error.message;
    headers = headersDe(error);
    codigoExplicito = true;
  } else {
    const status = statusOf(error);
    if (status !== undefined && status >= 400 && status < 500) {
      statusCode = status;
      const known = FASTIFY_STATUS_CODES[status] ?? { codigo: 'SOLICITUD_INVALIDA', mensaje: 'Solicitud invalida' };
      codigo = known.codigo;
      mensaje = known.mensaje;
    } else {
      statusCode = 500;
      codigo = INTERNAL.codigo;
      mensaje = INTERNAL.mensaje;
    }
  }

  // Sin sesion: Spring Security responde 401 sin cuerpo y sin Content-Type. Un 401 de negocio
  // (p. ej. CREDENCIALES_INVALIDAS en acceso) si lleva cuerpo JSON, como el oraculo.
  const sinSesion = !(error instanceof AppError) || error.codigo === 'NO_AUTENTICADO';
  if (statusCode === 401 && sinSesion) {
    return { statusCode, headers };
  }

  // JSON malformado en /guarani/rest: Jackson falla antes del controlador y Spring responde su error por defecto.
  if (modulo === 'guarani' && ctx.ruta !== undefined && codigoFastify(error) === 'FST_ERR_CTP_INVALID_JSON_BODY') {
    return { statusCode: 400, body: cuerpoSpringDefault(400, ctx.ruta), headers };
  }

  // Validacion o error generico de Fastify fuera de los modulos ProblemDetail: cuerpo Spring por defecto.
  if (!problema && !(error instanceof AppError) && statusCode >= 400 && statusCode < 500 && ctx.ruta !== undefined) {
    return { statusCode, body: cuerpoSpringDefault(statusCode, ctx.ruta), headers };
  }

  if (problema) {
    // Evidencia Java: notas incluye "codigo" (tambien en 400 generico); catalogo y simulador no.
    const conCodigo = modulo !== 'catalogo' && modulo !== 'simulador' && (codigoExplicito || modulo === 'notas');
    return {
      statusCode,
      body: cuerpoProblema(statusCode, mensaje, ctx, conCodigo ? codigo : undefined),
      headers: { ...headers, 'content-type': CT_PROBLEMA },
    };
  }

  return { statusCode, body: { codigo, mensaje }, headers };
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
