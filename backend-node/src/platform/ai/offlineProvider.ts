import { createHash } from 'node:crypto';
import type { AiProvider, RespuestaIA, SolicitudIA } from './tipos.js';
import { ErrorIA } from './tipos.js';

/**
 * Proveedor offline determinista para tests y modo sin red. La salida depende solo del hash de
 * (modelo + mensajes + jsonMode): misma entrada, misma salida, sin red, sin pago, sin aleatoriedad.
 */
export class OfflineAiProvider implements AiProvider {
  readonly name = 'offline-determinista';

  async complete(req: SolicitudIA): Promise<RespuestaIA> {
    comprobarCancelacion(req.signal);
    const model = req.model ?? 'flash';
    return { text: this.texto(req, model), model, finishReason: 'stop' };
  }

  async *stream(req: SolicitudIA): AsyncGenerator<string> {
    comprobarCancelacion(req.signal);
    const texto = this.texto(req, req.model ?? 'flash');
    for (let i = 0; i < texto.length; i += 8) {
      comprobarCancelacion(req.signal);
      yield texto.slice(i, i + 8);
      await Promise.resolve();
    }
  }

  private texto(req: SolicitudIA, model: string): string {
    const huella = createHash('sha256')
      .update(JSON.stringify({ model, jsonMode: req.jsonMode === true, messages: req.messages }))
      .digest('hex')
      .slice(0, 16);
    if (req.jsonMode === true) {
      return JSON.stringify({ decision: 'offline', confidence: 0, answer: `offline-${huella}` });
    }
    return `offline-${huella}`;
  }
}

function comprobarCancelacion(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new ErrorIA({ codigo: 'cancelled', mensaje: 'peticion cancelada por el llamador' });
}
