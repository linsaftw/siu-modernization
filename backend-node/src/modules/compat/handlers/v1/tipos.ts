import type { TxClient } from '../../../../platform/db/pool.js';

/**
 * Contrato interno de los handlers Guarani v1. Un handler recibe parametros de ruta y query ya
 * extraidos por el plugin, y devuelve status + cuerpo. No conoce Fastify ni cabeceras de auth.
 */
export type Parametros = Readonly<Record<string, string>>;
export type Consulta = Readonly<Record<string, string | undefined>>;

export interface RespuestaCompat {
  readonly status: number;
  readonly cuerpo?: unknown;
  readonly cabeceras?: Readonly<Record<string, string>>;
}

export interface ContextoCompat {
  readonly tenantId: string;
  readonly params: Parametros;
  readonly query: Consulta;
  readonly cuerpo: unknown;
  /** Cabecera If-Match normalizada (sin comillas), si el cliente la envio. */
  readonly ifMatch: string | undefined;
  /** Ejecuta fn en una transaccion PostgreSQL con el mismo client (pool inyectado por el plugin). */
  readonly transaccion: <T>(fn: (tx: TxClient) => Promise<T>) => Promise<T>;
}

export type HandlerCompat = (ctx: ContextoCompat) => Promise<RespuestaCompat>;

/** Error de dominio compat: se traduce a { codigo, mensaje } con el status indicado. */
export class ErrorCompat extends Error {
  readonly status: number;
  readonly codigo: string;

  constructor(status: number, codigo: string, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorCompat';
    this.status = status;
    this.codigo = codigo;
  }
}

export function noEncontrado(recurso: string): ErrorCompat {
  return new ErrorCompat(404, 'COMPAT_NO_ENCONTRADO', `${recurso} no encontrado`);
}

/** 404 de recurso con el mensaje concreto del oraculo Java (COMPAT_RECURSO_NO_EXISTE). */
export function noExisteRecurso(mensaje: string): ErrorCompat {
  return new ErrorCompat(404, 'COMPAT_RECURSO_NO_EXISTE', mensaje);
}

export function solicitudInvalida(detalle: string): ErrorCompat {
  return new ErrorCompat(400, 'COMPAT_SOLICITUD_INVALIDA', detalle);
}

/** Cuerpo que Jackson no mapea al tipo Java: index.ts responde el error por defecto de Spring. */
export const CODIGO_CUERPO_ILEGIBLE = 'COMPAT_CUERPO_ILEGIBLE';

/** Cuerpo JSON como objeto plano; cualquier otra forma es solicitud invalida. */
export function cuerpoObjeto(cuerpo: unknown): Record<string, unknown> {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw solicitudInvalida('Se esperaba un objeto JSON');
  }
  return cuerpo as Record<string, unknown>;
}

/** Filtra una lista por query params: texto con contains sin distinguir mayusculas, resto por igualdad. */
export function filtrar<T extends Readonly<Record<string, unknown>>>(
  filas: readonly T[],
  consulta: Consulta,
  mapa: Readonly<Record<string, string>>,
): T[] {
  let resultado = [...filas];
  for (const [param, campo] of Object.entries(mapa)) {
    const valor = consulta[param];
    if (valor === undefined || valor === '') continue;
    const buscado = valor.toLowerCase();
    resultado = resultado.filter((fila) => {
      const actual = leerCampo(fila, campo);
      if (actual === undefined || actual === null) return false;
      if (typeof actual === 'string') return actual.toLowerCase().includes(buscado);
      return String(actual) === valor;
    });
  }
  return resultado;
}

/** Lee un campo simple o anidado con punto, p. ej. "propuesta.nombre". */
export function leerCampo(fila: unknown, ruta: string): unknown {
  let actual: unknown = fila;
  for (const parte of ruta.split('.')) {
    if (typeof actual !== 'object' || actual === null) return undefined;
    actual = (actual as Record<string, unknown>)[parte];
  }
  return actual;
}

/** Paginacion minima: limit/page si el cliente los envia. Semantica no verificada contra Java. */
export function paginar<T>(filas: readonly T[], consulta: Consulta): T[] {
  const limite = Number(consulta['limit']);
  if (consulta['limit'] === undefined || !Number.isInteger(limite) || limite <= 0) return [...filas];
  const pagina = Math.max(1, Number(consulta['page'] ?? '1') || 1);
  return filas.slice((pagina - 1) * limite, pagina * limite);
}

export const OK = (cuerpo: unknown): RespuestaCompat => ({ status: 200, cuerpo });
export const CREADO: RespuestaCompat = { status: 201 };
export const SIN_CONTENIDO: RespuestaCompat = { status: 204 };
