/**
 * Validacion de contratos HTTP del simulador (port de las anotaciones Bean Validation de SimuladorApi.java).
 * Campos en orden de declaracion; los errores se acumulan y salen juntos como VALIDACION.
 * Un int primitivo ausente vale 0 (como en Java); por eso semanasDictado y cupoMaximo fallan si faltan.
 */
import { Dec } from './decimal.js';
import { solicitudInvalida, uuidInvalido, validacion } from './errores.js';
import {
  TIPOS_RESTRICCION, type SolicitudAsignacion, type SolicitudComision, type SolicitudDocente,
  type SolicitudEscenario, type SolicitudRestriccion, type TipoRestriccion,
} from './modelo.js';

type Cuerpo = Record<string, unknown>;

const PATRON_DECIMAL = /^([+-]?)(\d+)(?:\.(\d+))?$/;
const PATRON_UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

interface OpcionesDecimal {
  readonly requerido: boolean;
  readonly min: string;
  readonly max?: string;
  readonly enteros: number;
  readonly fraccion: number;
}

function cuerpo(valor: unknown): Cuerpo {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    throw solicitudInvalida();
  }
  return valor as Cuerpo;
}

/** Acumula fallos por campo. Los valores que fallan se reemplazan por placeholders; cerrar() corta. */
class Validador {
  private readonly fallos: string[] = [];

  constructor(private readonly o: Cuerpo) {}

  texto(campo: string, requerido: boolean, max: number): string {
    const v = this.o[campo];
    if (v === undefined || v === null) {
      if (requerido) {
        this.fallos.push(campo);
      }
      return '';
    }
    if (typeof v !== 'string' || (requerido && v.trim() === '') || v.length > max) {
      this.fallos.push(campo);
      return '';
    }
    return v;
  }

  textoOpcional(campo: string, max: number): string | null {
    const v = this.texto(campo, false, max);
    return v === '' ? null : v;
  }

  entero(campo: string, min: number, max: number = Number.MAX_SAFE_INTEGER): number {
    const v = this.o[campo];
    const n = v === undefined || v === null ? 0 : v;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
      this.fallos.push(campo);
      return 0;
    }
    return n;
  }

  /** Devuelve null si es opcional y viene ausente o si falla (en ese caso se registra el campo). */
  decimal(campo: string, op: OpcionesDecimal): Dec | null {
    const v = this.o[campo];
    if (v === undefined || v === null) {
      if (op.requerido) {
        this.fallos.push(campo);
      }
      return null;
    }
    const texto = typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'string' ? v.trim() : null;
    const m = texto === null ? null : PATRON_DECIMAL.exec(texto);
    if (m === null || texto === null) {
      this.fallos.push(campo);
      return null;
    }
    const entero = (m[2] ?? '').replace(/^0+/, '');
    const fraccion = (m[3] ?? '').replace(/0+$/, '');
    if (entero.length > op.enteros || fraccion.length > op.fraccion) {
      this.fallos.push(campo);
      return null;
    }
    const d = Dec.of(texto);
    if (d.compareTo(Dec.of(op.min)) < 0 || (op.max !== undefined && d.compareTo(Dec.of(op.max)) > 0)) {
      this.fallos.push(campo);
      return null;
    }
    return d;
  }

  enumTipo(campo: string): TipoRestriccion {
    const v = this.o[campo];
    if (typeof v !== 'string' || !(TIPOS_RESTRICCION as readonly string[]).includes(v)) {
      this.fallos.push(campo);
      return TIPOS_RESTRICCION[0];
    }
    return v as TipoRestriccion;
  }

  cerrar(): void {
    if (this.fallos.length > 0) {
      throw validacion(this.fallos);
    }
  }
}

/** Valor garantizado tras cerrar(): los campos fallidos ya cortaron la solicitud. */
function confirmado<T>(valor: T | null): T {
  if (valor === null) {
    throw new Error('valor requerido ausente tras validar');
  }
  return valor;
}

export function leerSolicitudEscenario(body: unknown): SolicitudEscenario {
  const v = new Validador(cuerpo(body));
  const institucion = v.texto('institucion', true, 32);
  const periodo = v.texto('periodo', true, 16);
  const nombre = v.texto('nombre', true, 160);
  const semanasDictado = v.entero('semanasDictado', 1, 20);
  const costoHoraReferencia = v.decimal('costoHoraReferencia',
    { requerido: true, min: '0.00', enteros: 10, fraccion: 2 });
  const incertidumbre = v.decimal('incertidumbre',
    { requerido: false, min: '0.0000', max: '0.5000', enteros: 1, fraccion: 4 });
  v.cerrar();
  return {
    institucion, periodo, nombre, semanasDictado,
    costoHoraReferencia: confirmado(costoHoraReferencia),
    incertidumbre,
  };
}

export function leerSolicitudDocente(body: unknown): SolicitudDocente {
  const v = new Validador(cuerpo(body));
  const codigo = v.texto('codigo', true, 32);
  const horasContratadas = v.decimal('horasContratadas', { requerido: true, min: '0.00', enteros: 4, fraccion: 2 });
  const horasReportadas = v.decimal('horasReportadas', { requerido: false, min: '0.00', enteros: 4, fraccion: 2 });
  v.cerrar();
  return { codigo, horasContratadas: confirmado(horasContratadas), horasReportadas };
}

export function leerSolicitudComision(body: unknown): SolicitudComision {
  const v = new Validador(cuerpo(body));
  const materia = v.texto('materia', true, 32);
  const comision = v.texto('comision', true, 32);
  const cupoMaximo = v.entero('cupoMaximo', 1);
  const alumnosEsperados = v.entero('alumnosEsperados', 0);
  const horasFrenteSemana = v.decimal('horasFrenteSemana', { requerido: true, min: '0.00', enteros: 4, fraccion: 2 });
  const horasNoDocentesSemana = v.decimal('horasNoDocentesSemana',
    { requerido: true, min: '0.00', enteros: 4, fraccion: 2 });
  const docenteCodigo = v.textoOpcional('docenteCodigo', 32);
  v.cerrar();
  return {
    materia, comision, cupoMaximo, alumnosEsperados,
    horasFrenteSemana: confirmado(horasFrenteSemana),
    horasNoDocentesSemana: confirmado(horasNoDocentesSemana),
    docenteCodigo,
  };
}

/** docenteCodigo null o vacio deja la comision sin docente asignado. */
export function leerSolicitudAsignacion(body: unknown): SolicitudAsignacion {
  const v = new Validador(cuerpo(body));
  const docenteCodigo = v.textoOpcional('docenteCodigo', 32);
  v.cerrar();
  return { docenteCodigo };
}

export function leerSolicitudRestriccion(body: unknown): SolicitudRestriccion {
  const v = new Validador(cuerpo(body));
  const tipo = v.enumTipo('tipo');
  const materia = v.textoOpcional('materia', 32);
  const valor = v.decimal('valor', { requerido: true, min: '0.00', enteros: 6, fraccion: 2 });
  v.cerrar();
  return { tipo, materia, valor: confirmado(valor) };
}

/** UUID de ruta. Invalido = 400 con detail de UUID.fromString (como MethodArgumentTypeMismatch en Spring). */
export function uuidDeRuta(valor: string): string {
  if (!PATRON_UUID.test(valor)) {
    throw uuidInvalido(valor);
  }
  return valor;
}
