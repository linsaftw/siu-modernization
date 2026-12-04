import Fastify, {} from 'fastify';
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import factoryPlugin, { BASE_FABRICA } from '../../src/modules/factory/index.js';
const ADMIN = { subject: 'admin-demo', tenantId: 'DEMO-UNIV', roles: ['ROLE_ADMIN'] };
const DOCENTE = { subject: 'docente-demo', tenantId: 'DEMO-UNIV', roles: ['ROLE_DOCENTE'] };
const INFORME_SINTETICO = {
    source: 'fixture-sintetico',
    run_id: 'run-sintetico-01',
    state: 'CLOSED',
    open_attempts: [],
    errors: [],
    metrics: {
        attempts_total: 4,
        attempts_closed: 4,
        attempts_open: 0,
        peak_distinct_agents: 2,
        wall_seconds: 120,
        agent_seconds: 300,
        cost: { status: 'unknown', known_total: '0', unknown_count: 4 },
        budget: { limit: null, exceeded: null },
        duplicate_events: 0,
    },
};
let base;
let app;
beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'factory-test-'));
});
afterEach(async () => {
    await app?.close();
    app = undefined;
    await rm(base, { recursive: true, force: true });
});
async function armar(sesion, directorio = base) {
    const instancia = Fastify();
    await instancia.register(factoryPlugin, { principal: () => sesion, directorio });
    app = instancia;
    return instancia;
}
async function crearRun(nombre, contenido) {
    const dir = join(base, nombre);
    await mkdir(dir, { recursive: true });
    if (contenido.informe !== undefined)
        await writeFile(join(dir, 'informe.json'), contenido.informe);
    if (contenido.ledger !== undefined)
        await writeFile(join(dir, 'ledger.jsonl'), contenido.ledger);
    return dir;
}
const LEDGER_TRES_EVENTOS = [
    '{"run_id":"run-sintetico-01","type":"RUN_CREATED"}',
    '',
    'esto no es json',
    '{"run_id":"run-sintetico-01","type":"ATTEMPT_OPENED"}',
    '[1,2]',
    '{"run_id":"run-sintetico-01","type":"ATTEMPT_CLOSED"}',
].join('\n');
describe('acceso por rol', () => {
    it('sin sesion responde 401 en las tres rutas', async () => {
        const instancia = await armar(null);
        for (const ruta of ['estado', 'ledger', 'metricas']) {
            const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/${ruta}` });
            expect(respuesta.statusCode, ruta).toBe(401);
        }
    });
    it('sesion sin ROLE_ADMIN responde 403', async () => {
        const instancia = await armar(DOCENTE);
        const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/estado` });
        expect(respuesta.statusCode).toBe(403);
        expect(respuesta.json()).toEqual({ codigo: 'PROHIBIDO', mensaje: 'se requiere rol administrador' });
    });
});
describe('sin artefactos', () => {
    it('directorio inexistente: 200 con disponible false, sin error de servidor', async () => {
        const instancia = await armar(ADMIN, join(base, 'no-existe'));
        const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/estado` });
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.json()).toMatchObject({ disponible: false, run_id: null, informe: null });
    });
    it('ignora carpetas con nombre invalido o sin artefactos', async () => {
        await mkdir(join(base, '.oculto'), { recursive: true });
        await mkdir(join(base, 'vacio'), { recursive: true });
        const instancia = await armar(ADMIN);
        const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/estado` });
        expect(respuesta.json()).toMatchObject({ disponible: false, run_id: null });
    });
});
describe('estado y metricas', () => {
    it('devuelve el informe del run mas reciente sin transformarlo', async () => {
        await crearRun('run-antiguo', { informe: JSON.stringify({ ...INFORME_SINTETICO, run_id: 'antiguo' }) });
        const nuevo = await crearRun('run-sintetico-01', { informe: JSON.stringify(INFORME_SINTETICO) });
        const futuro = new Date(Date.now() + 60_000);
        await utimes(join(nuevo, 'informe.json'), futuro, futuro);
        const instancia = await armar(ADMIN);
        const estado = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/estado` });
        expect(estado.statusCode).toBe(200);
        expect(estado.json()).toEqual({
            disponible: true,
            run_id: 'run-sintetico-01',
            motivo: null,
            informe: INFORME_SINTETICO,
        });
    });
    it('metricas expone source y el bloque metrics', async () => {
        await crearRun('run-sintetico-01', { informe: JSON.stringify(INFORME_SINTETICO) });
        const instancia = await armar(ADMIN);
        const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/metricas` });
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.json()).toMatchObject({
            disponible: true,
            source: 'fixture-sintetico',
            metricas: INFORME_SINTETICO.metrics,
        });
    });
    it('informe corrupto: disponible false con motivo, sin filtrar contenido', async () => {
        await crearRun('run-roto', { informe: '{no json' });
        const instancia = await armar(ADMIN);
        const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/estado` });
        expect(respuesta.json()).toMatchObject({
            disponible: false,
            run_id: 'run-roto',
            motivo: 'informe.json no es JSON valido',
            informe: null,
        });
    });
    it('origen fuera de la lista blanca no se sirve', async () => {
        await crearRun('run-raro', { informe: JSON.stringify({ ...INFORME_SINTETICO, source: 'otro' }) });
        const instancia = await armar(ADMIN);
        const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/metricas` });
        expect(respuesta.json()).toMatchObject({ disponible: false, motivo: 'origen desconocido en informe.json' });
    });
});
describe('ledger paginado', () => {
    it('cuenta eventos validos, descarta lineas invalidas y pagina', async () => {
        await crearRun('run-sintetico-01', { ledger: LEDGER_TRES_EVENTOS });
        const instancia = await armar(ADMIN);
        const primera = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/ledger?limit=2` });
        const cuerpo = primera.json();
        expect(primera.statusCode).toBe(200);
        expect(cuerpo.total).toBe(3);
        expect(cuerpo.invalidas).toBe(2);
        expect(cuerpo.eventos).toEqual([
            { run_id: 'run-sintetico-01', type: 'RUN_CREATED' },
            { run_id: 'run-sintetico-01', type: 'ATTEMPT_OPENED' },
        ]);
        const segunda = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/ledger?offset=2&limit=2` });
        expect(segunda.json()).toMatchObject({
            total: 3,
            eventos: [{ run_id: 'run-sintetico-01', type: 'ATTEMPT_CLOSED' }],
        });
    });
    it('run sin ledger: disponible false', async () => {
        await crearRun('run-solo-informe', { informe: JSON.stringify(INFORME_SINTETICO) });
        const instancia = await armar(ADMIN);
        const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/ledger` });
        expect(respuesta.json()).toMatchObject({ disponible: false, eventos: [], total: 0 });
    });
    it('rechaza limit fuera de rango y query no numerica con 400', async () => {
        await crearRun('run-sintetico-01', { ledger: LEDGER_TRES_EVENTOS });
        const instancia = await armar(ADMIN);
        for (const url of ['limit=0', 'limit=501', 'limit=abc', 'offset=-1', 'offset=1e3']) {
            const respuesta = await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/ledger?${url}` });
            expect(respuesta.statusCode, url).toBe(400);
            expect(respuesta.json()).toMatchObject({ codigo: 'SOLICITUD_INVALIDA' });
        }
    });
    it('no escribe ni crea archivos en el directorio de artefactos', async () => {
        await crearRun('run-sintetico-01', { ledger: LEDGER_TRES_EVENTOS, informe: JSON.stringify(INFORME_SINTETICO) });
        const instancia = await armar(ADMIN);
        await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/ledger` });
        await instancia.inject({ method: 'GET', url: `${BASE_FABRICA}/estado` });
        const respuesta = await instancia.inject({ method: 'POST', url: `${BASE_FABRICA}/estado` });
        expect(respuesta.statusCode).toBe(404);
    });
});
//# sourceMappingURL=plugin.test.js.map