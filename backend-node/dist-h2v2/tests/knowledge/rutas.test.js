/**
 * Rutas HTTP del modulo knowledge con fastify.inject y un pool falso en memoria.
 * El pool falso reconoce las consultas del repositorio por fragmento distintivo (datos sinteticos).
 */
import Fastify, {} from 'fastify';
import { describe, expect, it } from 'vitest';
import knowledgePlugin from '../../src/modules/knowledge/index.js';
const T1 = 't1';
const SCOPE = 'INSTITUTION';
const SID = 'inst-1';
const AUTOR = 'autor';
const REV = 'rev';
const OWNER = 'owner';
const LECTOR = 'lector';
const EXTRANJERO = 'externo';
const AQUI = '2026-12-04T12:00:00.000Z';
class FakeDb {
    membresias = new Map();
    aportes = new Map();
    epochs = new Map();
    ediciones = new Map();
    usos = new Map();
    fuentes = [];
    seq = 0;
    constructor() {
        const k = (m) => `${T1}|${SCOPE}|${SID}|${m}`;
        this.membresias.set(k(AUTOR), { rol: 'CONTRIBUTOR', revocada: false });
        this.membresias.set(k(REV), { rol: 'REVIEWER', revocada: false });
        this.membresias.set(k(OWNER), { rol: 'OWNER', revocada: false });
        this.membresias.set(k(LECTOR), { rol: 'READER', revocada: false });
    }
    async connect() {
        return {
            query: (text, values) => this.query(text, values),
            release: () => undefined,
        };
    }
    async query(text, values = []) {
        const v = values.map(String);
        if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK')
            return { rows: [] };
        if (text.includes('FROM kn_membership')) {
            const m = this.membresias.get(v.join('|'));
            return { rows: m ? [{ tenant_id: v[0], scope: v[1], scope_id: v[2], member_id: v[3], role: m.rol, revoked_at: m.revocada ? AQUI : null }] : [] };
        }
        if (text.includes('UPDATE kn_membership')) {
            const m = this.membresias.get(v.join('|'));
            if (m)
                m.revocada = true;
            return { rows: [] };
        }
        if (text.includes('INSERT INTO kn_acl_epoch')) {
            const e = (this.epochs.get(v[0] ?? '') ?? 0) + 1;
            this.epochs.set(v[0] ?? '', e);
            return { rows: [{ epoch: e }] };
        }
        if (text.includes('FROM kn_acl_epoch')) {
            const e = this.epochs.get(v[0] ?? '');
            return { rows: e === undefined ? [] : [{ epoch: e }] };
        }
        if (text.includes('INSERT INTO kn_contribution')) {
            const row = {
                id: v[0], tenant_id: v[1], scope: v[2], scope_id: v[3], author_id: v[4], body: v[5], license: v[6],
                status: 'PENDING_REVIEW', revision: 0, created_at: AQUI,
            };
            this.aportes.set(String(v[0]), row);
            return { rows: [row] };
        }
        if (text.includes('FROM kn_contribution') && text.includes("status = 'APPROVED'")) {
            const rows = [...this.aportes.values()].filter((a) => a['tenant_id'] === v[0] && a['scope'] === v[1] && a['scope_id'] === v[2] && a['status'] === 'APPROVED');
            return { rows };
        }
        if (text.includes('FROM kn_contribution') && text.includes('WHERE tenant_id = $1 AND id = $2')) {
            const a = this.aportes.get(v[1] ?? '');
            return { rows: a && a['tenant_id'] === v[0] ? [a] : [] };
        }
        if (text.includes('INSERT INTO kn_review')) {
            const clave = `${v[0]}|${v[1]}`;
            if (this.membresias.has(`review|${clave}`))
                return { rows: [] };
            this.membresias.set(`review|${clave}`, { rol: v[2] ?? '', revocada: false });
            return { rows: [{ contribution_id: v[0] }] };
        }
        if (text.startsWith('UPDATE kn_contribution') && text.includes('revision = $4')) {
            const a = this.aportes.get(v[1] ?? '');
            if (!a || a['revision'] !== Number(v[3]))
                return { rows: [] };
            a['status'] = v[2];
            a['revision'] = Number(a['revision']) + 1;
            return { rows: [{ revision: a['revision'] }] };
        }
        if (text.startsWith('UPDATE kn_contribution') && text.includes('status IN')) {
            const a = this.aportes.get(v[1] ?? '');
            if (!a || a['tenant_id'] !== v[0] || !['PENDING_REVIEW', 'APPROVED'].includes(String(a['status'])))
                return { rows: [] };
            a['status'] = v[2];
            a['revision'] = Number(a['revision']) + 1;
            return { rows: [{ revision: a['revision'] }] };
        }
        if (text.includes('INSERT INTO kn_edition')) {
            const clave = v.join('|');
            const existe = [...this.ediciones.values()].some((e) => e['tenant_id'] === v[1] && e['edition_key'] === v[5]);
            if (existe)
                return { rows: [] };
            this.ediciones.set(clave, { id: v[0], tenant_id: v[1], scope: v[2], scope_id: v[3], discipline: v[4], edition_key: v[5], input_hash: v[6], generation: v[7] });
            return { rows: [{ id: v[0] }] };
        }
        if (text.includes('FROM kn_edition')) {
            const e = [...this.ediciones.values()].find((x) => x['tenant_id'] === v[0] && x['edition_key'] === v[3]);
            return { rows: e ? [e] : [] };
        }
        if (text.startsWith('INSERT INTO kn_source ')) {
            this.fuentes.push(String(v[2]));
            return { rows: [{ id: v[0] }] };
        }
        if (text.startsWith('INSERT INTO kn_source_version'))
            return { rows: [{ id: v[0] }] };
        if (text.includes('INSERT INTO kn_usage'))
            return { rows: [] };
        if (text.includes('FROM kn_usage')) {
            const u = this.usos.get(`${v[0]}|${v[1]}`) ?? { calls: 0, tokens: 0 };
            return { rows: [{ calls: u.calls, tokens: u.tokens }] };
        }
        if (text.includes('UPDATE kn_usage')) {
            this.usos.set(`${v[0]}|${v[1]}`, { calls: Number(v[2]), tokens: Number(v[3]) });
            return { rows: [] };
        }
        void this.seq;
        throw new Error(`SQL no soportada por el pool falso: ${text.slice(0, 60)}`);
    }
}
function principalDeCabecera(request) {
    const t = request.headers['x-test-tenant'];
    const m = request.headers['x-test-member'];
    return typeof t === 'string' && typeof m === 'string' ? { tenantId: t, memberId: m } : undefined;
}
async function armar(opciones = {}) {
    const db = opciones.db ?? new FakeDb();
    const app = Fastify();
    await app.register(knowledgePlugin, {
        pool: db,
        resolverPrincipal: principalDeCabecera,
        ...(opciones.limites ? { limites: opciones.limites } : {}),
        ahora: () => new Date(AQUI),
    });
    await app.ready();
    return { app, db };
}
function cab(member) {
    return { 'x-test-tenant': T1, 'x-test-member': member };
}
const BASE = '/api/demo/v1/knowledge';
const ALCANCE = { scope: SCOPE, scopeId: SID };
async function crearAporte(app, member, body, license = 'CC-BY-4.0') {
    return app.inject({ method: 'POST', url: `${BASE}/contributions`, headers: cab(member), payload: { ...ALCANCE, body, license } });
}
describe('knowledge HTTP: autenticacion y ACL', () => {
    it('sin principal responde 401', async () => {
        const { app } = await armar();
        const r = await app.inject({ method: 'POST', url: `${BASE}/search`, payload: { ...ALCANCE, consulta: 'x' } });
        expect(r.statusCode).toBe(401);
        await app.close();
    });
    it('scope invalido responde 400', async () => {
        const { app } = await armar();
        const r = await app.inject({ method: 'POST', url: `${BASE}/search`, headers: cab(LECTOR), payload: { scope: 'PLANETA', scopeId: SID, consulta: 'x' } });
        expect(r.statusCode).toBe(400);
        await app.close();
    });
    it('sin membresia en el scope responde 403 antes de recuperar', async () => {
        const { app } = await armar();
        const r = await app.inject({ method: 'POST', url: `${BASE}/search`, headers: cab(EXTRANJERO), payload: { ...ALCANCE, consulta: 'fotosintesis' } });
        expect(r.statusCode).toBe(403);
        expect(r.json()).toMatchObject({ codigo: 'SIN_MEMBRESIA' });
        await app.close();
    });
});
describe('knowledge HTTP: aportes, revision y busqueda', () => {
    it('PII y licencia no abierta se rechazan con 422; lector no aporta (403)', async () => {
        const { app } = await armar();
        const pii = await crearAporte(app, AUTOR, 'Escribir a alumno@ejemplo.com para la clase', 'CC-BY-4.0');
        expect(pii.statusCode).toBe(422);
        expect(pii.json()).toMatchObject({ codigo: 'PII_BLOQUEADA' });
        const lic = await crearAporte(app, AUTOR, 'La fotosintesis convierte luz en energia quimica.', 'PROPIETARIA');
        expect(lic.statusCode).toBe(422);
        expect(lic.json()).toMatchObject({ codigo: 'LICENCIA_NO_PERMITIDA' });
        const lector = await crearAporte(app, LECTOR, 'La fotosintesis convierte luz en energia quimica.');
        expect(lector.statusCode).toBe(403);
        await app.close();
    });
    it('revision: el autor no se revisa a si mismo, revision vieja da 409, revisor valido aprueba', async () => {
        const { app } = await armar();
        const creado = (await crearAporte(app, AUTOR, 'La fotosintesis convierte luz en energia quimica.')).json();
        expect(creado).toMatchObject({ id: expect.any(String) });
        const url = `${BASE}/contributions/${creado.id}/reviews`;
        const propia = await app.inject({ method: 'POST', url, headers: cab(AUTOR), payload: { decision: 'APPROVE', expectedRevision: 0 } });
        // El autor es CONTRIBUTOR: no tiene rol de revision (403 antes de la regla de autor distinto).
        expect(propia.statusCode).toBe(403);
        const vieja = await app.inject({ method: 'POST', url, headers: cab(REV), payload: { decision: 'APPROVE', expectedRevision: 7 } });
        expect(vieja.statusCode).toBe(409);
        const ok = await app.inject({ method: 'POST', url, headers: cab(REV), payload: { decision: 'APPROVE', expectedRevision: 0 } });
        expect(ok.statusCode).toBe(200);
        expect(ok.json()).toMatchObject({ estado: 'APPROVED', revision: 1 });
        await app.close();
    });
    it('busqueda devuelve solo aportes aprobados; la cache responde desdeCache en la segunda llamada', async () => {
        const { app } = await armar();
        const creado = (await crearAporte(app, AUTOR, 'La fotosintesis convierte luz en energia quimica.')).json();
        await app.inject({ method: 'POST', url: `${BASE}/contributions/${creado.id}/reviews`, headers: cab(REV), payload: { decision: 'APPROVE', expectedRevision: 0 } });
        const primera = await app.inject({ method: 'POST', url: `${BASE}/search`, headers: cab(LECTOR), payload: { ...ALCANCE, consulta: 'fotosintesis' } });
        expect(primera.statusCode).toBe(200);
        expect(primera.json()).toMatchObject({ desdeCache: false, fragmentos: [{ ref: `aporte:${creado.id}` }] });
        const segunda = await app.inject({ method: 'POST', url: `${BASE}/search`, headers: cab(LECTOR), payload: { ...ALCANCE, consulta: 'fotosintesis' } });
        expect(segunda.json()).toMatchObject({ desdeCache: true });
        await app.close();
    });
    it('respuesta con claim citado; retractacion saca el aporte de la busqueda y sube epoch', async () => {
        const { app, db } = await armar();
        const creado = (await crearAporte(app, AUTOR, 'La fotosintesis convierte luz en energia quimica.')).json();
        await app.inject({ method: 'POST', url: `${BASE}/contributions/${creado.id}/reviews`, headers: cab(REV), payload: { decision: 'APPROVE', expectedRevision: 0 } });
        const resp = await app.inject({ method: 'POST', url: `${BASE}/answers`, headers: cab(LECTOR), payload: { ...ALCANCE, consulta: 'fotosintesis energia' } });
        expect(resp.json()).toMatchObject({ estado: 'SUPPORTED', claims: [{ citas: [{ ref: `aporte:${creado.id}` }] }] });
        const ret = await app.inject({ method: 'POST', url: `${BASE}/contributions/${creado.id}/retraction`, headers: cab(AUTOR) });
        expect(ret.statusCode).toBe(200);
        expect(db.epochs.get(T1)).toBeGreaterThan(0);
        const tras = await app.inject({ method: 'POST', url: `${BASE}/search`, headers: cab(LECTOR), payload: { ...ALCANCE, consulta: 'fotosintesis' } });
        expect(tras.json()).toMatchObject({ fragmentos: [] });
        await app.close();
    });
});
describe('knowledge HTTP: cuotas, ediciones, fuentes y membresias', () => {
    it('cuota de llamadas agotada responde 429', async () => {
        const { app } = await armar({ limites: { llamadasDia: 1, tokensDia: 100_000 } });
        const creado = (await crearAporte(app, AUTOR, 'La fotosintesis convierte luz en energia quimica.')).json();
        await app.inject({ method: 'POST', url: `${BASE}/contributions/${creado.id}/reviews`, headers: cab(REV), payload: { decision: 'APPROVE', expectedRevision: 0 } });
        const a = await app.inject({ method: 'POST', url: `${BASE}/answers`, headers: cab(LECTOR), payload: { ...ALCANCE, consulta: 'fotosintesis' } });
        expect(a.statusCode).toBe(200);
        const b = await app.inject({ method: 'POST', url: `${BASE}/answers`, headers: cab(LECTOR), payload: { ...ALCANCE, consulta: 'fotosintesis' } });
        expect(b.statusCode).toBe(429);
        expect(b.json()).toMatchObject({ codigo: 'CUOTA_LLAMADAS' });
        await app.close();
    });
    it('edicion comun: primera 201 y segunda 200 con la misma clave', async () => {
        const { app } = await armar();
        const payload = { ...ALCANCE, disciplina: 'biologia', versiones: ['10.1234/abc.2027@PUBLISHED'] };
        const primera = await app.inject({ method: 'POST', url: `${BASE}/editions`, headers: cab(LECTOR), payload });
        expect(primera.statusCode).toBe(201);
        const segunda = await app.inject({ method: 'POST', url: `${BASE}/editions`, headers: cab(LECTOR), payload });
        expect(segunda.statusCode).toBe(200);
        expect(segunda.json()).toMatchObject({ creada: false, claveEdicion: primera.json().claveEdicion });
        await app.close();
    });
    it('fuentes: solo OWNER ingresa registros; DOI valido crea version', async () => {
        const { app, db } = await armar();
        const registro = { doiCrudo: '10.1234/abc.2027', version: 'PUBLISHED', titulo: 'Sintetico', origen: 'FIXTURE', licencia: 'CC-BY-4.0', retractacion: 'NONE' };
        const payload = { ...ALCANCE, disciplina: 'biologia', registros: [registro] };
        const noOwner = await app.inject({ method: 'POST', url: `${BASE}/sources`, headers: cab(REV), payload });
        expect(noOwner.statusCode).toBe(403);
        const ok = await app.inject({ method: 'POST', url: `${BASE}/sources`, headers: cab(OWNER), payload });
        expect(ok.statusCode).toBe(201);
        expect(db.fuentes.length).toBe(1);
        const malo = await app.inject({ method: 'POST', url: `${BASE}/sources`, headers: cab(OWNER), payload: { ...payload, registros: [{ ...registro, origen: 'WEB' }] } });
        expect(malo.statusCode).toBe(400);
        await app.close();
    });
    it('revocar membresia (OWNER) sube epoch y el revocado queda con 403', async () => {
        const { app } = await armar();
        const lector = await app.inject({ method: 'POST', url: `${BASE}/memberships/revoke`, headers: cab(LECTOR), payload: { ...ALCANCE, memberId: LECTOR } });
        expect(lector.statusCode).toBe(403);
        const ok = await app.inject({ method: 'POST', url: `${BASE}/memberships/revoke`, headers: cab(OWNER), payload: { ...ALCANCE, memberId: LECTOR } });
        expect(ok.statusCode).toBe(200);
        expect(ok.json()).toMatchObject({ epoch: 1 });
        const tras = await app.inject({ method: 'POST', url: `${BASE}/search`, headers: cab(LECTOR), payload: { ...ALCANCE, consulta: 'fotosintesis' } });
        expect(tras.statusCode).toBe(403);
        expect(tras.json()).toMatchObject({ codigo: 'MEMBRESIA_REVOCADA' });
        await app.close();
    });
});
//# sourceMappingURL=rutas.test.js.map