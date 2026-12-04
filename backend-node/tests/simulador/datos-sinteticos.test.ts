/**
 * Port de CalculadoraSimulacionTest#datosSinteticosSemilla2027CumplenInvariantes (oraculo Java).
 * Generacion sintetica determinista con la semilla 2027: la carga asignada nunca supera la
 * requerida, la cobertura queda en 0..100, la suma por docente coincide con la global y el hash
 * no varia. Calculo puro, sin base de datos (igual que el test Java de origen).
 */
import { describe, expect, it } from 'vitest';
import { calcular, hashEntradas } from '../../src/modules/simulador/calculadora.js';
import { Dec } from '../../src/modules/simulador/decimal.js';
import type { Comision, Docente, Entrada, Restriccion } from '../../src/modules/simulador/modelo.js';

/** java.util.Random: LCG de 48 bits y nextInt(bound) con rechazo (misma secuencia que Java). */
class AleatorioJava {
  private semilla: bigint;
  private static readonly MULT = 0x5deece66dn;
  private static readonly SUM = 0xbn;
  private static readonly MASK = (1n << 48n) - 1n;

  constructor(semilla: number) {
    this.semilla = (BigInt(semilla) ^ AleatorioJava.MULT) & AleatorioJava.MASK;
  }

  private next(bits: number): number {
    this.semilla = (this.semilla * AleatorioJava.MULT + AleatorioJava.SUM) & AleatorioJava.MASK;
    return Number(this.semilla >> BigInt(48 - bits));
  }

  nextInt(bound: number): number {
    if ((bound & -bound) === bound) {
      return Number((BigInt(bound) * BigInt(this.next(31))) >> 31n);
    }
    for (;;) {
      const bits = this.next(31);
      const valor = bits % bound;
      let limite = bits - valor + bound - 1;
      if (limite >= 2 ** 31) limite -= 2 ** 32;
      if (limite >= 0) return valor;
    }
  }
}

const id = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

function docente(i: number, codigo: string, contratadas: number, reportadas: number | null): Docente {
  return {
    id: id(i), codigo,
    horasContratadas: Dec.of(String(contratadas)),
    horasReportadas: reportadas === null ? null : Dec.of(String(reportadas)),
  };
}

function comision(i: number, materia: string, letra: string, cupo: number, alumnos: number,
  frente: number, noDoc: number, codigo: string | null): Comision {
  return {
    id: id(100 + i), materia, comision: letra, cupoMaximo: cupo, alumnosEsperados: alumnos,
    horasFrente: Dec.of(String(frente)), horasNoDocentes: Dec.of(String(noDoc)), docenteCodigo: codigo,
  };
}

describe('simulador: datos sinteticos con semilla 2027', () => {
  it('datosSinteticosSemilla2027CumplenInvariantes', () => {
    const rnd = new AleatorioJava(2027);
    const docentes: Docente[] = [];
    for (let i = 1; i <= 8; i++) {
      docentes.push(docente(i, `DOC-${String(i).padStart(2, '0')}`, 10 + rnd.nextInt(30),
        rnd.nextInt(5) === 0 ? null : 8 + rnd.nextInt(30)));
    }
    const comisiones: Comision[] = [];
    for (let i = 1; i <= 25; i++) {
      const codigoDocente = rnd.nextInt(6) === 0 ? null : `DOC-${String(1 + rnd.nextInt(8)).padStart(2, '0')}`;
      comisiones.push(comision(i, `MAT-${String(1 + rnd.nextInt(6)).padStart(2, '0')}`, `C${i}`,
        20 + rnd.nextInt(20), rnd.nextInt(45), 2 + rnd.nextInt(6), rnd.nextInt(4), codigoDocente));
    }
    const restricciones: Restriccion[] = [{
      id: id(99), tipo: 'HORAS_FRENTE_MAX_DOCENTE', materia: null, valor: Dec.of('16'),
    }];
    const entrada: Entrada = {
      nombre: 'Escenario sintetico', semanasDictado: 10, costoHoraReferencia: Dec.of('2.00'),
      incertidumbre: Dec.of('0.1000'), docentes, comisiones, restricciones,
    };

    const resultado = calcular(entrada);
    const sumaDocentes = resultado.docentes.reduce(
      (acumulado, d) => acumulado.add(d.horasAsignadasTotal), Dec.entero(0));
    const cobertura = resultado.coberturaFrentePct;

    expect(resultado.horasFrenteAsignadas.compareTo(resultado.horasFrenteRequeridas)).toBeLessThanOrEqual(0);
    expect(cobertura).not.toBeNull();
    expect(cobertura?.compareTo(Dec.entero(0))).toBeGreaterThanOrEqual(0);
    expect(cobertura?.compareTo(Dec.entero(100))).toBeLessThanOrEqual(0);
    expect(sumaDocentes.compareTo(
      resultado.horasFrenteAsignadas.add(resultado.horasNoDocentesAsignadas))).toBe(0);
    expect(resultado.hashEntradas).toBe(hashEntradas(entrada));
    expect(resultado.hashEntradas).toBe(calcular(entrada).hashEntradas);
    expect(resultado.comisiones).toHaveLength(25);
  });
});
