/**
 * Generacion determinista de la fuente sintetica de A01 (port de AraucanoFuenteSintetica.generar).
 * Mismo periodo y misma semilla (2027) producen las mismas filas, en el mismo orden que el oraculo Java.
 * Datos 100% sinteticos: alumnos ALU-000001..ALU-000040, instituciones UASIN0x, titulos TS*.
 */
import { JavaRandom } from './javaRandom.js';
import type { VentanaPeriodo } from './dominio.js';

export const SEMILLA = 2027n;
export const ALUMNOS = 40;
export const INSTITUCIONES: readonly string[] = ['UASIN01', 'UASIN02', 'UASIN03'];
export const TITULOS: readonly string[] = ['TSLIC01', 'TSTEC01', 'TSPOS01'];
export const FORMAS_INGRESO: readonly string[] = ['INGRESO_DIRECTO', 'EQUIVALENCIA', 'RECONOCIMIENTO'];
export const TIPOS_ACTIVIDAD: readonly string[] = [
  'PROMOCION', 'EXAMEN_APROBADO', 'EXAMEN_DESAPROBADO', 'EQUIVALENCIA_TOTAL', 'RECONOCIMIENTO',
];
export const TIPOS_REGULARIDAD: readonly string[] = [
  'CURSADA_APROBADA', 'CURSADA_DESAPROBADA', 'AUSENTE', 'EQUIVALENCIA_REGULARIDAD',
];
export const MOTIVOS_MOVILIDAD: readonly string[] = [
  'PROPUESTA_MOVILIDAD', 'CERTIFICADO_MOVILIDAD', 'EXTRANJERO', 'DOMICILIO_EXTERIOR', 'TITULO_EXTRANJERO',
];

/** Fila de fuente. 'tipo' es calidad (archivo 0), tipo de actividad (2), regularidad (3) o motivo (13). */
export interface FuenteRegistro {
  readonly archivo: number;
  readonly alumnoId: string;
  readonly seq: number;
  readonly codigoTitulo: string | null;
  readonly anioIngreso: number | null;
  readonly fechaEgreso: string | null;
  readonly formaIngreso: string | null;
  readonly unidadAcademica: string | null;
  readonly dependenciaIngreso: string | null;
  readonly dependenciaEgreso: string | null;
  readonly tipo: string | null;
  readonly fecha: string | null;
  readonly codigoActividad: string | null;
  readonly anioCursada: number | null;
  readonly dependenciaCursada: string | null;
}

type Campos = Omit<FuenteRegistro, 'archivo' | 'alumnoId' | 'seq'>;

const VACIO: Campos = {
  codigoTitulo: null,
  anioIngreso: null,
  fechaEgreso: null,
  formaIngreso: null,
  unidadAcademica: null,
  dependenciaIngreso: null,
  dependenciaEgreso: null,
  tipo: null,
  fecha: null,
  codigoActividad: null,
  anioCursada: null,
  dependenciaCursada: null,
};

function registro(archivo: number, alumnoId: string, seq: number, datos: Partial<Campos>): FuenteRegistro {
  return { ...VACIO, ...datos, archivo, alumnoId, seq };
}

/** Suma dias a una fecha ISO (YYYY-MM-DD) en UTC, sin depender de la zona horaria del proceso. */
export function sumarDias(fechaIso: string, dias: number): string {
  const base = Date.parse(`${fechaIso}T00:00:00Z`);
  return new Date(base + dias * 86_400_000).toISOString().slice(0, 10);
}

export function generarFuente(periodo: VentanaPeriodo): FuenteRegistro[] {
  const r = new JavaRandom(SEMILLA);
  const out: FuenteRegistro[] = [];
  const elegir = (lista: readonly string[]): string => lista[r.nextIntAcotado(lista.length)] ?? '';
  for (let i = 1; i <= ALUMNOS; i++) {
    const id = `ALU-${String(i).padStart(6, '0')}`;
    const ingreso = periodo.anio - r.nextIntAcotado(6);
    out.push(registro(0, id, 1, {
      anioIngreso: ingreso,
      tipo: r.nextIntAcotado(10) < 8 ? 'ACTIVO' : 'PASIVO',
    }));
    if (i % 10 === 0) {
      // 10 por ciento sin oferta: no deben aparecer en el archivo 0.
      continue;
    }
    const egreso = r.nextIntAcotado(4) === 0 ? sumarDias(periodo.desde, r.nextIntAcotado(365)) : null;
    const titulo = elegir(TITULOS);
    const forma = elegir(FORMAS_INGRESO);
    const depIngreso = elegir(INSTITUCIONES);
    out.push(registro(1, id, 1, {
      codigoTitulo: titulo,
      anioIngreso: ingreso,
      fechaEgreso: egreso,
      formaIngreso: forma,
      unidadAcademica: INSTITUCIONES[0] ?? null,
      dependenciaIngreso: depIngreso,
    }));
    const actividades = r.nextIntAcotado(3);
    for (let k = 1; k <= actividades; k++) {
      const tipo = elegir(TIPOS_ACTIVIDAD);
      const fecha = sumarDias(periodo.desde, r.nextIntAcotado(365));
      out.push(registro(2, id, k, {
        tipo,
        fecha,
        codigoActividad: `AC${id.slice(4)}-${k}`,
      }));
    }
    const regularidades = r.nextIntAcotado(3);
    for (let k = 1; k <= regularidades; k++) {
      const tipo = elegir(TIPOS_REGULARIDAD);
      const cursada = tipo.startsWith('CURSADA_');
      const anioCursada = cursada ? periodo.anio - r.nextIntAcotado(2) : null;
      const depCursada = cursada ? elegir(INSTITUCIONES) : null;
      out.push(registro(3, id, k, { tipo, anioCursada, dependenciaCursada: depCursada }));
    }
    if (r.nextIntAcotado(10) === 0) {
      out.push(registro(13, id, 1, { tipo: elegir(MOTIVOS_MOVILIDAD) }));
    }
  }
  return out;
}
