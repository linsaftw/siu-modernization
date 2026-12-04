import { describe, expect, it } from 'vitest';
import { detectarPii, categoriasPii, redactarTextoPii } from '../../src/modules/knowledge/pii.js';
import { detectarPii as detectarAportes, redactarPii } from '../../src/modules/knowledge/memoria/aportes.js';

const CASOS: readonly { texto: string; limpio: boolean }[] = [
  { texto: 'escribime a alumno.sintetico@example.com', limpio: false },
  { texto: 'CUIL 20-12345678-9', limpio: false },
  { texto: 'CUIL sin guiones 20123456789', limpio: false },
  { texto: 'DNI 12345678', limpio: false },
  { texto: 'llamar al +54 11 5555 1234', limpio: false },
  { texto: 'Consulta general sobre el calendario academico 2027', limpio: true },
  { texto: 'La comision C1 abre 30 cupos en el turno 2', limpio: true },
];

describe('STRIDE H-5: un solo detector de PII para aportes y para el endpoint de conocimiento', () => {
  it.each(CASOS)('ambos puntos de entrada coinciden: $texto', ({ texto, limpio }) => {
    expect(detectarPii(texto) === null).toBe(limpio);
    expect(detectarAportes(texto).length === 0).toBe(limpio);
    expect(categoriasPii(texto)).toEqual(detectarAportes(texto));
  });

  it('CUIL sin guiones se bloquea igual que con guiones (antes solo bloqueaba aportes)', () => {
    expect(detectarPii('20123456789')).not.toBeNull();
    expect(detectarPii('20-12345678-9')).toBe('cuil');
  });

  it('la redaccion no deja rastro de los datos y usa marcadores', () => {
    const r = redactarTextoPii('mail a@b.co, CUIL 20123456789, DNI 12345678');
    expect(r).not.toMatch(/a@b\.co|20123456789|12345678/);
    expect(r).toContain('[EMAIL]');
    expect(redactarPii('mail a@b.co')).toBe('mail [EMAIL]');
  });
});
