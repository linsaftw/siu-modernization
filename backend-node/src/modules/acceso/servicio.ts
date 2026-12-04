/**
 * Reglas de login y logout (port de ServicioAcceso.autenticar y cerrarSesion).
 * Errores uniformes: no distingue usuario inexistente de clave incorrecta.
 * La auditoria se escribe en su propia transaccion para que sobreviva al error de credenciales
 * (en Java no es @Transactional y la fila FALLO persiste).
 */
import { AppError } from '../../platform/http/errors.js';
import { withTransaction, type ConnectablePool } from '../../platform/db/pool.js';
import type { ClaveHasher } from './clave-hasher.js';
import type { LimitadorTasa } from './limitador-tasa.js';
import type { PrincipalAcceso } from '../../platform/auth/principal.js';
import * as repo from './repositorio.js';

export interface LimitesLogin {
  readonly loginPorIp: number;
  readonly loginPorUsuario: number;
  readonly ventanaLoginSegundos: number;
}

export const LIMITES_LOGIN_POR_DEFECTO: LimitesLogin = {
  loginPorIp: 30,
  loginPorUsuario: 20,
  ventanaLoginSegundos: 15 * 60,
};

/**
 * Limites de login configurables por entorno. Default = valores de Java (paridad).
 * LOGIN_MAX_IP y LOGIN_MAX_USUARIO deben ser enteros positivos; si no, se usa el default.
 */
export function limitesLoginDesdeEntorno(
  env: Readonly<Record<string, string | undefined>> = process.env,
): LimitesLogin {
  const entero = (valor: string | undefined, defecto: number): number => {
    if (valor === undefined || valor.trim() === '') return defecto;
    const n = Number(valor);
    return Number.isInteger(n) && n > 0 ? n : defecto;
  };
  return {
    loginPorIp: entero(env['LOGIN_MAX_IP'], LIMITES_LOGIN_POR_DEFECTO.loginPorIp),
    loginPorUsuario: entero(env['LOGIN_MAX_USUARIO'], LIMITES_LOGIN_POR_DEFECTO.loginPorUsuario),
    ventanaLoginSegundos: LIMITES_LOGIN_POR_DEFECTO.ventanaLoginSegundos,
  };
}

/** Normaliza igual que Java: recorte y minusculas en ingles. */
export function normalizarUsuario(usuario: string): string {
  return usuario.trim().toLowerCase();
}

export class ServicioAcceso {
  constructor(
    private readonly pool: ConnectablePool,
    private readonly hasher: ClaveHasher,
    private readonly limitador: LimitadorTasa,
    private readonly limites: LimitesLogin = LIMITES_LOGIN_POR_DEFECTO,
  ) {}

  async autenticar(usuarioCrudo: string, clave: string, ip: string): Promise<PrincipalAcceso> {
    const usuario = normalizarUsuario(usuarioCrudo);
    await this.limitar('login-ip', ip, this.limites.loginPorIp);
    await this.limitar('login-usuario', usuario, this.limites.loginPorUsuario);

    const fila = await withTransaction(this.pool, (tx) => repo.buscarActivoPorUsuario(tx, usuario));
    let ok: boolean;
    if (fila !== undefined) {
      ok = await this.hasher.coincide(clave, fila.claveHash);
    } else {
      await this.hasher.coincideFicticio(clave);
      ok = false;
    }

    if (!ok || fila === undefined) {
      await withTransaction(this.pool, (tx) =>
        repo.auditar(tx, null, fila?.id ?? null, 'LOGIN', 'FALLO'));
      throw new AppError(401, 'CREDENCIALES_INVALIDAS', 'Usuario o clave incorrectos.');
    }

    await withTransaction(this.pool, (tx) =>
      repo.auditar(tx, fila.institucionId, fila.id, 'LOGIN', 'OK'));
    return {
      id: fila.id,
      institucionId: fila.institucionId,
      usuario: fila.usuario,
      rol: fila.rol,
      institucionCodigo: fila.institucionCodigo,
    };
  }

  async cerrarSesion(principal: PrincipalAcceso): Promise<void> {
    await withTransaction(this.pool, (tx) =>
      repo.auditar(tx, principal.institucionId, principal.id, 'LOGOUT', 'OK'));
  }

  private async limitar(accion: string, valor: string, maximo: number): Promise<void> {
    const permitido = await this.limitador.permitir(accion, valor, maximo, this.limites.ventanaLoginSegundos * 1000);
    if (!permitido) {
      throw new AppError(429, 'DEMASIADOS_INTENTOS',
        'Demasiados intentos. Espere antes de volver a intentar.',
        { retryAfterSeconds: this.limites.ventanaLoginSegundos });
    }
  }
}
