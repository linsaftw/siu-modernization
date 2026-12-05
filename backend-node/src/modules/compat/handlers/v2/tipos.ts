import type { TxClient } from '../../../../platform/db/pool.js';
import type { OperacionCompat } from '../../operaciones.js';
import type { PropuestasStore } from '../../store/propuestasStore.js';

/**
 * Tipos del handler v2 de compat Guarani. Propios de v2 (no comparten archivo con v1).
 *
 * Estado de cada operacion:
 * - `real`: responde desde datos persistidos, forma verificada contra docs/inventory/specs/guarani_v2.json.
 * - `parcial`: responde, pero alguna parte de la forma o de la semantica no tiene fuente verificada.
 * - `gap`: 501 COMPAT_NO_IMPLEMENTADO. NO cuenta como compatible.
 */
export type EstadoHandlerV2 = 'real' | 'parcial' | 'gap';

export interface SolicitudV2 {
  /** Ruta real sin query (campo `instance` de los errores, como en el oraculo). */
  readonly ruta: string;
  readonly params: Readonly<Record<string, string>>;
  readonly query: Readonly<Record<string, string | undefined>>;
  readonly body: unknown;
}

export interface ContextoV2 {
  readonly tenantId: string;
  readonly tx: TxClient;
  readonly propuestas: PropuestasStore;
}

export type RespuestaV2 =
  | { readonly status: 200; readonly body: unknown }
  | { readonly status: 201 | 204 }
  | { readonly status: 400 | 403 | 404 | 405 | 409 | 412 | 422 | 500 | 501; readonly body: unknown; readonly tipo?: 'spring' };

export interface HandlerV2 {
  readonly op: OperacionCompat;
  readonly estado: EstadoHandlerV2;
  /** Motivo o fuente de la forma/semantica. Obligatorio: explica el estado. */
  readonly nota: string;
  readonly ejecutar: (ctx: ContextoV2, req: SolicitudV2) => Promise<RespuestaV2>;
}
