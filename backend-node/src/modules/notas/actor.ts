/**
 * Actor de notas (port de NotasActor.java). La sesion la resuelve la plataforma (acceso):
 * roles como ROLE_<ROL> y tenant como INSTITUCION_<long>. Sin sesion: 401; sin tenant o con
 * tenant invalido: 403. Nunca se confia en campos enviados por el cliente.
 *
 * Las tablas notas_* guardan el tenant como UUID determinista: UUID(0, institucion).
 */
import { errorNotas } from './errores.js';

export const ROL_ADMIN = 'ADMIN';
export const ROL_DOCENTE = 'DOCENTE';
export const ROL_ALUMNO = 'ALUMNO';

/** Datos crudos de la sesion tal como los entrega la plataforma. */
export interface SesionNotas {
  readonly usuario: string;
  /** Valor de la autoridad INSTITUCION_<x>; undefined si la sesion no trae tenant. */
  readonly institucion: string | undefined;
  readonly roles: readonly string[];
}

const LONG_MIN = -(2n ** 63n);
const LONG_MAX = 2n ** 63n - 1n;

export class NotasActor {
  constructor(
    readonly id: string,
    readonly institucion: bigint,
    readonly roles: ReadonlySet<string>,
  ) {}

  /** Tenant en la forma de las tablas notas_* (UUID(0, institucion)). */
  institucionId(): string {
    const lsb = BigInt.asUintN(64, this.institucion).toString(16).padStart(16, '0');
    return `00000000-0000-0000-${lsb.slice(0, 4)}-${lsb.slice(4)}`;
  }

  /** Tenant en la forma de inscripcion (texto con el id de institucion). */
  institucionCodigo(): string {
    return this.institucion.toString();
  }

  tiene(...rolesPermitidos: string[]): boolean {
    return rolesPermitidos.some((rol) => this.roles.has(rol));
  }

  /** Deniega por defecto: 403 ROL_NO_PERMITIDO salvo que tenga alguno de los roles. */
  exigir(...rolesPermitidos: string[]): void {
    if (!this.tiene(...rolesPermitidos)) {
      throw errorNotas(403, 'ROL_NO_PERMITIDO', 'El rol de la sesion no puede realizar esta accion.');
    }
  }
}

export function actorDesde(sesion: SesionNotas | undefined): NotasActor {
  if (sesion === undefined) {
    throw errorNotas(401, 'NO_AUTENTICADO', 'Se requiere sesion autenticada.');
  }
  if (sesion.institucion === undefined) {
    throw errorNotas(403, 'SIN_INSTITUCION', 'La sesion no tiene institucion asociada.');
  }
  if (!/^[+-]?\d+$/.test(sesion.institucion)) {
    throw errorNotas(403, 'INSTITUCION_INVALIDA', 'Tenant de sesion invalido.');
  }
  const institucion = BigInt(sesion.institucion);
  if (institucion < LONG_MIN || institucion > LONG_MAX) {
    throw errorNotas(403, 'INSTITUCION_INVALIDA', 'Tenant de sesion invalido.');
  }
  return new NotasActor(sesion.usuario, institucion, new Set(sesion.roles));
}
