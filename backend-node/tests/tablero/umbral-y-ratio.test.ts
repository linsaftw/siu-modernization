import { describe, expect, it } from 'vitest';
import { ESPEC_OFERTA, gruposOcultos, type RegOferta } from '../../src/modules/tablero/agregacion.js';
import { ratioDecimal } from '../../src/modules/tablero/dominio.js';

function oferta(materia: string, inscriptos: number): RegOferta {
  return {
    carrera: 'C1',
    materia,
    comision: 'c1',
    turno: 'MANANA',
    cupo: 40,
    inscriptos,
    docentes_requeridos: 1,
    docentes_asignados: 1,
  };
}

describe('tablero unitario: umbral k y ratio', () => {
  it('grupo en el umbral (exactamente k=5 personas) se publica', () => {
    const ocultos = gruposOcultos([oferta('MAT-Y', 5)], ESPEC_OFERTA, 5);
    expect(ocultos.size).toBe(0);
  });

  it('grupo de 4 personas bajo el umbral queda oculto (contraste)', () => {
    const ocultos = gruposOcultos([oferta('MAT-X', 4)], ESPEC_OFERTA, 5);
    expect([...ocultos]).toEqual(['MAT-X']);
  });

  it('ratio nulo con denominador cero y cuatro decimales', () => {
    expect(ratioDecimal(1n, 0n)).toBeNull();
    expect(ratioDecimal(1n, 3n)).toBe('0.3333');
  });
});
