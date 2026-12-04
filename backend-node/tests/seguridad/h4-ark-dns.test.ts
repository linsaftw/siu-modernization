import { describe, expect, it } from 'vitest';
import { ArkAiProvider, type ConfigArkAi } from '../../src/platform/ai/arkProvider.js';
import { ErrorIA, type SolicitudIA } from '../../src/platform/ai/tipos.js';
import { verificarDestinoResuelto } from '../../src/modules/knowledge/ingesta/ssrf.js';

const cfg: ConfigArkAi = {
  baseUrl: 'https://ai.arkflame.com', apiKey: 'ark_test_clave_sintetica_0001', model: 'flash',
  timeoutMs: 2000, maxConcurrency: 2, maxRetries: 0,
};
const pedido: SolicitudIA = { messages: [{ role: 'user', content: 'hola' }], model: 'lite' };

function contadorFetch(): { fetchImpl: typeof fetch; llamadas: () => number } {
  let n = 0;
  const fetchImpl = (async () => {
    n++;
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], usage: {} }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;
  return { fetchImpl, llamadas: () => n };
}

describe('STRIDE H-4: ARK rechaza destinos que resuelven a IP privada (DNS rebinding)', () => {
  it('host publico que resuelve a 10.x o a metadata: no se llama a fetch y el error es de configuracion', async () => {
    for (const ip of ['10.0.0.5', '169.254.169.254', '127.0.0.1', '::1', '192.168.1.10']) {
      const { fetchImpl, llamadas } = contadorFetch();
      const prov = new ArkAiProvider(cfg, {
        fetchImpl,
        verificarDestino: (url) => verificarDestinoResuelto(url, async () => [ip]),
      });
      await expect(prov.complete(pedido)).rejects.toBeInstanceOf(ErrorIA);
      expect(llamadas(), `fetch no debe llamarse para ${ip}`).toBe(0);
    }
  });

  it('una sola IP privada entre varias resueltas basta para rechazar', async () => {
    const { fetchImpl, llamadas } = contadorFetch();
    const prov = new ArkAiProvider(cfg, {
      fetchImpl,
      verificarDestino: (url) => verificarDestinoResuelto(url, async () => ['93.184.216.34', '10.1.2.3']),
    });
    await expect(prov.complete(pedido)).rejects.toBeInstanceOf(ErrorIA);
    expect(llamadas()).toBe(0);
  });

  it('IP publica: la llamada procede', async () => {
    const { fetchImpl, llamadas } = contadorFetch();
    const prov = new ArkAiProvider(cfg, {
      fetchImpl,
      verificarDestino: (url) => verificarDestinoResuelto(url, async () => ['93.184.216.34']),
    });
    await prov.complete(pedido);
    expect(llamadas()).toBe(1);
  });

  it('sin verificador inyectado y con fetchImpl propio no se resuelve DNS (tests offline)', async () => {
    const { fetchImpl, llamadas } = contadorFetch();
    await new ArkAiProvider(cfg, { fetchImpl }).complete(pedido);
    expect(llamadas()).toBe(1);
  });
});
