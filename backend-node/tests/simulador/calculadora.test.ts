/**
 * Pruebas puras del calculo W03 (port de CalculadoraSimulacion). Sin base de datos.
 * Los valores esperados se derivan a mano de las reglas del oraculo Java.
 */
import { describe, expect, it } from 'vitest';
import { banda, calcular, hashEntradas } from '../../src/modules/simulador/calculadora.js';
import { Dec } from '../../src/modules/simulador/decimal.js';
import { SimuladorError } from '../../src/modules/simulador/errores.js';
import type { Comision, Docente, Entrada, Restriccion } from '../../src/modules/simulador/modelo.js';

const id = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

function docente(n: number, codigo: string, contratadas: string, reportadas: string | null): Docente {
  return {
    id: id(n), codigo, horasContratadas: Dec.of(contratadas),
    horasReportadas: reportadas === null ? null : Dec.of(reportadas),
  };
}

function comision(n: number, materia: string, letra: string, cupo: number, alumnos: number,
  frente: string, noDoc: string, docenteCodigo: string | null): Comision {
  return {
    id: id(n), materia, comision: letra, cupoMaximo: cupo, alumnosEsperados: alumnos,
    horasFrente: Dec.of(frente), horasNoDocentes: Dec.of(noDoc), docenteCodigo,
  };
}

function entradaBase(extra: Partial<Entrada> = {}): Entrada {
  return {
    nombre: 'Escenario de prueba',
    semanasDictado: 10,
    costoHoraReferencia: Dec.of('100.00'),
    incertidumbre: Dec.of('0.1000'),
    docentes: [docente(1, 'D1', '20.00', '18.00'), docente(2, 'D2', '10.00', null)],
    comisiones: [
      comision(11, 'M1', 'A', 30, 35, '6.00', '2.00', 'D1'),
      comision(12, 'M1', 'B', 30, 20, '4.00', '1.00', null),
    ],
    restricciones: [],
    ...extra,
  };
}

