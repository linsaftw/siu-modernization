import { describe, it } from 'vitest';

// C04 Memoria privada opt-in.
// Hueco real: en src/modules/knowledge no existe el concepto de memoria de conversacion
// con opt-in por usuario (no hay flag de activacion, ni almacenamiento de memoria de
// conversacion, ni recuperacion condicionada al opt-in). Lo unico cercano es el scope
// PRIVATE de acl/alcance.ts (solo OWNER del scope) sobre fragmentos y aportes de
// conocimiento, que no es memoria opt-in. Por eso no se afirma comportamiento.

describe('C04 memoria privada opt-in', () => {
  it.todo('sin opt-in del usuario no se guarda memoria de la conversacion (motivo: feature no implementada en knowledge/)');
  it.todo('sin opt-in no se recupera memoria en una nueva conversacion (motivo: feature no implementada)');
  it.todo('con opt-in activado, solo el propietario ve su memoria (motivo: feature no implementada; scope PRIVATE existe pero no es memoria opt-in)');
  it.todo('otro usuario de la misma institucion no ve la memoria privada (motivo: feature no implementada)');
  it.todo('usuario de otra institucion/tenant no ve la memoria privada (motivo: feature no implementada)');
});
