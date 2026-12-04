/**
 * Reglas de calidad, clave canonica y huella de contenido (port de interop/reglas/ReglasCalidad.java).
 *
 * Clave canonica: SHA-256 de tipo, institucion, periodo y valores normalizados de la clave natural.
 * Normalizacion: se quitan espacios, puntos y guiones de documento; el resto se recorta y pasa a mayusculas.
 * Huella de registro: SHA-256 del tipo y de los pares campo=valor ordenados por nombre.
 *
 * Los montos y horas se comparan como decimal exacto (entero escalado x100), no como number de punto flotante.
 */
import { createHash } from 'node:crypto';
import { DEFINICION_TIPO, type TipoRegistro } from './dominio.js';

const RE_DOCUMENTO = /^[0-9]{7,8}$/;
const RE_CODIGO = /^[A-Za-z0-9_.-]{1,32}$/;
const RE_PERIODO_MES = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const RE_FECHA = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const RE_DECIMAL_2 = /^-?[0-9]{1,12}(\.[0-9]{1,2})?$/;
const RE_ENTERO_9 = /^[0-9]{1,9}$/;

const CALIDADES = new Set(['activo', 'pasivo']);
const RESULTADOS = new Set(['APROBADO', 'DESAPROBADO', 'AUSENTE']);
const TIPOS_ACTIVIDAD = new Set(['PROMOCION', 'FINAL', 'REGULARIDAD']);
const CONCEPTOS = new Set(['DEDICACION', 'CARGO', 'ACTIVIDAD_NO_DOCENTE']);
const CAMPOS_CODIGO = new Set([
  'pregunta_codigo',
  'legajo',
  'codigo_oferta',
  'carrera_codigo',
  'codigo_movimiento',
  'id_encuesta',
  'id_respuesta',
]);

/** Motivo de cuarentena (cadena con el mismo formato que Java) o null si el campo es valido. */
type Motivo = string | null;

function cumple(ok: boolean, campo: string): Motivo {
  return ok ? null : `FORMATO_INVALIDO:${campo}`;
}

/** Decimal exacto como entero escalado por 100 (solo admite hasta 2 decimales, validado antes con RE_DECIMAL_2). */
function aCentesimos(valor: string): bigint {
  const negativo = valor.startsWith('-');
  const sinSigno = negativo ? valor.slice(1) : valor;
  const [entera = '0', decimal = ''] = sinSigno.split('.');
  const centavos = BigInt(entera) * 100n + BigInt(decimal.padEnd(2, '0'));
  return negativo ? -centavos : centavos;
}

function rangoEntero(campo: string, valor: string, min: number, max: number): Motivo {
  if (!RE_ENTERO_9.test(valor)) return `FORMATO_INVALIDO:${campo}`;
  const n = Number.parseInt(valor, 10);
  return n < min || n > max ? `VALOR_FUERA_DE_RANGO:${campo}` : null;
}

function rangoDecimal(campo: string, valor: string, min: number, max: number): Motivo {
  if (!RE_DECIMAL_2.test(valor)) return `FORMATO_INVALIDO:${campo}`;
  const n = aCentesimos(valor);
  return n < BigInt(min) * 100n || n > BigInt(max) * 100n ? `VALOR_FUERA_DE_RANGO:${campo}` : null;
}

/** Fecha ISO real del calendario (rechaza 2027-02-30) y anio dentro de periodo..periodo+1. */
function fecha(campo: string, valor: string, periodo: number): Motivo {
  if (!RE_FECHA.test(valor)) return `FORMATO_INVALIDO:${campo}`;
  const [a = '', m = '', d = ''] = valor.split('-');
  const anio = Number(a);
  const fechaUtc = new Date(Date.UTC(anio, Number(m) - 1, Number(d)));
  const valida =
    fechaUtc.getUTCFullYear() === anio &&
    fechaUtc.getUTCMonth() === Number(m) - 1 &&
    fechaUtc.getUTCDate() === Number(d);
  if (!valida) return `FORMATO_INVALIDO:${campo}`;
  return anio < periodo || anio > periodo + 1 ? `VALOR_FUERA_DE_RANGO:${campo}` : null;
}