describe('calcular', () => {
  it('reproduce horas, cupos, banda de costo y violaciones del escenario de referencia', () => {
    const r = calcular(entradaBase());

    expect(r.sinCupoBase).toBe(5);
    expect(r.sinCupoAlto).toBe(9);
    expect(r.horasFrenteRequeridas.toPlainString()).toBe('10.00');
    expect(r.horasNoDocentesRequeridas.toPlainString()).toBe('3.00');
    expect(r.horasFrenteAsignadas.toPlainString()).toBe('6.00');
    expect(r.horasNoDocentesAsignadas.toPlainString()).toBe('2.00');
    expect(r.coberturaFrentePct?.toPlainString()).toBe('60.00');
    expect(r.coberturaNoDocentesPct?.toPlainString()).toBe('66.67');
    expect(r.horasContratadasTotal.toPlainString()).toBe('30.00');
    expect(r.horasReportadasTotal.toPlainString()).toBe('18.00');
    expect(r.docentesSinReporte).toBe(1);

    expect(r.horasAsignadasSemana.bajo.toPlainString()).toBe('7.20');
    expect(r.horasAsignadasSemana.base.toPlainString()).toBe('8.00');
    expect(r.horasAsignadasSemana.alto.toPlainString()).toBe('8.80');
    expect(r.costoContratadoBase.toPlainString()).toBe('30000.00');
    expect(r.costoAsignado.bajo.toPlainString()).toBe('7200.00');
    expect(r.costoAsignado.base.toPlainString()).toBe('8000.00');
    expect(r.costoAsignado.alto.toPlainString()).toBe('8800.00');

    expect(r.violaciones.map((v) => v.codigo)).toEqual(['SIN_CUPO', 'SIN_DOCENTE']);
    expect(r.violaciones[1]).toEqual({ codigo: 'SIN_DOCENTE', entidad: 'comision', referencia: 'M1/B' });
  });

  it('calcula utilizacion por docente y deja brecha null sin horas reportadas', () => {
    const r = calcular(entradaBase());
    const d1 = r.docentes.find((d) => d.codigo === 'D1');
    const d2 = r.docentes.find((d) => d.codigo === 'D2');

    expect(d1?.horasAsignadasTotal.toPlainString()).toBe('8.00');
    expect(d1?.utilizacionContratadaPct?.toPlainString()).toBe('40.00');
    expect(d1?.brechaReportadaVsAsignada?.toPlainString()).toBe('10.00');
    expect(d2?.horasAsignadasTotal.toPlainString()).toBe('0.00');
    expect(d2?.utilizacionContratadaPct?.toPlainString()).toBe('0.00');
    expect(d2?.brechaReportadaVsAsignada).toBeNull();
  });

  it('deja porcentajes null cuando no hay demanda y no inventa 100 %', () => {
    const r = calcular(entradaBase({ comisiones: [], docentes: [docente(1, 'D1', '5.00', null)] }));
    expect(r.coberturaFrentePct).toBeNull();
    expect(r.coberturaNoDocentesPct).toBeNull();
    expect(r.materias).toEqual([]);
  });

  it('marca comisiones insuficientes aunque la materia no tenga comisiones cargadas', () => {
    const restriccion: Restriccion = { id: id(99), tipo: 'COMISIONES_MINIMAS_MATERIA', materia: 'M9', valor: Dec.of('2') };
    const r = calcular(entradaBase({ restricciones: [restriccion] }));
    expect(r.violaciones).toContainEqual({ codigo: 'COMISIONES_INSUFICIENTES', entidad: 'materia', referencia: 'M9' });
  });

  it('rechaza un docente inexistente con 400', () => {
    const e = entradaBase({ comisiones: [comision(13, 'M2', 'A', 10, 5, '1.00', '1.00', 'NOEXISTE')] });
    expect(() => calcular(e)).toThrow(SimuladorError);
    try {
      calcular(e);
    } catch (err) {
      expect((err as SimuladorError).estado).toBe(400);
    }
  });

  it('rechaza semanas fuera de rango y comisiones duplicadas', () => {
    expect(() => calcular(entradaBase({ semanasDictado: 21 }))).toThrow('semanasDictado fuera de 1..20');
    const dup = entradaBase({ comisiones: [comision(1, 'M1', 'A', 5, 1, '1.00', '1.00', null),
      comision(2, 'M1', 'A', 5, 1, '1.00', '1.00', null)] });
    expect(() => calcular(dup)).toThrow('comision duplicada: M1/A');
  });

  it('usa la cota superior de alumnos para medir el sobre-cupo con incertidumbre', () => {
    const e = entradaBase({
      nombre: 'Escenario sobre cupo',
      docentes: [docente(1, 'DOC-01', '40.00', null)],
      comisiones: [comision(11, 'MAT-X', 'C1', 30, 28, '4.00', '2.00', 'DOC-01')],
    });
    const r = calcular(e);
    // 28 * 1.10 = 30.8 -> ceil = 31 -> 1 alumno fuera del cupo solo en el rango alto.
    expect(r.sinCupoBase).toBe(0);
    expect(r.sinCupoAlto).toBe(1);
    expect(r.violaciones).toEqual([]);
  });

  it('marca asignado supera contratado con brecha negativa y sin recomendacion', () => {
    const e = entradaBase({
      nombre: 'Escenario asignado superior',
      docentes: [docente(1, 'DOC-01', '5.00', '5.00')],
      comisiones: [comision(11, 'MAT-A', 'C1', 30, 20, '4.00', '2.00', 'DOC-01')],
    });
    const r = calcular(e);
    expect(r.violaciones.map((v) => v.codigo)).toEqual(['ASIGNADO_SUPERA_CONTRATADO']);
    expect(r.docentes[0]?.brechaReportadaVsAsignada?.toPlainString()).toBe('-1.00');
  });

  it('sobreCupoAltoUsaCotaSuperiorDeAlumnos', () => {
    const e = entradaBase({
      docentes: [docente(1, 'DOC-01', '40.00', null)],
      comisiones: [comision(11, 'MAT-X', 'C1', 30, 28, '4.00', '2.00', 'DOC-01')],
    });
    const r = calcular(e);
    expect(r.sinCupoBase).toBe(0);
    expect(r.sinCupoAlto).toBe(1);
    expect(r.violaciones).toEqual([]);
  });

  it('asignadoSuperaContratadoGeneraBanderaSinRecomendacion', () => {
    const e = entradaBase({
      docentes: [docente(1, 'DOC-01', '5.00', '5.00')],
      comisiones: [comision(11, 'MAT-A', 'C1', 30, 20, '4.00', '2.00', 'DOC-01')],
    });
    const r = calcular(e);
    expect(r.violaciones.map((v) => v.codigo)).toEqual(['ASIGNADO_SUPERA_CONTRATADO']);
    expect(r.docentes[0]?.brechaReportadaVsAsignada?.toPlainString()).toBe('-1.00');
  });
});

describe('hashEntradas', () => {
  it('es hex SHA-256 de 64 caracteres y no depende de ids ni del orden de llegada', () => {
    const a = hashEntradas(entradaBase());
    const invertida = entradaBase({ comisiones: [...entradaBase().comisiones].reverse() });
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashEntradas(invertida)).toBe(a);
  });

  it('cambia cuando cambia una entrada numerica', () => {
    const base = hashEntradas(entradaBase());
    const otro = comision(11, 'M1', 'A', 31, 35, '6.00', '2.00', 'D1');
    const cambiada = entradaBase({ comisiones: [otro, entradaBase().comisiones[1] as Comision] });
    expect(hashEntradas(cambiada)).not.toBe(base);
  });
});

describe('Dec y banda', () => {
  it('divide y redondea HALF_UP como BigDecimal', () => {
    expect(Dec.entero(2).dividir(Dec.entero(3), 2).toPlainString()).toBe('0.67');
    expect(Dec.of('0.125').setScale(2, 'HALF_UP').toPlainString()).toBe('0.13');
    expect(Dec.of('38.5').setScale(0, 'CEILING').toPlainString()).toBe('39');
    expect(Dec.of('-2.5').setScale(0, 'HALF_UP').toPlainString()).toBe('-3');
  });

  it('calcula la banda simetrica sobre el valor base', () => {
    const b = banda(Dec.of('8.00'), Dec.of('0.1000'));
    expect([b.bajo.toPlainString(), b.base.toPlainString(), b.alto.toPlainString()])
      .toEqual(['7.20', '8.00', '8.80']);
  });
});
