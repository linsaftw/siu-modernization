/**
 * Definicion de pasos/campos y validacion de la preinscripcion (port de PasoPreinscripcion.java,
 * CampoPreinscripcion.java y ReglasCampos.java).
 *
 * Regla de borrador: lo que se guarda siempre tiene formato valido; los vacios o incompletos se
 * admiten y figuran como pendientes. Al enviar, todo campo obligatorio debe estar completo.
 *
 * Fechas: "hoy" sale del reloj inyectado convertido a la zona institucional (America/Argentina/
 * Buenos_Aires), igual que LocalDate.now(reloj) con el Clock de comun en Java.
 */
import { validacion } from './errores.js';

export type Datos = Record<string, unknown>;

export type TipoCampo =
  | 'TEXTO' | 'NOMBRE' | 'EMAIL' | 'TELEFONO' | 'FECHA' | 'OPCION' | 'BOOLEANO'
  | 'DECLARACION' | 'DOCUMENTO' | 'CODIGO_POSTAL' | 'ANIO';

export interface CampoPreinscripcion {
  readonly clave: string;
  readonly tipo: TipoCampo;
  /** Longitud maxima en caracteres; 0 cuando no aplica. */
  readonly maximo: number;
  readonly opciones: readonly string[];
  readonly obligatorioSi: (datos: Datos) => boolean;
}

export interface PasoDef {
  readonly orden: number;
  readonly clave: string;
  readonly campos: readonly CampoPreinscripcion[];
}

const SIEMPRE = (): boolean => true;
const NUNCA = (): boolean => false;
const cuando = (otra: string) => (datos: Datos): boolean => datos[otra] === true;

const de = (clave: string, tipo: TipoCampo, maximo: number): CampoPreinscripcion =>
  ({ clave, tipo, maximo, opciones: [], obligatorioSi: SIEMPRE });
const opcional = (clave: string, tipo: TipoCampo, maximo: number): CampoPreinscripcion =>
  ({ clave, tipo, maximo, opciones: [], obligatorioSi: NUNCA });
const condicional = (clave: string, tipo: TipoCampo, maximo: number, otra: string): CampoPreinscripcion =>
  ({ clave, tipo, maximo, opciones: [], obligatorioSi: cuando(otra) });
const opcion = (clave: string, ...valores: string[]): CampoPreinscripcion =>
  ({ clave, tipo: 'OPCION', maximo: 0, opciones: valores, obligatorioSi: SIEMPRE });

/** Pasos en el orden en que los recorre el aspirante (PasoPreinscripcion.java). */
export const PASOS: readonly PasoDef[] = [
  { orden: 1, clave: 'datos_personales', campos: [
    de('apellido', 'NOMBRE', 60),
    de('nombre', 'NOMBRE', 60),
    opcion('tipo_documento', 'DNI', 'PASAPORTE'),
    de('numero_documento', 'DOCUMENTO', 12),
    de('fecha_nacimiento', 'FECHA', 10),
  ] },
  { orden: 2, clave: 'contacto', campos: [
    de('email', 'EMAIL', 120),
    de('telefono', 'TELEFONO', 20),
    de('domicilio_calle', 'TEXTO', 120),
    de('domicilio_numero', 'TEXTO', 10),
    de('localidad', 'TEXTO', 80),
    de('codigo_postal', 'CODIGO_POSTAL', 8),
  ] },
  { orden: 3, clave: 'formacion', campos: [
    opcion('turno', 'MANANA', 'TARDE', 'NOCHE', 'DISTANCIA'),
    de('titulo_secundario', 'BOOLEANO', 0),
    condicional('institucion_secundaria', 'TEXTO', 120, 'titulo_secundario'),
    condicional('anio_egreso_secundario', 'ANIO', 4, 'titulo_secundario'),
  ] },
  { orden: 4, clave: 'documentacion', campos: [
    de('acepta_datos', 'DECLARACION', 0),
    de('acepta_veracidad', 'DECLARACION', 0),
    opcional('observaciones', 'TEXTO', 500),
  ] },
  { orden: 5, clave: 'revision', campos: [] },
];

/** PasoPreinscripcion.desdeClave: undefined si la clave no existe. */
export function pasoDesdeClave(clave: string): PasoDef | undefined {
  return PASOS.find((p) => p.clave === clave);
}

export const EDAD_MINIMA = 16;
export const EDAD_MAXIMA = 110;
export const ANIO_MINIMO = 1950;
export const ZONA_INSTITUCIONAL = 'America/Argentina/Buenos_Aires';

