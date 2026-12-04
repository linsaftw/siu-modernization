import { createHash } from 'node:crypto';
import type { Scope } from '../acl/alcance.js';

/**
 * Edicion comun: una sola generacion por (tenant, scope, scopeId, clave). Dos docentes que piden la misma
 * edicion obtienen la misma fila (insertIfAbsent con unique). La generacion no depende del usuario.
 */
export interface Edicion {
  readonly id: string;
  readonly tenantId: string;
  readonly scope: Scope;
  readonly scopeId: string;
  readonly disciplina: string;
  readonly claveEdicion: string;
  readonly hashEntrada: string;
  readonly generacion: number;
}

export interface AlmacenEdiciones {
  /** Inserta si no existe clave; si existe devuelve la existente (sin duplicar). */
  insertarSiNoExiste(edicion: Edicion): Promise<{ readonly edicion: Edicion; readonly creada: boolean }>;
}

export function claveEdicion(scope: Scope, scopeId: string, disciplina: string, versiones: readonly string[]): string {
  const cuerpo = [...versiones].sort().join(',');
  return `${scope}:${scopeId}:${disciplina}:${createHash('sha256').update(cuerpo, 'utf8').digest('hex').slice(0, 16)}`;
}

/** Hash de la entrada: versiones (doi+version) y fuentes ordenadas. Cambiar una fuente cambia el hash. */
export function hashEntradaEdicion(versiones: readonly string[]): string {
  return createHash('sha256').update([...versiones].sort().join('\n'), 'utf8').digest('hex');
}

export async function obtenerEdicionComun(
  almacen: AlmacenEdiciones,
  input: {
    readonly id: string;
    readonly tenantId: string;
    readonly scope: Scope;
    readonly scopeId: string;
    readonly disciplina: string;
    readonly versiones: readonly string[];
  },
): Promise<{ readonly edicion: Edicion; readonly creada: boolean }> {
  const edicion: Edicion = {
    id: input.id,
    tenantId: input.tenantId,
    scope: input.scope,
    scopeId: input.scopeId,
    disciplina: input.disciplina,
    claveEdicion: claveEdicion(input.scope, input.scopeId, input.disciplina, input.versiones),
    hashEntrada: hashEntradaEdicion(input.versiones),
    generacion: 1,
  };
  return almacen.insertarSiNoExiste(edicion);
}
