/** Reglas puras de exportacion A01 (validacion, render, codificacion, hash). Sin base de datos. */
import { describe, expect, it } from 'vitest';
import { validarPeriodo, type DetalleError } from '../../src/modules/araucano/dominio.js';
import { codificarArchivo, sha256Hex, validarFuente, valoresFila } from '../../src/modules/araucano/exportacion.js';
import {
  INSTITUCIONES,
  TITULOS,
  generarFuente,
  type FuenteRegistro,
} from '../../src/modules/araucano/fuenteSintetica.js';

const periodo = validarPeriodo(2027);
const instituciones = new Set(INSTITUCIONES);
const titulos = new Set(TITULOS);

function fila(parcial: Partial<FuenteRegistro> & Pick<FuenteRegistro, 'archivo' | 'alumnoId'>): FuenteRegistro {
  return {
    seq: 1, codigoTitulo: null, anioIngreso: null, fechaEgreso: null, formaIngreso: null,
    unidadAcademica: null, dependenciaIngreso: null, dependenciaEgreso: null, tipo: null, fecha: null,
    codigoActividad: null, anioCursada: null, dependenciaCursada: null, ...parcial,
  };
}

describe('sha256', () => {
  it('coincide con el digest SHA-256 del texto vacio', () => {
    expect(sha256Hex(Buffer.alloc(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
});

describe('valoresFila', () => {
  it('renderiza las columnas del archivo 1 en el orden de dominio', () => {
    const v = valoresFila(1, fila({ archivo: 1, alumnoId: 'ALU-000001', codigoTitulo: 'TSLIC01',
      anioIngreso: 2025, fechaEgreso: null, formaIngreso: 'INGRESO_DIRECTO', unidadAcademica: 'UASIN01',
      dependenciaIngreso: 'UASIN02', dependenciaEgreso: null }));
    expect(v).toEqual(['ALU-000001', 'TSLIC01', '2025', '', 'INGRESO_DIRECTO', 'UASIN01', 'UASIN02', '']);
  });
});

describe('validarFuente', () => {
  it('la fuente sintetica generada pasa todas las reglas de los archivos 0, 1, 2, 3 y 13', () => {
    const filas = generarFuente(periodo);
    for (const archivo of [0, 1, 2, 3, 13]) {
      const porArchivo = filas.filter((r) => r.archivo === archivo);
      expect(validarFuente(periodo, archivo, porArchivo, instituciones, titulos)).toEqual([]);
    }
  });

  it('detecta separador en un dato de actividad', () => {
    const errs = validarFuente(periodo, 2,
      [fila({ archivo: 2, alumnoId: 'ALU-000001', tipo: 'PROMOCION', fecha: '2027-05-01', codigoActividad: 'A|B' })],
      instituciones, titulos);
    expect(errs.map((e) => e.codigo)).toContain('CAMPO_CON_SEPARADOR');
  });

  it('detecta codigo de titulo inexistente y fecha fuera del periodo', () => {
    const errs = validarFuente(periodo, 1,
      [fila({ archivo: 1, alumnoId: 'ALU-000001', codigoTitulo: 'NOEXISTE', anioIngreso: 2025,
        formaIngreso: 'INGRESO_DIRECTO', unidadAcademica: 'UASIN01', dependenciaIngreso: 'UASIN01' })],
      instituciones, titulos);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ archivo: 1, fila: 1, campo: 'codigo_titulo', codigo: 'CATALOGO_INEXISTENTE' });

    const fechaMala = validarFuente(periodo, 2,
      [fila({ archivo: 2, alumnoId: 'ALU-000001', tipo: 'PROMOCION', fecha: '2026-01-15', codigoActividad: 'X1' })],
      instituciones, titulos);
    expect(fechaMala.map((e) => e.codigo)).toEqual(['FECHA_FUERA_DE_PERIODO']);
  });

  it('exige año de cursada igual o anterior al periodo solo para cursadas', () => {
    const errs = validarFuente(periodo, 3,
      [fila({ archivo: 3, alumnoId: 'ALU-000001', tipo: 'CURSADA_APROBADA', anioCursada: 2028,
        dependenciaCursada: 'UASIN01' })],
      instituciones, titulos);
    expect(errs.map((e) => e.codigo)).toEqual(['ANIO_CURSADA_INVALIDO']);
    const ausente = validarFuente(periodo, 3,
      [fila({ archivo: 3, alumnoId: 'ALU-000001', tipo: 'AUSENTE', anioCursada: 2028 })], instituciones, titulos);
    expect(ausente).toEqual([]);
  });
});

describe('codificarArchivo', () => {
  it('UTF-8 termina cada linea con CRLF y separa por |', () => {
    const errs: DetalleError[] = [];
    const bytes = codificarArchivo(13, [fila({ archivo: 13, alumnoId: 'ALU-000001', tipo: 'EXTRANJERO' })],
      'UTF-8', errs);
    expect(bytes.toString('utf8')).toBe('ALU-000001|EXTRANJERO\r\n');
    expect(errs).toEqual([]);
  });

  it('ISO-8859-1 rechaza caracteres fuera de su repertorio con CARACTER_NO_CODIFICABLE', () => {
    const errs: DetalleError[] = [];
    codificarArchivo(13, [fila({ archivo: 13, alumnoId: 'ALU-000001', tipo: 'EXTRANJERO' })], 'ISO-8859-1', errs);
    expect(errs).toEqual([]);
    const errs2: DetalleError[] = [];
    codificarArchivo(13, [fila({ archivo: 13, alumnoId: 'ALU-000001', tipo: '€' })], 'ISO-8859-1', errs2);
    expect(errs2.map((e) => e.codigo)).toEqual(['CARACTER_NO_CODIFICABLE']);
  });
});
