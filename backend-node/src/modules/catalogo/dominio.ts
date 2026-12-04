/**
 * Reglas puras del catalogo (oferta). Portadas de OfertaService.java, Tipos.java y CatalogoDtos.java.
 * Sin acceso a base de datos: se testean sin PostgreSQL.
 */
import { prohibido, reglaDeNegocio, solicitudInvalida, validacionBean } from './problema.js';

export const CUATRIMESTRES = ['C1', 'C2', 'ANUAL'] as const;
export type Cuatrimestre = (typeof CUATRIMESTRES)[number];

export const TURNOS = ['MANANA', 'TARDE', 'NOCHE'] as const;
export type Turno = (typeof TURNOS)[number];

export type EstadoComision = 'ABIERTA' | 'CERRADA';

const DIAS_VALIDOS: ReadonlySet<string> = new Set(['LU', 'MA', 'MI', 'JU', 'VI', 'SA']);

/** Franja horaria fija por turno (HH:MM:SS). */
const FRANJAS: Readonly<Record<Turno, readonly [string, string]>> = {
  MANANA: ['08:00:00', '10:30:00'],
  TARDE: ['14:00:00', '16:30:00'],
  NOCHE: ['18:30:00', '21:00:00'],
};

const ETIQUETAS: Readonly<Record<Turno, string>> = {
  MANANA: 'Manana',
  TARDE: 'Tarde',
  NOCHE: 'Noche',
};

/**
 * Serializa una hora como lo hace Jackson (LocalTime): "HH:mm" si segundos son cero, si no "HH:mm:ss".
 */
export function horaJson(hms: string): string {
  return hms.endsWith(':00') ? hms.slice(0, 5) : hms;
}

export interface TurnoDto {
  readonly codigo: Turno;
  readonly etiqueta: string;
  readonly horaInicio: string;
  readonly horaFin: string;
}

export function listarTurnos(): readonly TurnoDto[] {
  return TURNOS.map((t) => {
    const [inicio, fin] = FRANJAS[t];
    return { codigo: t, etiqueta: ETIQUETAS[t], horaInicio: horaJson(inicio), horaFin: horaJson(fin) };
  });
}

export function franjaDe(turno: Turno): readonly [string, string] {
  return FRANJAS[turno];
}

/** Una materia anual se dicta en el primer cuatrimestre; C1/C2 solo en su periodo. */
export function admiteEn(materia: Cuatrimestre, periodo: Cuatrimestre): boolean {
  return materia === 'ANUAL' ? periodo === 'C1' : materia === periodo;
}

/** Fechas ISO YYYY-MM-DD: la comparacion lexicografica coincide con la cronologica. */
export function validarFechasPeriodo(r: {
  inicioInscripcion: string;
  finInscripcion: string;
  inicioClases: string;
  finClases: string;
  finExamenes: string;
}): void {
  if (r.finInscripcion < r.inicioInscripcion) {
    throw solicitudInvalida('finInscripcion es anterior a inicioInscripcion');
  }
  if (r.finClases < r.inicioClases) {
    throw solicitudInvalida('finClases es anterior a inicioClases');
  }
  if (r.finExamenes < r.finClases) {
    throw solicitudInvalida('finExamenes es anterior a finClases');
  }
}

/**
 * Normaliza la lista de dias: trim + mayusculas, valida contra LU..SA, deduplica en orden
 * y devuelve "LU,MI". Un elemento nulo se trata como vacio y falla.
 */
export function normalizarDias(dias: readonly unknown[]): string {
  const normalizados = new Set<string>();
  for (const d of dias) {
    const v = typeof d === 'string' ? d.trim().toUpperCase() : '';
    if (!DIAS_VALIDOS.has(v)) {
      throw solicitudInvalida(`Dia invalido: ${d === null || d === undefined ? 'null' : String(d)} (use LU, MA, MI, JU, VI, SA)`);
    }
    normalizados.add(v);
  }
  if (normalizados.size === 0) {
    throw solicitudInvalida('La comision requiere al menos un dia');
  }
  return [...normalizados].join(',');
}

const RE_HORA = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/** Parsea hora "HH:mm" o "HH:mm:ss" a "HH:MM:SS". Devuelve undefined si es invalida. */
export function parseHora(valor: unknown): string | undefined {
  if (typeof valor !== 'string') return undefined;
  const m = RE_HORA.exec(valor);
  if (!m) return undefined;
  return `${m[1]}:${m[2]}:${m[3] ?? '00'}`;
}

const RE_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parsea fecha ISO YYYY-MM-DD validando el calendario. Devuelve undefined si es invalida. */
export function parseFecha(valor: unknown): string | undefined {
  if (typeof valor !== 'string') return undefined;
  const m = RE_FECHA.exec(valor);
  if (!m) return undefined;
  const y = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const d = new Date(Date.UTC(y, mes - 1, dia));
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return undefined;
  return valor;
}

