/**
 * Contratos de entrada del modulo notas (port de NotasDtos.java y de sus anotaciones Bean
 * Validation). Dos niveles, como en Spring:
 *  1. Tipos (Jackson): un campo con tipo JSON incompatible, o cuerpo ilegible, es SOLICITUD_INVALIDA.
 *  2. Restricciones (@NotBlank, @NotNull, @Size, @Min, @Max, @NotEmpty): VALIDACION con campos[].
 * Importes y notas viajan como texto o numero JSON y se parsean a Decimal exacto (sin float).
 */
import { Decimal } from './decimal.js';
import { errorSolicitudInvalida, errorValidacion } from './errores.js';

export interface EscalaSolicitud {
  readonly nombre: string;
  readonly minimo: Decimal;
  readonly maximo: Decimal;
  readonly decimales: number;
  readonly notaAprobacion: Decimal;
}

export interface ActaSolicitud {
  readonly comisionId: string;
  readonly periodo: string;
  readonly escalaId: string;
  readonly inscripcionIds: readonly string[];
}

/** Cuerpo de carga de nota: exactamente uno de valor o ausente. */
export interface NotaSolicitud {
  readonly valor: string | null;
  readonly ausente: boolean | null;
}

export interface MotivoSolicitud {
  readonly motivo: string;
}

export interface CorreccionSolicitud {
  readonly motivo: string;
  readonly valor: string | null;
  readonly ausente: boolean | null;
}

type Objeto = Readonly<Record<string, unknown>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cuerpo obligatorio que sea objeto JSON. Ausente, null o no-objeto: SOLICITUD_INVALIDA. */
function objeto(cuerpo: unknown): Objeto {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw errorSolicitudInvalida();
  }
  return cuerpo as Objeto;
}

function texto(v: unknown): string | null {
  if (v === undefined || v === null) {
    return null;
  }
  if (typeof v === 'string') {
    return v;
  }
  if (typeof v === 'number') {
    return String(v);
  }
  throw errorSolicitudInvalida();
}

function booleano(v: unknown): boolean | null {
  if (v === undefined || v === null) {
    return null;
  }
  if (typeof v === 'boolean') {
    return v;
  }
  if (v === 'true' || v === 'false') {
    return v === 'true';
  }
  throw errorSolicitudInvalida();
}

function entero(v: unknown): number | null {
  if (v === undefined || v === null) {
    return null;
  }
  if (typeof v === 'number' && Number.isInteger(v)) {
    return v;
  }
  if (typeof v === 'string' && /^-?\d+$/.test(v)) {
    return Number(v);
  }
  throw errorSolicitudInvalida();
}

/** Decimal JSON: numero o cadena decimal. Sin notacion cientifica (ver nota en el informe). */
function decimal(v: unknown): Decimal | null {
  if (v === undefined || v === null) {
    return null;
  }
  const crudo = typeof v === 'number' && Number.isFinite(v) ? String(v) : v;
  if (typeof crudo !== 'string') {
    throw errorSolicitudInvalida();
  }
  try {
    return Decimal.parse(crudo);
  } catch {
    throw errorSolicitudInvalida();
  }
}

function uuid(v: unknown): string | null {
  const t = texto(v);
  if (t === null) {
    return null;
  }
  if (!UUID.test(t)) {
    throw errorSolicitudInvalida();
  }
  return t;
}

/** @NotBlank: nulo o solo espacios es invalido. Se valida sobre el valor sin recortar. */
function noVacio(v: string | null, max: number): boolean {
  return v !== null && v.trim() !== '' && v.length <= max;
}

export function validarEscala(cuerpo: unknown): EscalaSolicitud {
  const o = objeto(cuerpo);
  const nombre = texto(o['nombre']);
  const minimo = decimal(o['minimo']);
  const maximo = decimal(o['maximo']);
  const decimales = entero(o['decimales']);
  const notaAprobacion = decimal(o['notaAprobacion']);
  const campos: string[] = [];
  if (!noVacio(nombre, 80)) {
    campos.push('nombre');
  }
  if (minimo === null) {
    campos.push('minimo');
  }
  if (maximo === null) {
    campos.push('maximo');
  }
  if (decimales === null || decimales < 0 || decimales > 2) {
    campos.push('decimales');
  }
  if (notaAprobacion === null) {
    campos.push('notaAprobacion');
  }
  if (campos.length > 0 || nombre === null || minimo === null || maximo === null || notaAprobacion === null
    || decimales === null) {
    throw errorValidacion(campos);
  }
  return { nombre, minimo, maximo, decimales, notaAprobacion };
}

export function validarActa(cuerpo: unknown): ActaSolicitud {
  const o = objeto(cuerpo);
  const comisionId = texto(o['comisionId']);
  const periodo = texto(o['periodo']);
  const escalaId = uuid(o['escalaId']);
  const lista = o['inscripcionIds'];
  let inscripciones: (string | null)[] | null = null;
  if (lista !== undefined && lista !== null) {
    if (!Array.isArray(lista)) {
      throw errorSolicitudInvalida();
    }
    inscripciones = lista.map((x: unknown) => texto(x));
  }
  const campos: string[] = [];
  if (!noVacio(comisionId, 64)) {
    campos.push('comisionId');
  }
  if (!noVacio(periodo, 16)) {
    campos.push('periodo');
  }
  if (escalaId === null) {
    campos.push('escalaId');
  }
  if (inscripciones === null || inscripciones.length === 0 || inscripciones.length > 500
    || inscripciones.some((x) => !noVacio(x, 64))) {
    campos.push('inscripcionIds');
  }
  if (campos.length > 0 || comisionId === null || periodo === null || escalaId === null
    || inscripciones === null) {
    throw errorValidacion(campos);
  }
  return { comisionId, periodo, escalaId, inscripcionIds: inscripciones as string[] };
}

/** Cuerpo opcional a nivel de tipo: undefined (sin cuerpo) se trata como ilegible por Spring. */
export function validarMotivo(cuerpo: unknown): MotivoSolicitud {
  const o = objeto(cuerpo);
  const motivo = texto(o['motivo']);
  if (motivo === null || motivo.trim() === '' || motivo.length < 10 || motivo.length > 500) {
    throw errorValidacion(['motivo']);
  }
  return { motivo };
}

export function validarCorreccion(cuerpo: unknown): CorreccionSolicitud {
  const o = objeto(cuerpo);
  const motivo = texto(o['motivo']);
  const valor = texto(o['valor']);
  const ausente = booleano(o['ausente']);
  if (motivo === null || motivo.trim() === '' || motivo.length < 10 || motivo.length > 500) {
    throw errorValidacion(['motivo']);
  }
  return { motivo, valor, ausente };
}

/**
 * Cuerpo de carga de nota (sin Bean Validation). Cuerpo ausente es ilegible (SOLICITUD_INVALIDA);
 * el literal JSON null llega como null y el servicio responde NOTA_VACIA, como en Java.
 */
export function leerNota(cuerpo: unknown): NotaSolicitud | null {
  if (cuerpo === null) {
    return null;
  }
  const o = objeto(cuerpo);
  return { valor: texto(o['valor']), ausente: booleano(o['ausente']) };
}

/** Identificador de ruta UUID; formato invalido es SOLICITUD_INVALIDA (MethodArgumentTypeMismatch). */
export function uuidDeRuta(valor: string): string {
  if (!UUID.test(valor)) {
    throw errorSolicitudInvalida();
  }
  return valor;
}
