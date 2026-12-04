import { describe, expect, it } from 'vitest';
import { ArkAiProvider, type ConfigArkAi, type EventoAuditoriaIA } from '../../src/platform/ai/arkProvider.js';
import { ErrorIA, type SolicitudIA } from '../../src/platform/ai/tipos.js';

const CLAVE = 'ark_test_clave_sintetica_0001';
const cfg: ConfigArkAi = { baseUrl: 'https://ai.arkflame.com', apiKey: CLAVE, model: 'flash', timeoutMs: 2000, maxConcurrency: 2, maxRetries: 0 };
const SECRETO = 'texto-confidencial-del-prompt';
const pedido: SolicitudIA = { messages: [{ role: 'user', content: SECRETO }], model: 'lite' };

const ok = (async () =>
  new Response(JSON.stringify({ choices: [{ message: { content: 'hola' }, finish_reason: 'stop' }] }), {
    status: 200, headers: { 'content-type': 'application/json' },
  })) as unknown as typeof fetch;
const falla401 = (async () => new Response('{"error":{"message":"x"}}', { status: 401 })) as unknown as typeof fetch;

describe('STRIDE H-6: auditoria de llamadas a ARK', () => {
  it('emite un evento por llamada exitosa, sin prompt ni credenciales', async () => {
    const eventos: EventoAuditoriaIA[] = [];
    await new ArkAiProvider(cfg, { fetchImpl: ok, auditar: (e) => eventos.push(e) }).complete(pedido);
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ metodo: 'complete', modelo: expect.any(String), resultado: 'ok', caracteresPrompt: SECRETO.length });
    const texto = JSON.stringify(eventos[0]);
    expect(texto).not.toContain(SECRETO);
    expect(texto).not.toContain(CLAVE);
    expect(eventos[0]?.duracionMs).toBeGreaterThanOrEqual(0);
  });

  it('en error emite resultado=error con el codigo y relanza el mismo error', async () => {
    const eventos: EventoAuditoriaIA[] = [];
    const prov = new ArkAiProvider(cfg, { fetchImpl: falla401, auditar: (e) => eventos.push(e) });
    await expect(prov.complete(pedido)).rejects.toBeInstanceOf(ErrorIA);
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ resultado: 'error', codigoError: 'auth' });
  });

  it('un receptor de auditoria que falla no rompe la llamada', async () => {
    const prov = new ArkAiProvider(cfg, { fetchImpl: ok, auditar: () => { throw new Error('sumidero caido'); } });
    await expect(prov.complete(pedido)).resolves.toMatchObject({ text: 'hola' });
  });
});
