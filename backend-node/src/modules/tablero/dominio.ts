/**
 * Dominio del tablero W02: indicadores, validacion de parametros y aritmetica decimal exacta.
 * Equivale a Indicador.java, TableroController.validar y la parte decimal de TableroService.java.
 * Sin double: proporciones con 4 decimales HALF_EVEN y horas en centavos (NUMERIC(12,2)).
 */
import { AppError } from '../../platform/http/errors.js';

export const INDICADORES = ['oferta', 'retencion', 'cobertura', 'dedicaciones'] as const;
export type CodigoIndicador = (typeof INDICADORES)[number];

export interface Filtros {
  readonly institucion: string;
  readonly periodo: string | null;
  readonly carrera: string | null;
  readonly turno: string | null;
  readonly cohorte: string | null;
}

const CODIGO = /^[A-Za-z0-9._-]{1,32}$/;
const PERIODO = /^\d{4}-[12]$/;
const ESCALA_RATIO = 10000n;
const NUMERIC_2 = /^\d+(\.\d{1,2})?$/;

export function resolverIndicador(codigo: string): CodigoIndicador {
  const normalizado = codigo.toLowerCase();
  const encontrado = INDICADORES.find((c) => c === normalizado);
  if (encontrado === undefined) {
    throw new AppError(404, 'NO_ENCONTRADO', 'indicador desconocido; use oferta, retencion, cobertura o dedicaciones');
  }
  return encontrado;
}

function badRequest(detalle: string): AppError {
  return new AppError(400, 'SOLICITUD_INVALIDA', detalle);
}

function validarCodigo(nombre: string, valor: string | null): void {
  if (valor !== null && !CODIGO.test(valor)) {
    throw badRequest(`${nombre} debe ser un codigo de hasta 32 caracteres`);
  }
}

function rechazarNoAplica(nombre: string, valor: string | null): void {
  if (valor !== null) {
    throw badRequest(`el filtro ${nombre} no aplica a este indicador`);
  }
}

export interface EntradaFiltros {
  readonly institucion: string | null;
  readonly periodo: string | null;
  readonly carrera: string | null;
  readonly turno: string | null;
  readonly cohorte: string | null;
}

/**
 * Valida parametros y rechaza los que no aplican al indicador (un filtro ignorado no debe inducir
 * a error al consumidor). Mismo orden de chequeos que TableroController.validar.
 */
export function validarFiltros(ind: CodigoIndicador, institucion: string | null, entrada: EntradaFiltros): Filtros {
  const { periodo, carrera, turno, cohorte } = entrada;
  if (institucion === null || !CODIGO.test(institucion)) {
    throw badRequest('institucion es obligatoria y debe ser un codigo de hasta 32 caracteres');
  }
  if (periodo !== null && !PERIODO.test(periodo)) {
    throw badRequest('periodo debe tener formato AAAA-N, por ejemplo 2027-1');
  }
  if (ind !== 'retencion' && periodo === null) {
    throw badRequest(`periodo es obligatorio para ${ind}`);
  }
  validarCodigo('carrera', carrera);
  validarCodigo('turno', turno);
  validarCodigo('cohorte', cohorte);
  if (cohorte !== null && !PERIODO.test(cohorte)) {
    throw badRequest('cohorte debe tener formato AAAA-N');
  }
  switch (ind) {
    case 'oferta':
      return { institucion, periodo, carrera, turno, cohorte: null };
    case 'retencion':
      rechazarNoAplica('turno', turno);
      return { institucion, periodo, carrera, turno: null, cohorte };
    case 'cobertura':
      rechazarNoAplica('turno', turno);
      rechazarNoAplica('cohorte', cohorte);
      return { institucion, periodo, carrera, turno: null, cohorte: null };
    case 'dedicaciones':
      rechazarNoAplica('carrera', carrera);
      rechazarNoAplica('turno', turno);
      rechazarNoAplica('cohorte', cohorte);
      return { institucion, periodo, carrera: null, turno: null, cohorte: null };
  }
}

/**
 * Cociente con 4 decimales, HALF_EVEN, como BigDecimal.divide(d, 4, HALF_EVEN) de Java.
 * Devuelve texto con escala fija ("0.5000") para CSV y JSON; null si el denominador es cero.
 */
export function ratioDecimal(numerador: bigint, denominador: bigint): string | null {
  if (numerador < 0n || denominador < 0n) {
    throw new RangeError('ratio con operandos negativos');
  }
  if (denominador === 0n) {
    return null;
  }
  const producto = numerador * ESCALA_RATIO;
  let cociente = producto / denominador;
  const resto = producto % denominador;
  const doble = resto * 2n;
  if (doble > denominador || (doble === denominador && cociente % 2n === 1n)) {
    cociente += 1n;
  }
  const entero = cociente / ESCALA_RATIO;
  const fraccion = (cociente % ESCALA_RATIO).toString().padStart(4, '0');
  return `${entero.toString()}.${fraccion}`;
}

/** Convierte un NUMERIC(12,2) (texto de pg o entero) a centavos sin perdida. */
export function aCentavos(valor: string | number): bigint {
  const texto = typeof valor === 'number' ? valor.toString() : valor;
  if (!NUMERIC_2.test(texto)) {
    throw new RangeError(`valor NUMERIC(12,2) invalido: ${texto}`);
  }
  const [entero = '0', decimales = ''] = texto.split('.');
  return BigInt(entero) * 100n + BigInt(decimales.padEnd(2, '0'));
}

/** Centavos a texto con escala 2 ("12.50"), como BigDecimal de Java. */
export function deCentavos(centavos: bigint): string {
  const entero = centavos / 100n;
  const fraccion = (centavos % 100n).toString().padStart(2, '0');
  return `${entero.toString()}.${fraccion}`;
}
