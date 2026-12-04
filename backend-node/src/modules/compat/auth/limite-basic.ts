import type { ConnectablePool } from '../../../platform/db/pool.js';
import { LimitadorTasa } from '../../acceso/limitador-tasa.js';

/**
 * Limitador de fallos Basic (STRIDE H-2). Cuenta solo intentos fallidos por IP en una ventana fija.
 * Reusa LimitadorTasa (acceso), persistido en PostgreSQL. Un fallo que excede el maximo => 429.
 * Las credenciales validas no se cuentan ni se bloquean (no cambia el acceso legitimo).
 */
export interface ConfigLimiteBasic {
  readonly maximoFallos: number;
  readonly ventanaMs: number;
}

export const LIMITE_BASIC_DEFECTO: ConfigLimiteBasic = { maximoFallos: 10, ventanaMs: 900_000 };

/** COMPAT_BASIC_MAX_FALLOS (entero > 0, default 10) y COMPAT_BASIC_VENTANA_S (segundos, default 900). */
export function configLimiteBasicDesdeEntorno(env: NodeJS.ProcessEnv): ConfigLimiteBasic {
  const maximo = Number(env['COMPAT_BASIC_MAX_FALLOS']);
  const ventanaS = Number(env['COMPAT_BASIC_VENTANA_S']);
  return {
    maximoFallos: Number.isInteger(maximo) && maximo > 0 ? maximo : LIMITE_BASIC_DEFECTO.maximoFallos,
    ventanaMs: Number.isInteger(ventanaS) && ventanaS > 0 ? ventanaS * 1000 : LIMITE_BASIC_DEFECTO.ventanaMs,
  };
}

export type PermitirIntento = (accion: string, valor: string, maximo: number, ventanaMs: number) => Promise<boolean>;

export function permitirIntentoDesde(pool: ConnectablePool): PermitirIntento {
  const limitador = new LimitadorTasa(pool);
  return (accion, valor, maximo, ventanaMs) => limitador.permitir(accion, valor, maximo, ventanaMs);
}

/** Registra un fallo Basic para la IP. false => ya excedido: responder 429 en lugar de 401. */
export function registrarFalloBasic(permitir: PermitirIntento, ip: string, cfg: ConfigLimiteBasic): Promise<boolean> {
  return permitir('compat-basic-fallo', ip, cfg.maximoFallos, cfg.ventanaMs);
}