/** Minutos desde medianoche de una hora "HH:MM:SS"; para comparar horaFin > horaInicio. */
export function segundosDelDia(hms: string): number {
  const [h = '0', m = '0', s = '0'] = hms.split(':');
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

function textoNoVacio(valor: unknown, max: number): string | undefined {
  if (typeof valor !== 'string') return undefined;
  if (valor.trim().length === 0 || valor.length > max) return undefined;
  return valor;
}

export interface CrearPeriodoEntrada {
  readonly codigo: string;
  readonly anio: number;
  readonly cuatrimestre: Cuatrimestre;
  readonly inicioInscripcion: string;
  readonly finInscripcion: string;
  readonly inicioClases: string;
  readonly finClases: string;
  readonly finExamenes: string;
}

/** Validacion de forma equivalente a las anotaciones @Valid de CrearPeriodoRequest. */
export function validarCrearPeriodo(body: unknown): CrearPeriodoEntrada {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const codigo = textoNoVacio(b['codigo'], 16);
  const anio = b['anio'];
  const cuatrimestre = b['cuatrimestre'];
  const fechas = {
    inicioInscripcion: parseFecha(b['inicioInscripcion']),
    finInscripcion: parseFecha(b['finInscripcion']),
    inicioClases: parseFecha(b['inicioClases']),
    finClases: parseFecha(b['finClases']),
    finExamenes: parseFecha(b['finExamenes']),
  };
  if (
    codigo === undefined ||
    typeof anio !== 'number' || !Number.isInteger(anio) || anio < 2000 || anio > 2100 ||
    typeof cuatrimestre !== 'string' || !(CUATRIMESTRES as readonly string[]).includes(cuatrimestre) ||
    fechas.inicioInscripcion === undefined || fechas.finInscripcion === undefined ||
    fechas.inicioClases === undefined || fechas.finClases === undefined || fechas.finExamenes === undefined
  ) {
    throw validacionBean('Datos de periodo invalidos');
  }
  return {
    codigo,
    anio,
    cuatrimestre: cuatrimestre as Cuatrimestre,
    inicioInscripcion: fechas.inicioInscripcion,
    finInscripcion: fechas.finInscripcion,
    inicioClases: fechas.inicioClases,
    finClases: fechas.finClases,
    finExamenes: fechas.finExamenes,
  };
}

export interface CrearComisionEntrada {
  readonly codigo: string;
  readonly turno: Turno;
  readonly sede: string;
  /** Lista cruda; la normalizacion (y su error 400) ocurre en el servicio, como en Java. */
  readonly dias: readonly unknown[];
  readonly horaInicio: string;
  readonly horaFin: string;
  readonly docenteSintetico: string;
  readonly cupoTotal: number;
}

export function validarCrearComision(body: unknown): CrearComisionEntrada {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const codigo = textoNoVacio(b['codigo'], 8);
  const turno = b['turno'];
  const sede = textoNoVacio(b['sede'], 64);
  const dias = b['dias'];
  const horaInicio = parseHora(b['horaInicio']);
  const horaFin = parseHora(b['horaFin']);
  const docente = textoNoVacio(b['docenteSintetico'], 120);
  const cupo = b['cupoTotal'];
  if (
    codigo === undefined ||
    typeof turno !== 'string' || !(TURNOS as readonly string[]).includes(turno) ||
    sede === undefined || !Array.isArray(dias) ||
    horaInicio === undefined || horaFin === undefined ||
    docente === undefined ||
    typeof cupo !== 'number' || !Number.isInteger(cupo) || cupo < 0
  ) {
    throw validacionBean('Datos de comision invalidos');
  }
  return {
    codigo,
    turno: turno as Turno,
    sede,
    dias,
    horaInicio,
    horaFin,
    docenteSintetico: docente,
    cupoTotal: cupo,
  };
}

/** Reglas de negocio de crear comision, en el mismo orden que OfertaService.crearComision. */
export function verificarCuatrimestreYHoras(
  materiaCuatrimestre: Cuatrimestre,
  periodoCuatrimestre: Cuatrimestre,
  horaInicio: string,
  horaFin: string,
): void {
  if (!admiteEn(materiaCuatrimestre, periodoCuatrimestre)) {
    throw reglaDeNegocio(`La materia se dicta en ${materiaCuatrimestre} y el periodo es ${periodoCuatrimestre}`);
  }
  if (!(segundosDelDia(horaFin) > segundosDelDia(horaInicio))) {
    throw solicitudInvalida('horaFin debe ser posterior a horaInicio');
  }
}

/** Acceso de docente: el rol viene de la sesion, nunca de la URL. */
export const ROL_DOCENTE = 'ROLE_DOCENTE';

export function exigirDocente(roles: readonly string[]): void {
  if (!roles.includes(ROL_DOCENTE)) {
    throw prohibido('Solo un docente puede consultar sus comisiones.');
  }
}

/** Parsea un id de ruta (Long en Java). Acepta solo digitos, hasta 15 cifras para no perder precision. */
export function parseId(valor: string): number {
  if (!/^\d{1,15}$/.test(valor)) {
    throw validacionBean('Identificador invalido');
  }
  return Number(valor);
}
