/**
 * B06 escenarios (criterio: escenarios con supuestos y sin doble conteo). Puras, sin base de datos.
 */
import { describe, expect, it } from 'vitest';
import { MAX_PERSONAS_POR_LOTE, validarPersonaRef, validarTasa } from '../../src/modules/planning/escenarios/servicio.js';

describe('B06 escenarios: validacion de supuestos y poblacion', () => {
  it('la tasa es texto decimal en [0,1] con maximo 6 decimales; nunca number de punto flotante', () => {
    expect(validarTasa('0')).toBe('0');
    expect(validarTasa('0.85')).toBe('0.85');
    expect(validarTasa('1.000000')).toBe('1.000000');
    expect(() => validarTasa(0.85)).toThrow();
    expect(() => validarTasa('1.000001')).toThrow();
    expect(() => validarTasa('1.5')).toThrow();
    expect(() => validarTasa('-0.1')).toThrow();
    expect(() => validarTasa('0.1234567')).toThrow();
    expect(() => validarTasa('0,85')).toThrow();
  });

  it('la referencia de persona es opaca y sintetica: sin espacios ni caracteres de formula', () => {
    expect(validarPersonaRef('P-0001')).toBe('P-0001');
    expect(() => validarPersonaRef('=EVIL')).toThrow();
    expect(() => validarPersonaRef('con espacio')).toThrow();
    expect(() => validarPersonaRef('x'.repeat(65))).toThrow();
  });

  it('el lote de personas tiene tope explicito', () => {
    expect(MAX_PERSONAS_POR_LOTE).toBe(5000);
  });
});
