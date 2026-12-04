/**
 * Puerto de IA compartido. Ningun modulo de negocio conoce el proveedor concreto: reciben un AiProvider.
 * Contratos verificados contra ARK (ver docs/adr/0018-ark-ai-provider.md).
 */

export type RolIA = 'system' | 'user' | 'assistant';

export interface MensajeIA {
  readonly role: RolIA;
  readonly content: string;
}

export interface SolicitudIA {
  readonly messages: readonly MensajeIA[];
  /** Nombre publico ARK: 'lite' | 'flash' | 'pro'. Si se omite se usa la configuracion. */
  readonly model?: string;
  readonly temperature?: number;
  readonly maxTokens?: number;
  /** true envia response_format {type:"json_object"}; ARK no admite json_schema en este ingreso. */
  readonly jsonMode?: boolean;
  /** Cancelacion del llamador. Abortar corta la peticion HTTP y no reintenta. */
  readonly signal?: AbortSignal;
}

export interface RespuestaIA {
  readonly text: string;
  readonly model: string;
  readonly finishReason: string | null;
}

export interface AiProvider {
  readonly name: string;
  complete(req: SolicitudIA): Promise<RespuestaIA>;
  /** Emite deltas de texto. Cierra con [DONE] confirmado; cortes sin [DONE] son error. */
  stream(req: SolicitudIA): AsyncIterable<string>;
}

export type CodigoErrorIA =
  | 'config'
  | 'auth'
  | 'payment'
  | 'bad_request'
  | 'rate_limit'
  | 'timeout'
  | 'cancelled'
  | 'server'
  | 'network'
  | 'protocol'
  | 'provider';

export interface OpcionesErrorIA {
  readonly codigo: CodigoErrorIA;
  readonly mensaje: string;
  readonly status?: number;
  readonly reintentable?: boolean;
  readonly retryAfterMs?: number | undefined;
}

/** Error del provider. El mensaje nunca contiene la clave: se redacta antes de construirlo. */
export class ErrorIA extends Error {
  readonly codigo: CodigoErrorIA;
  readonly status: number | undefined;
  readonly reintentable: boolean;
  readonly retryAfterMs: number | undefined;

  constructor(opciones: OpcionesErrorIA) {
    super(opciones.mensaje);
    this.name = 'ErrorIA';
    this.codigo = opciones.codigo;
    this.status = opciones.status;
    this.reintentable = opciones.reintentable ?? false;
    this.retryAfterMs = opciones.retryAfterMs;
  }
}
