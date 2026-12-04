import { describe, expect, it } from 'vitest';
import { validarCrearCarrera } from '../../src/modules/catalogo/curricula-dominio.js';

describe('validacion de carrera', () => {
  it('validaEntradasDeCarrera', () => {
    expect(() => validarCrearCarrera({ codigo: '', nombre: 'x', tituloOtorgado: 'y', duracionAnios: 0 })).toThrow();
  });
});
