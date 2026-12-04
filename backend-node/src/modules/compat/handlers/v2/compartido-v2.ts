import { toProblemDetail, type ProblemDetailBody } from '../../../../platform/http/errors.js';
import type { OperacionCompat } from '../../operaciones.js';
import type { RespuestaV2 } from './tipos.js';

/** 501 explicito para operaciones sin fuente o sin semantica verificada. Nunca 2xx. */
export function noImplementado(op: OperacionCompat, motivo: string): RespuestaV2 {
  const cuerpo: ProblemDetailBody = toProblemDetail(
    501,
    'COMPAT_NO_IMPLEMENTADO',
    `${op.metodo} ${op.ruta}: ${motivo}`,
  );
  return { status: 501, body: cuerpo };
}

/** 404 de recurso inexistente dentro del tenant. */
export function noEncontrado(op: OperacionCompat, detalle: string): RespuestaV2 {
  const cuerpo: ProblemDetailBody = toProblemDetail(404, 'COMPAT_RECURSO_NO_ENCONTRADO', `${op.ruta}: ${detalle}`);
  return { status: 404, body: cuerpo };
}

/** Lee un id de path; undefined si falta o viene vacio (el router ya exige no vacio). */
export function parametro(params: Readonly<Record<string, string>>, nombre: string): string | undefined {
  const valor = params[nombre];
  return valor === undefined || valor.length === 0 ? undefined : valor;
}
