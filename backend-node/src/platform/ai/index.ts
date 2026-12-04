import { ArkAiProvider, configArkDesdeEntorno } from './arkProvider.js';
import { OfflineAiProvider } from './offlineProvider.js';
import type { AiProvider } from './tipos.js';
import { ErrorIA } from './tipos.js';

export type { AiProvider, MensajeIA, RespuestaIA, RolIA, SolicitudIA, CodigoErrorIA } from './tipos.js';
export { ErrorIA } from './tipos.js';
export { Semaforo } from './cola.js';
export { OfflineAiProvider } from './offlineProvider.js';
export { ArkAiProvider, configArkDesdeEntorno, endpointChatArk, parsearRetryAfter, MODELOS_ARK } from './arkProvider.js';
export type { ConfigArkAi, ModeloArk, OpcionesArkAi } from './arkProvider.js';

/**
 * Fabrica desde entorno. ARK_AI_PROVIDER=offline (por defecto) o ark. Con ark exige ARK_AI_API_KEY.
 * Sin ARK_AI_PROVIDER explicito nunca se sale a la red.
 */
export function crearAiProviderDesdeEntorno(env: NodeJS.ProcessEnv = process.env): AiProvider {
  const modo = (env['ARK_AI_PROVIDER'] ?? 'offline').trim().toLowerCase();
  if (modo === 'offline') return new OfflineAiProvider();
  if (modo === 'ark') return new ArkAiProvider(configArkDesdeEntorno(env));
  throw new ErrorIA({ codigo: 'config', mensaje: 'ARK_AI_PROVIDER debe ser offline o ark' });
}
