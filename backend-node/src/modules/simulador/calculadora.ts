/**
 * Calculo puro y determinista del simulador W03 (port de CalculadoraSimulacion.java).
 * Sin I/O, sin reloj, sin azar: mismas entradas producen mismo resultado y mismo hash.
 *
 * Reglas:
 * - horas frente a alumnos y horas no docentes se suman por separado;
 * - una comision sin docente asignado cuenta como demanda no cubierta;
 * - la incertidumbre es una banda simetrica +-u sobre horas y costo, y una cota superior sobre
 *   alumnos (ceil(alumnos*(1+u))) para medir sobre-cupo posible;
 * - las banderas de violacion describen restricciones del escenario, no decisiones laborales.
 */
import { createHash } from 'node:crypto';
import { Dec } from './decimal.js';
import { reglaInvalida } from './errores.js';
import type {
  CodigoViolacion, ComisionResultado, DocenteResultado, Docente, Entrada, MateriaResultado, Rango,
  Restriccion, Resultado, Violacion, Comision,
} from './modelo.js';

export const ALCANCE = 'Simulacion sintetica de carga docente y cupos. '
  + 'No constituye decision laboral, liquidacion salarial ni recomendacion sobre personas.';

const ESCALA = 2;
const CIEN = Dec.entero(100);
const UNO = Dec.entero(1);
const CERO = Dec.entero(0);
const MAX_INCERTIDUMBRE = Dec.of('0.5000');