function periodoMes(campo: string, valor: string, periodo: number): Motivo {
  if (!RE_PERIODO_MES.test(valor)) return `FORMATO_INVALIDO:${campo}`;
  const anio = Number(valor.slice(0, 4));
  return anio < periodo || anio > periodo + 1 ? `VALOR_FUERA_DE_RANGO:${campo}` : null;
}

export function validarCampo(campo: string, valor: string, periodo: number): Motivo {
  switch (campo) {
    case 'documento':
      return cumple(RE_DOCUMENTO.test(valor), campo);
    case 'anio_ingreso':
      return rangoEntero(campo, valor, 1900, periodo);
    case 'calidad':
      return cumple(CALIDADES.has(valor), campo);
    case 'cupo':
      return rangoEntero(campo, valor, 0, 5000);
    case 'resultado':
      return cumple(RESULTADOS.has(valor), campo);
    case 'tipo_actividad':
      return cumple(TIPOS_ACTIVIDAD.has(valor), campo);
    case 'fecha':
      return fecha(campo, valor, periodo);
    case 'nota':
      return rangoDecimal(campo, valor, 0, 10);
    case 'periodo_mes':
      return periodoMes(campo, valor, periodo);
    case 'concepto':
      return cumple(CONCEPTOS.has(valor), campo);
    case 'horas':
      return rangoDecimal(campo, valor, 0, 744);
    case 'monto':
      return rangoDecimal(campo, valor, -1_000_000_000_000, 1_000_000_000_000);
    case 'valor':
      return rangoEntero(campo, valor, 1, 5);
    default:
      return CAMPOS_CODIGO.has(campo) ? cumple(RE_CODIGO.test(valor), campo) : null;
  }
}

/** Motivo de cuarentena del primer campo invalido, o null si el registro es valido. */
export function validar(tipo: TipoRegistro, campos: Readonly<Record<string, string>>, periodo: number): string | null {
  for (const campo of DEFINICION_TIPO[tipo].camposRequeridos) {
    const valor = campos[campo];
    if (valor === undefined || valor.trim() === '') {
      return `CAMPO_REQUERIDO_FALTANTE:${campo}`;
    }
    const motivo = validarCampo(campo, valor, periodo);
    if (motivo !== null) return motivo;
  }
  return null;
}

export function sha256Hex(texto: string): string {
  return createHash('sha256').update(texto, 'utf8').digest('hex');
}

export function normalizarClave(campo: string, valor: string | undefined): string {
  let t = (valor ?? '').trim();
  if (campo === 'documento') {
    t = t.replace(/[.\s-]/g, '');
  }
  return t.toUpperCase();
}

/** Clave canonica del registro dentro de su institucion y periodo. */
export function claveCanonica(
  tipo: TipoRegistro,
  institucion: string,
  periodo: number,
  campos: Readonly<Record<string, string>>,
): string {
  let texto = `${tipo}|${institucion}|${periodo}`;
  for (const campo of DEFINICION_TIPO[tipo].claveNatural) {
    texto += `|${normalizarClave(campo, campos[campo])}`;
  }
  return sha256Hex(texto);
}

/** Huella del contenido: tipo y pares campo=valor en orden alfabetico (separadores 0x1D, 0x1F, 0x1E). */
export function hashRegistro(tipo: TipoRegistro, campos: Readonly<Record<string, string>>): string {
  let texto = `${tipo}\u001D`;
  for (const clave of Object.keys(campos).sort()) {
    texto += `${clave}\u001F${campos[clave] ?? ''}\u001E`;
  }
  return sha256Hex(texto);
}
