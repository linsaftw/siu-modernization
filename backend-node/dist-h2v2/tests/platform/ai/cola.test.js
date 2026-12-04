import { describe, expect, it } from 'vitest';
import { Semaforo } from '../../../src/platform/ai/cola.js';
import { ArkAiProvider, configArkDesdeEntorno } from '../../../src/platform/ai/arkProvider.js';
import { OfflineAiProvider, crearAiProviderDesdeEntorno } from '../../../src/platform/ai/index.js';
import { proveedorDesdeEntorno, proveedorOffline } from '../../../src/modules/knowledge/provider/proveedor.js';
describe('Semaforo', () => {
    it('concede en FIFO y reutiliza el slot liberado', async () => {
        const s = new Semaforo(1);
        const primero = await s.adquirir();
        let segundoListo = false;
        const segundo = s.adquirir().then((l) => {
            segundoListo = true;
            return l;
        });
        await Promise.resolve();
        expect(segundoListo).toBe(false);
        expect(s.pendientes).toBe(1);
        primero();
        primero(); // idempotente
        const liberarSegundo = await segundo;
        expect(s.ocupados).toBe(1);
        liberarSegundo();
        expect(s.ocupados).toBe(0);
    });
    it('una espera abortada sale de la cola y no consume slot', async () => {
        const s = new Semaforo(1);
        const tomado = await s.adquirir();
        const ctrl = new AbortController();
        const espera = s.adquirir(ctrl.signal);
        ctrl.abort(new Error('cancelado'));
        await expect(espera).rejects.toThrow('cancelado');
        expect(s.pendientes).toBe(0);
        tomado();
        const otro = await s.adquirir();
        expect(s.ocupados).toBe(1);
        otro();
    });
    it('capacidad invalida lanza RangeError', () => {
        expect(() => new Semaforo(0)).toThrow(RangeError);
    });
});
describe('OfflineAiProvider', () => {
    it('es determinista y el stream concatena al complete', async () => {
        const p = new OfflineAiProvider();
        const req = { messages: [{ role: 'user', content: 'hola datos sinteticos' }], jsonMode: true };
        const a = await p.complete(req);
        const b = await p.complete(req);
        expect(a).toEqual(b);
        expect(JSON.parse(a.text)).toMatchObject({ decision: 'offline', confidence: 0 });
        let s = '';
        for await (const d of p.stream(req))
            s += d;
        expect(s).toBe(a.text);
    });
});
describe('fabrica y adaptador de conocimiento', () => {
    it('por defecto es offline; ark sin clave falla sin revelar valores', () => {
        expect(crearAiProviderDesdeEntorno({})).toBeInstanceOf(OfflineAiProvider);
        expect(() => crearAiProviderDesdeEntorno({ ARK_AI_PROVIDER: 'ark' })).toThrow(/ARK_AI_API_KEY/);
        expect(crearAiProviderDesdeEntorno({ ARK_AI_PROVIDER: 'ark', ARK_AI_API_KEY: 'ark_sintetica' })).toBeInstanceOf(ArkAiProvider);
        expect(() => crearAiProviderDesdeEntorno({ ARK_AI_PROVIDER: 'otro' })).toThrow(/offline o ark/);
    });
    it('KNOWLEDGE_PROVIDER=offline conserva el proveedor determinista de knowledge', () => {
        expect(proveedorDesdeEntorno({ KNOWLEDGE_PROVIDER: 'offline' })).toBe(proveedorOffline);
        expect(proveedorDesdeEntorno({})).toBe(proveedorOffline);
    });
    it('KNOWLEDGE_PROVIDER=ark delega en ArkAiProvider con configuracion ARK_AI_*', () => {
        expect(() => proveedorDesdeEntorno({ KNOWLEDGE_PROVIDER: 'ark' })).toThrow(/ARK_AI_API_KEY/);
        const p = proveedorDesdeEntorno({ KNOWLEDGE_PROVIDER: 'ark', ARK_AI_API_KEY: 'ark_sintetica' });
        expect(p.nombre).toBe('ark-ai');
        expect(configArkDesdeEntorno({ ARK_AI_API_KEY: 'x' }).model).toBe('flash');
    });
});
//# sourceMappingURL=cola.test.js.map