/** Orden de cadena como String.compareTo de Java (unidades de codigo UTF-16). */
function cmpTexto(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function s(v: Dec | null): Dec | null {
  return v === null ? null : v.setScale(ESCALA, 'HALF_UP');
}

/** parte * 100 / total con escala 2 HALF_UP; null sin demanda. */
function pct(parte: Dec, total: Dec | null): Dec | null {
  if (total === null || total.signum() === 0) {
    return null;
  }
  return parte.mul(CIEN).dividir(total, ESCALA);
}

function aplica(r: Restriccion, materia: string): boolean {
  return r.materia === null || r.materia === materia;
}

function referencia(c: Comision): string {
  return `${c.materia}/${c.comision}`;
}

function agregar(lista: Violacion[], codigo: CodigoViolacion, entidad: string, ref: string): void {
  lista.push({ codigo, entidad, referencia: ref });
}

interface Acumulado {
  comisiones: number;
  frente: Dec;
  noDocentes: Dec;
}

interface AcumuladoMateria {
  comisiones: number;
  alumnos: number;
  cupo: number;
  sinCupo: number;
  frenteReq: Dec;
  frenteAsig: Dec;
}

function nuevoAcumulado(): Acumulado {
  return { comisiones: 0, frente: CERO, noDocentes: CERO };
}

function nuevoAcumuladoMateria(): AcumuladoMateria {
  return { comisiones: 0, alumnos: 0, cupo: 0, sinCupo: 0, frenteReq: CERO, frenteAsig: CERO };
}

function cmpRestriccion(a: Restriccion, b: Restriccion): number {
  return cmpTexto(a.tipo, b.tipo)
    || cmpTexto(a.materia ?? '', b.materia ?? '')
    || a.valor.compareTo(b.valor);
}

export function calcular(entrada: Entrada): Resultado {
  validar(entrada);
  const u = entrada.incertidumbre;
  const factorCosto = Dec.entero(entrada.semanasDictado).mul(entrada.costoHoraReferencia);

  const docentes = new Map<string, Docente>();
  for (const d of entrada.docentes) {
    docentes.set(d.codigo, d);
  }

  const comisiones = [...entrada.comisiones].sort((a, b) =>
    cmpTexto(a.materia, b.materia) || cmpTexto(a.comision, b.comision));
  const restricciones = [...entrada.restricciones].sort(cmpRestriccion);

  const violaciones: Violacion[] = [];
  const comisionesRes: ComisionResultado[] = [];
  const porDocente = new Map<string, Acumulado>();
  const porMateria = new Map<string, AcumuladoMateria>();

  let frenteReq = CERO;
  let noDocReq = CERO;
  let frenteAsig = CERO;
  let noDocAsig = CERO;
  let sinCupoBaseTotal = 0;
  let sinCupoAltoTotal = 0;

  for (const c of comisiones) {
    const codigoDocente = c.docenteCodigo;
    const sinCupoBase = Math.max(0, c.alumnosEsperados - c.cupoMaximo);
    const alumnosAlto = Dec.entero(c.alumnosEsperados).mul(UNO.add(u)).setScale(0, 'CEILING');
    const sinCupoAlto = Math.max(0, Number(alumnosAlto.u) - c.cupoMaximo);
    sinCupoBaseTotal += sinCupoBase;
    sinCupoAltoTotal += sinCupoAlto;

    frenteReq = frenteReq.add(c.horasFrente);
    noDocReq = noDocReq.add(c.horasNoDocentes);

    let am = porMateria.get(c.materia);
    if (am === undefined) {
      am = nuevoAcumuladoMateria();
      porMateria.set(c.materia, am);
    }
    am.comisiones++;
    am.alumnos += c.alumnosEsperados;
    am.cupo += c.cupoMaximo;
    am.sinCupo += sinCupoBase;
    am.frenteReq = am.frenteReq.add(c.horasFrente);

    if (codigoDocente !== null) {
      const d = docentes.get(codigoDocente);
      if (d === undefined) {
        throw reglaInvalida(`docente inexistente en la entrada: ${codigoDocente}`);
      }
      let a = porDocente.get(d.codigo);
      if (a === undefined) {
        a = nuevoAcumulado();
        porDocente.set(d.codigo, a);
      }
      a.comisiones++;
      a.frente = a.frente.add(c.horasFrente);
      a.noDocentes = a.noDocentes.add(c.horasNoDocentes);
      frenteAsig = frenteAsig.add(c.horasFrente);
      noDocAsig = noDocAsig.add(c.horasNoDocentes);
      am.frenteAsig = am.frenteAsig.add(c.horasFrente);
    } else {
      agregar(violaciones, 'SIN_DOCENTE', 'comision', referencia(c));
    }

    if (sinCupoBase > 0) {
      agregar(violaciones, 'SIN_CUPO', 'comision', referencia(c));
    }
    const cupo = Dec.entero(c.cupoMaximo);
    for (const r of restricciones) {
      if (r.tipo === 'CUPO_MAXIMO_COMISION' && aplica(r, c.materia) && cupo.compareTo(r.valor) > 0) {
        agregar(violaciones, 'CUPO_SUPERA_MAXIMO', 'comision', referencia(c));
      }
      if (r.tipo === 'CUPO_MINIMO_COMISION' && aplica(r, c.materia) && cupo.compareTo(r.valor) < 0) {
        agregar(violaciones, 'CUPO_BAJO_MINIMO', 'comision', referencia(c));
      }
    }
    comisionesRes.push({
      materia: c.materia,
      comision: c.comision,
      cupoMaximo: c.cupoMaximo,
      alumnosEsperados: c.alumnosEsperados,
      sinCupoBase,
      sinCupoAlto,
      docenteCodigo: codigoDocente,
      cubierta: codigoDocente !== null,
    });
  }

  // Docentes: contratadas vs asignadas vs reportadas. Se evalua tambien quien no tiene comisiones.
  const docentesOrdenados = [...docentes.values()].sort((a, b) => cmpTexto(a.codigo, b.codigo));
  const docentesRes: DocenteResultado[] = [];
  let contratadasTotal = CERO;
  let reportadasTotal = CERO;
  let sinReporte = 0;
  for (const d of docentesOrdenados) {
    const a = porDocente.get(d.codigo) ?? nuevoAcumulado();
    const total = a.frente.add(a.noDocentes);
    contratadasTotal = contratadasTotal.add(d.horasContratadas);
    if (d.horasReportadas === null) {
      sinReporte++;
    } else {
      reportadasTotal = reportadasTotal.add(d.horasReportadas);
    }

    for (const r of restricciones) {
      if (r.tipo === 'HORAS_FRENTE_MAX_DOCENTE' && a.frente.compareTo(r.valor) > 0) {
        agregar(violaciones, 'FRENTE_SUPERA_MAXIMO', 'docente', d.codigo);
      }
      if (r.tipo === 'HORAS_TOTAL_MAX_DOCENTE' && total.compareTo(r.valor) > 0) {
        agregar(violaciones, 'TOTAL_SUPERA_MAXIMO', 'docente', d.codigo);
      }
    }
    if (total.compareTo(d.horasContratadas) > 0) {
      agregar(violaciones, 'ASIGNADO_SUPERA_CONTRATADO', 'docente', d.codigo);
    }

    docentesRes.push({
      codigo: d.codigo,
      horasContratadas: s(d.horasContratadas) as Dec,
      horasReportadas: s(d.horasReportadas),
      comisionesAsignadas: a.comisiones,
      horasAsignadasFrente: s(a.frente) as Dec,
      horasAsignadasNoDocentes: s(a.noDocentes) as Dec,
      horasAsignadasTotal: s(total) as Dec,
      utilizacionContratadaPct: pct(total, d.horasContratadas),
      brechaReportadaVsAsignada: d.horasReportadas === null ? null : s(d.horasReportadas.sub(total)),
    });
  }

  // Materias: incluye materias con restriccion de minimo aunque no tengan comisiones cargadas.
  for (const r of restricciones) {
    if (r.tipo === 'COMISIONES_MINIMAS_MATERIA' && r.materia !== null) {
      const existentes = porMateria.get(r.materia)?.comisiones ?? 0;
      if (Dec.entero(existentes).compareTo(r.valor) < 0) {
        agregar(violaciones, 'COMISIONES_INSUFICIENTES', 'materia', r.materia);
      }
    }
  }
  const materiasRes: MateriaResultado[] = [...porMateria.entries()]
    .sort(([a], [b]) => cmpTexto(a, b))
    .map(([materia, am]) => ({
      materia,
      comisiones: am.comisiones,
      alumnosEsperados: am.alumnos,
      cupoTotal: am.cupo,
      sinCupoBase: am.sinCupo,
      horasFrenteRequeridas: s(am.frenteReq) as Dec,
      horasFrenteAsignadas: s(am.frenteAsig) as Dec,
      coberturaFrentePct: pct(am.frenteAsig, am.frenteReq),
    }));

  const asignadoTotal = frenteAsig.add(noDocAsig);
  const horasRango = banda(asignadoTotal, u);
  const costoRango: Rango = {
    bajo: s(horasRango.bajo.mul(factorCosto)) as Dec,
    base: s(horasRango.base.mul(factorCosto)) as Dec,
    alto: s(horasRango.alto.mul(factorCosto)) as Dec,
  };

  return {
    hashEntradas: hashEntradas(entrada),
    alcance: ALCANCE,
    horasContratadasTotal: s(contratadasTotal) as Dec,
    horasReportadasTotal: s(reportadasTotal) as Dec,
    docentesSinReporte: sinReporte,
    horasFrenteRequeridas: s(frenteReq) as Dec,
    horasNoDocentesRequeridas: s(noDocReq) as Dec,
    horasFrenteAsignadas: s(frenteAsig) as Dec,
    horasNoDocentesAsignadas: s(noDocAsig) as Dec,
    coberturaFrentePct: pct(frenteAsig, frenteReq),
    coberturaNoDocentesPct: pct(noDocAsig, noDocReq),
    sinCupoBase: sinCupoBaseTotal,
    sinCupoAlto: sinCupoAltoTotal,
    horasAsignadasSemana: horasRango,
    costoContratadoBase: s(contratadasTotal.mul(factorCosto)) as Dec,
    costoAsignado: costoRango,
    comisiones: comisionesRes,
    docentes: docentesRes,
    materias: materiasRes,
    violaciones: [...violaciones],
  };
}

/** SHA-256 (hex minuscula) de las entradas numericas y de estructura, sin ids ni nombre. */
export function hashEntradas(entrada: Entrada): string {
  const lineas: string[] = [];
  lineas.push(`v1|${entrada.semanasDictado}|${entrada.costoHoraReferencia.textoCanonico()}`
    + `|${entrada.incertidumbre.textoCanonico()}\n`);
  [...entrada.docentes].sort((a, b) => cmpTexto(a.codigo, b.codigo)).forEach((d) => {
    const reportadas = d.horasReportadas === null ? '-' : d.horasReportadas.textoCanonico();
    lineas.push(`D|${d.codigo}|${d.horasContratadas.textoCanonico()}|${reportadas}\n`);
  });
  [...entrada.comisiones]
    .sort((a, b) => cmpTexto(a.materia, b.materia) || cmpTexto(a.comision, b.comision))
    .forEach((c) => {
      lineas.push(`C|${c.materia}|${c.comision}|${c.cupoMaximo}|${c.alumnosEsperados}`
        + `|${c.horasFrente.textoCanonico()}|${c.horasNoDocentes.textoCanonico()}`
        + `|${c.docenteCodigo ?? '-'}\n`);
    });
  [...entrada.restricciones].sort(cmpRestriccion).forEach((r) => {
    lineas.push(`R|${r.tipo}|${r.materia ?? '-'}|${r.valor.textoCanonico()}\n`);
  });
  return createHash('sha256').update(lineas.join(''), 'utf8').digest('hex');
}

/** Reglas de entrada del calculo (equivalente a CalculadoraSimulacion.validar). */
export function validar(e: Entrada): void {
  if (e.semanasDictado < 1 || e.semanasDictado > 20) {
    throw reglaInvalida('semanasDictado fuera de 1..20');
  }
  if (e.costoHoraReferencia.signum() < 0) {
    throw reglaInvalida('costoHoraReferencia debe ser >= 0');
  }
  if (e.incertidumbre.signum() < 0 || e.incertidumbre.compareTo(MAX_INCERTIDUMBRE) > 0) {
    throw reglaInvalida('incertidumbre fuera de 0..0.5000');
  }
  const codigos = new Set<string>();
  for (const d of e.docentes) {
    if (codigos.has(d.codigo)) {
      throw reglaInvalida(`codigo de docente duplicado: ${d.codigo}`);
    }
    codigos.add(d.codigo);
    if (d.horasContratadas.signum() < 0) {
      throw reglaInvalida(`horas contratadas negativas: ${d.codigo}`);
    }
  }
  const claves = new Set<string>();
  for (const c of e.comisiones) {
    const clave = `${c.materia}/${c.comision}`;
    if (claves.has(clave)) {
      throw reglaInvalida(`comision duplicada: ${clave}`);
    }
    claves.add(clave);
    if (c.cupoMaximo <= 0 || c.alumnosEsperados < 0) {
      throw reglaInvalida(`cupo o alumnos fuera de rango: ${referencia(c)}`);
    }
    if (c.horasFrente.signum() < 0 || c.horasNoDocentes.signum() < 0) {
      throw reglaInvalida(`horas negativas: ${referencia(c)}`);
    }
  }
  for (const r of e.restricciones) {
    if (r.valor.signum() < 0) {
      throw reglaInvalida(`valor de restriccion negativo: ${r.tipo}`);
    }
    if (r.tipo === 'COMISIONES_MINIMAS_MATERIA' && r.materia === null) {
      throw reglaInvalida('COMISIONES_MINIMAS_MATERIA requiere materia');
    }
  }
}

/** Banda simetrica +-u alrededor del valor base, redondeada a dos decimales. */
export function banda(base: Dec, u: Dec): Rango {
  return {
    bajo: s(base.mul(UNO.sub(u))) as Dec,
    base: s(base) as Dec,
    alto: s(base.mul(UNO.add(u))) as Dec,
  };
}