const NOMBRE = /^\p{L}[\p{L}'. -]*$/u;
const EMAIL = /^[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}$/u;
const TELEFONO = /^\+?[0-9 ()-]+$/;
const DNI = /^\d{7,8}$/;
const PASAPORTE = /^[A-Z0-9]{6,12}$/;
const CODIGO_POSTAL = /^[A-Z]?\d{4}[A-Z]{0,3}$/;
const ANIO = /^\d{4}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Orden por unidades de codigo UTF-16, como String.compareTo de Java. */
export function compararClaves(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Mapa ordenado por clave (equivalente al TreeMap de Java) para errores y huella. */
export function ordenado<T>(entradas: Map<string, T>): Record<string, T> {
  const salida: Record<string, T> = {};
  for (const clave of [...entradas.keys()].sort(compararClaves)) {
    salida[clave] = entradas.get(clave) as T;
  }
  return salida;
}

/** Fecha local "YYYY-MM-DD" del instante, en la zona institucional. */
export function fechaLocal(instante: Date, zona: string = ZONA_INSTITUCIONAL): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instante);
  const valor = (tipo: string): string => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

function aFecha(texto: string): { y: number; m: number; d: number } | undefined {
  if (!FECHA.test(texto)) {
    return undefined;
  }
  const y = Number(texto.slice(0, 4));
  const m = Number(texto.slice(5, 7));
  const d = Number(texto.slice(8, 10));
  const fecha = new Date(Date.UTC(y, m - 1, d));
  if (fecha.getUTCFullYear() !== y || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) {
    return undefined;
  }
  return { y, m, d };
}

/** Anios completos entre dos fechas con hasta >= desde (equivale a Period.between(...).getYears()). */
function aniosCompletos(desde: { y: number; m: number; d: number }, hasta: { y: number; m: number; d: number }): number {
  let anios = hasta.y - desde.y;
  if (hasta.m < desde.m || (hasta.m === desde.m && hasta.d < desde.d)) {
    anios -= 1;
  }
  return anios;
}

function faltante(valor: unknown): boolean {
  return valor === null || valor === undefined || (typeof valor === 'string' && valor.trim() === '');
}

function esBooleano(campo: CampoPreinscripcion): boolean {
  return campo.tipo === 'BOOLEANO' || campo.tipo === 'DECLARACION';
}

function completo(campo: CampoPreinscripcion, valor: unknown): boolean {
  if (campo.tipo === 'DECLARACION') {
    return valor === true;
  }
  if (esBooleano(campo)) {
    return typeof valor === 'boolean';
  }
  return !faltante(valor);
}

function normalizar(campo: CampoPreinscripcion, valor: unknown): unknown {
  if (typeof valor !== 'string') {
    return valor;
  }
  const recortado = valor.trim();
  switch (campo.tipo) {
    case 'DOCUMENTO':
    case 'CODIGO_POSTAL':
      return recortado.toUpperCase();
    case 'EMAIL':
      return recortado.toLowerCase();
    default:
      return recortado;
  }
}

export interface ReglasOpciones {
  /** Reloj inyectado (bean Clock de comun en Java). */
  readonly ahora: () => Date;
  readonly zona?: string;
}

export class ReglasCampos {
  private readonly ahora: () => Date;
  private readonly zona: string;

  constructor(opciones: ReglasOpciones) {
    this.ahora = opciones.ahora;
    this.zona = opciones.zona ?? ZONA_INSTITUCIONAL;
  }

  private hoy(): string {
    return fechaLocal(this.ahora(), this.zona);
  }

  /**
   * Normaliza los cambios de un paso y valida el formato de todos los campos del paso ya combinados
   * con los datos actuales. Lanza PreinscripcionError 422 si algo no es valido; no se guarda nada.
   */
  normalizarCambios(paso: PasoDef, cambios: Datos, actuales: Datos): Datos {
    const errores = new Map<string, string>();
    const limpios = new Map<string, unknown>();
    for (const [clave, valor] of Object.entries(cambios)) {
      const campo = paso.campos.find((c) => c.clave === clave);
      if (campo === undefined) {
        errores.set(clave, 'Campo desconocido para este paso.');
        continue;
      }
      if (valor === null) {
        if (esBooleano(campo)) {
          errores.set(clave, 'Debe indicar verdadero o falso.');
        } else {
          limpios.set(clave, '');
        }
      } else if (typeof valor === 'string' || typeof valor === 'boolean') {
        limpios.set(clave, normalizar(campo, valor));
      } else {
        errores.set(clave, 'Tipo de valor no admitido.');
      }
    }
    if (errores.size > 0) {
      throw validacion(ordenado(errores));
    }
    const combinado: Datos = { ...actuales };
    for (const [clave, valor] of limpios) {
      combinado[clave] = valor;
    }
    const formato = this.erroresFormato(paso, combinado);
    if (Object.keys(formato).length > 0) {
      throw validacion(formato);
    }
    return Object.fromEntries(limpios);
  }

  /** Errores de formato de los campos del paso que tienen valor. Los vacios no son errores aqui. */
  erroresFormato(paso: PasoDef, datos: Datos): Record<string, string> {
    const errores = new Map<string, string>();
    for (const campo of paso.campos) {
      const valor = datos[campo.clave];
      if (faltante(valor)) {
        continue;
      }
      const error = this.formato(campo, valor, datos);
      if (error !== null) {
        errores.set(campo.clave, error);
      }
    }
    return ordenado(errores);
  }

  /** Claves obligatorias del paso que todavia no estan completas. */
  pendientes(paso: PasoDef, datos: Datos): string[] {
    return paso.campos
      .filter((c) => c.obligatorioSi(datos) && !completo(c, datos[c.clave]))
      .map((c) => c.clave);
  }

  /** Todos los errores que impiden enviar: formato de cualquier campo y obligatorios pendientes. */
  erroresEnvio(datos: Datos): Record<string, string> {
    const errores = new Map<string, string>();
    for (const paso of PASOS) {
      for (const [clave, mensaje] of Object.entries(this.erroresFormato(paso, datos))) {
        errores.set(clave, mensaje);
      }
      for (const campo of paso.campos) {
        if (campo.obligatorioSi(datos) && !completo(campo, datos[campo.clave])) {
          const mensaje = campo.tipo === 'DECLARACION'
            ? 'Debe aceptar esta declaración para enviar.'
            : 'Campo obligatorio.';
          if (!errores.has(campo.clave)) {
            errores.set(campo.clave, mensaje);
          }
        }
      }
    }
    return ordenado(errores);
  }

  private formato(campo: CampoPreinscripcion, valor: unknown, datos: Datos): string | null {
    if (esBooleano(campo)) {
      return typeof valor === 'boolean' ? null : 'Debe indicar verdadero o falso.';
    }
    if (typeof valor !== 'string') {
      return 'Tipo de valor no admitido.';
    }
    if (campo.maximo > 0 && valor.length > campo.maximo) {
      return `Supera el máximo de ${campo.maximo} caracteres.`;
    }
    switch (campo.tipo) {
      case 'TEXTO':
        return CONTROL.test(valor) ? 'Contiene caracteres no permitidos.' : null;
      case 'NOMBRE':
        return NOMBRE.test(valor) ? null : 'Use solo letras, espacios, apóstrofo, punto o guion.';
      case 'EMAIL':
        return EMAIL.test(valor) ? null : 'Ingrese un correo electrónico válido.';
      case 'TELEFONO':
        return telefonoValido(valor) ? null : 'Ingrese un teléfono con entre 6 y 15 dígitos.';
      case 'FECHA':
        return this.fechaValida(valor);
      case 'OPCION':
        return campo.opciones.includes(valor) ? null : 'Opción no disponible.';
      case 'DOCUMENTO':
        return documentoValido(valor, datos['tipo_documento']);
      case 'CODIGO_POSTAL':
        return CODIGO_POSTAL.test(valor.toUpperCase()) ? null : 'Código postal con formato inválido.';
      case 'ANIO':
        return this.anioValido(valor);
      default:
        return null;
    }
  }

  private fechaValida(texto: string): string | null {
    const fecha = aFecha(texto);
    if (fecha === undefined) {
      return 'Ingrese una fecha válida (AAAA-MM-DD).';
    }
    const hoyTexto = this.hoy();
    if (texto > hoyTexto) {
      return 'La fecha no puede ser futura.';
    }
    const hoy = aFecha(hoyTexto) as { y: number; m: number; d: number };
    const edad = aniosCompletos(fecha, hoy);
    if (edad < EDAD_MINIMA || edad > EDAD_MAXIMA) {
      return `La edad debe estar entre ${EDAD_MINIMA} y ${EDAD_MAXIMA} años.`;
    }
    return null;
  }

  private anioValido(texto: string): string | null {
    if (!ANIO.test(texto)) {
      return 'Ingrese un año de 4 dígitos.';
    }
    const anio = Number(texto);
    const maximo = Number(this.hoy().slice(0, 4));
    return anio >= ANIO_MINIMO && anio <= maximo
      ? null
      : `El año debe estar entre ${ANIO_MINIMO} y ${maximo}.`;
  }
}

function documentoValido(texto: string, tipo: unknown): string | null {
  const numero = texto.toUpperCase();
  if (tipo === 'DNI') {
    return DNI.test(numero) ? null : 'El DNI debe tener 7 u 8 dígitos.';
  }
  if (tipo === 'PASAPORTE') {
    return PASAPORTE.test(numero) ? null : 'El pasaporte debe tener entre 6 y 12 letras o números.';
  }
  return null;
}

function telefonoValido(texto: string): boolean {
  if (!TELEFONO.test(texto)) {
    return false;
  }
  const digitos = texto.split('').filter((c) => c >= '0' && c <= '9').length;
  return digitos >= 6 && digitos <= 15;
}
