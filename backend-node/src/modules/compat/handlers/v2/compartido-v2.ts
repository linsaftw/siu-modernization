import { cuerpoSpringDefault } from '../../../../platform/http/errors.js';
import type { RespuestaV2, SolicitudV2 } from './tipos.js';
import type { OperacionCompat } from '../../operaciones.js';

/**
 * Cuerpo de error v2 con la forma exacta del oraculo Java (ProblemDetail con campo `codigo`):
 * { detail, instance, status, title, codigo }, Content-Type application/problem+json.
 */
export interface ProblemaV2 {
  readonly detail: string;
  readonly instance: string;
  readonly status: number;
  readonly title: string;
  readonly codigo: string;
}

const REASON_V2: Readonly<Record<number, string>> = {
  400: 'Bad Request',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  412: 'Precondition Failed',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
  501: 'Not Implemented',
};

/** Detalle generico que el oraculo Java devuelve en todo 404 de recurso inexistente. */
export const DETALLE_404_V2 = 'El recurso no existe en la demo sintetica.';

export function problemaV2(status: number, codigo: string, detail: string, req: SolicitudV2): ProblemaV2 {
  return {
    detail,
    instance: req.ruta,
    status,
    title: REASON_V2[status] ?? 'Error',
    codigo,
  };
}

/**
 * Cuerpo que Jackson no puede mapear al tipo Java (texto donde va entero, JSON malformado, arreglo en
 * vez de objeto): Spring responde su error por defecto, application/json con timestamp/status/error/path,
 * no ProblemDetail. Ver tests/compat/cuerpo-invalido.test.ts.
 */
export function cuerpoIlegibleV2(req: SolicitudV2): RespuestaV2 {
  return { status: 400, body: cuerpoSpringDefault(400, req.ruta), tipo: 'spring' };
}

/** 501 explicito para operaciones sin fuente o sin semantica verificada. Nunca 2xx. */
export function noImplementado(op: OperacionCompat, motivo: string, req: SolicitudV2): RespuestaV2 {
  return {
    status: 501,
    body: problemaV2(501, 'COMPAT_NO_IMPLEMENTADO', `${op.metodo} ${op.ruta}: ${motivo}`, req),
  };
}

/** 404 de recurso inexistente dentro del tenant (mismo detalle generico que Java). */
export function noEncontrado(req: SolicitudV2): RespuestaV2 {
  return {
    status: 404,
    body: problemaV2(404, 'COMPAT_NO_ENCONTRADO', DETALLE_404_V2, req),
  };
}

/** Lee un id de path; undefined si falta o viene vacio (el router ya exige no vacio). */
export function parametro(params: Readonly<Record<string, string>>, nombre: string): string | undefined {
  const valor = params[nombre];
  return valor === undefined || valor.length === 0 ? undefined : valor;
}
