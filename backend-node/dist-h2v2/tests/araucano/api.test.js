/**
 * Plugin araucano sin base de datos: un pool falso responde solo la resolucion de tenant y las consultas de
 * catalogo vacio. Cubre RBAC, validaciones, el gate de layout y el aislamiento por tenant sin PostgreSQL.
 * Las pruebas con pg real estan en api.db.test.ts.
 */
import Fastify, {} from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import araucanoPlugin, {} from '../../src/modules/araucano/index.js';
const TENANT = 'UASIN01';
const ADMIN = { usuario: 'admin-a', institucion: '7', roles: ['ADMIN'] };
const ANALISTA = { usuario: 'analista-a', institucion: '7', roles: ['ANALISTA'] };
/** Pool falso: registra cada consulta. Resuelve acc_institucion y catalogos vacios, nada mas. */
function poolFalso(registro) {
    return {
        connect: async () => ({
            query: async (sql, params = []) => {
                if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql)) {
                    return { rows: [], rowCount: 0 };
                }
                registro.push([sql, ...params.map(String)]);
                if (sql.includes('FROM acc_institucion')) {
                    return { rows: [{ codigo: TENANT }], rowCount: 1 };
                }
                if (sql.includes('count(*)')) {
                    return { rows: [{ n: '0' }], rowCount: 1 };
                }
                if (sql.includes('SELECT codigo, nombre, activa FROM araucano_institucion')) {
                    return { rows: [], rowCount: 0 };
                }
                if (sql.includes('FROM araucano_exportacion') && sql.includes('contenido IS NOT NULL')) {
                    return { rows: [], rowCount: 0 };
                }
                throw new Error(`consulta no esperada en la prueba sin base: ${sql.slice(0, 80)}`);
            },
            release: () => undefined,
        }),
    };
}
async function entorno(opciones = {}) {
    const consultas = [];
    const app = Fastify();
    await app.register(araucanoPlugin, {
        pool: poolFalso(consultas),
        resolveSesion: (request) => {
            const cabecera = request.headers['x-sesion-test'];
            return typeof cabecera === 'string' ? JSON.parse(cabecera) : undefined;
        },
        ...opciones,
    });
    return {
        app,
        consultas,
        pedir: async (metodo, url, sesion, cuerpo) => {
            const headers = {};
            if (sesion !== undefined) {
                headers['x-sesion-test'] = JSON.stringify(sesion);
            }
            const r = await app.inject({
                method: metodo,
                url,
                headers,
                ...(cuerpo !== undefined ? { payload: JSON.stringify(cuerpo), headers: { ...headers, 'content-type': 'application/json' } } : {}),
            });
            let json;
            try {
                json = JSON.parse(r.body);
            }
            catch {
                json = undefined;
            }
            return { status: r.statusCode, json, text: r.body };
        },
    };
}
const BASE = '/api/demo/v1/araucano';
describe('araucano plugin (sin base de datos)', () => {
    let env;
    beforeEach(async () => {
        env = await entorno({ sinteticoHabilitado: true });
    });
    afterEach(async () => {
        await env.app.close();
    });
    describe('sesion y RBAC', () => {
        it('sin sesion responde 401 en lectura y escritura', async () => {
            expect((await env.pedir('GET', `${BASE}/instituciones`, undefined)).status).toBe(401);
            expect((await env.pedir('DELETE', `${BASE}/fuente-sintetica/2027?confirmar=x`, undefined)).status).toBe(401);
        });
        it('el analista puede leer pero no escribir (403 ARAU-403-ROL)', async () => {
            const r = await env.pedir('PUT', `${BASE}/titulos/TSLIC01`, ANALISTA, { nombre: 'Licenciatura' });
            expect(r.status).toBe(403);
            expect(r.json).toMatchObject({ codigo: 'ARAU-403-ROL' });
            const lectura = await env.pedir('GET', `${BASE}/instituciones`, ANALISTA);
            expect(lectura.status).toBe(200);
        });
        it('sin institucion en la sesion responde 403 ARAU-403-INSTITUCION', async () => {
            const r = await env.pedir('GET', `${BASE}/instituciones`, { usuario: 'x', institucion: undefined, roles: ['ADMIN'] });
            expect(r.status).toBe(403);
            expect(r.json).toMatchObject({ codigo: 'ARAU-403-INSTITUCION' });
        });
        it('la lectura usa el tenant de la sesion, nunca otro', async () => {
            await env.pedir('GET', `${BASE}/instituciones`, ANALISTA);
            const consultaCatalogo = env.consultas.find((c) => c[0]?.includes('FROM araucano_institucion'));
            expect(consultaCatalogo).toBeDefined();
            expect(consultaCatalogo).toContain(TENANT);
        });
    });
    describe('catalogos', () => {
        it('GET instituciones devuelve pagina vacia del tenant', async () => {
            const r = await env.pedir('GET', `${BASE}/instituciones`, ADMIN);
            expect(r.status).toBe(200);
            expect(r.json).toEqual({ items: [], total: 0, page: 0, limit: 20 });
        });
        it('paginacion invalida responde 400 ARAU-400-PAGINA', async () => {
            const limite = await env.pedir('GET', `${BASE}/instituciones?limit=500`, ADMIN);
            expect(limite.status).toBe(400);
            expect(limite.json).toMatchObject({ codigo: 'ARAU-400-PAGINA' });
            const texto = await env.pedir('GET', `${BASE}/titulos?page=abc`, ADMIN);
            expect(texto.status).toBe(400);
            expect(texto.json).toMatchObject({ codigo: 'ARAU-400-PAGINA' });
        });
        it('codigo de catalogo con guion responde 400 ARAU-400-CODIGO', async () => {
            const r = await env.pedir('PUT', `${BASE}/instituciones/ABC-1`, ADMIN, { nombre: 'Unidad' });
            expect(r.status).toBe(400);
            expect(r.json).toMatchObject({ codigo: 'ARAU-400-CODIGO' });
        });
        it('nombre vacio responde 400 ARAU-400-NOMBRE', async () => {
            const r = await env.pedir('PUT', `${BASE}/titulos/TSLIC01`, ADMIN, { nombre: '   ' });
            expect(r.status).toBe(400);
            expect(r.json).toMatchObject({ codigo: 'ARAU-400-NOMBRE' });
        });
        it('cuerpo con tipos incorrectos responde 400 ARAU-400-CUERPO', async () => {
            const r = await env.pedir('PUT', `${BASE}/titulos/TSLIC01`, ADMIN, { nombre: 'X', activo: 'si' });
            expect(r.status).toBe(400);
            expect(r.json).toMatchObject({ codigo: 'ARAU-400-CUERPO' });
        });
    });
    describe('exportacion', () => {
        it('sin layout autorizado responde 409 ARAU-409-LAYOUT-NO-VERIFICADO', async () => {
            const r = await env.pedir('POST', `${BASE}/periodos/2027/exportaciones`, ADMIN, { archivos: [0] });
            expect(r.status).toBe(409);
            expect(r.json).toMatchObject({ codigo: 'ARAU-409-LAYOUT-NO-VERIFICADO' });
        });
        it('institucion distinta a la de la sesion responde 403 antes de cualquier otra regla', async () => {
            const r = await env.pedir('POST', `${BASE}/periodos/1999/exportaciones`, ADMIN, { archivos: [0], institucion: 'OTRA' });
            expect(r.status).toBe(403);
            expect(r.json).toMatchObject({ codigo: 'ARAU-403-INSTITUCION' });
        });
        it('periodo fuera de rango responde 400 ARAU-400-PERIODO', async () => {
            const r = await env.pedir('POST', `${BASE}/periodos/abc/exportaciones`, ADMIN, { archivos: [0] });
            expect(r.status).toBe(400);
            expect(r.json).toMatchObject({ codigo: 'ARAU-400-PERIODO' });
        });
        it('con el layout provisional permitido valida la lista de archivos y la codificacion', async () => {
            await env.app.close();
            env = await entorno({ sinteticoHabilitado: true, layoutProvisionalPermitido: true });
            const archivoNoSoportado = await env.pedir('POST', `${BASE}/periodos/2027/exportaciones`, ADMIN, { archivos: [4] });
            expect(archivoNoSoportado.status).toBe(400);
            expect(archivoNoSoportado.json).toMatchObject({ codigo: 'ARAU-400-ARCHIVO' });
            const duplicado = await env.pedir('POST', `${BASE}/periodos/2027/exportaciones`, ADMIN, { archivos: [0, 0] });
            expect(duplicado.json).toMatchObject({ codigo: 'ARAU-400-ARCHIVOS' });
            const vacio = await env.pedir('POST', `${BASE}/periodos/2027/exportaciones`, ADMIN, { archivos: [] });
            expect(vacio.json).toMatchObject({ codigo: 'ARAU-400-ARCHIVOS' });
            const codificacion = await env.pedir('POST', `${BASE}/periodos/2027/exportaciones`, ADMIN, { archivos: [0], codificacion: 'EBCDIC' });
            expect(codificacion.json).toMatchObject({ codigo: 'ARAU-400-CODIFICACION' });
        });
        it('exportacion inexistente responde 404 ARAU-404-EXPORTACION', async () => {
            const r = await env.pedir('GET', `${BASE}/exportaciones/999`, ANALISTA);
            expect(r.status).toBe(404);
            expect(r.json).toMatchObject({ codigo: 'ARAU-404-EXPORTACION' });
            const contenido = await env.pedir('GET', `${BASE}/exportaciones/999/contenido`, ANALISTA);
            expect(contenido.status).toBe(404);
        });
        it('id de exportacion no numerico responde 400 ARAU-400-ID', async () => {
            const r = await env.pedir('GET', `${BASE}/exportaciones/x1`, ANALISTA);
            expect(r.status).toBe(400);
            expect(r.json).toMatchObject({ codigo: 'ARAU-400-ID' });
        });
    });
    describe('fuente sintetica', () => {
        it('deshabilitada por defecto responde 403 ARAU-403-SINTETICO-DESHABILITADO', async () => {
            await env.app.close();
            env = await entorno();
            const r = await env.pedir('POST', `${BASE}/fuente-sintetica/2027`, ADMIN);
            expect(r.status).toBe(403);
            expect(r.json).toMatchObject({ codigo: 'ARAU-403-SINTETICO-DESHABILITADO' });
        });
        it('periodo invalido se rechaza antes de mirar la bandera', async () => {
            const r = await env.pedir('POST', `${BASE}/fuente-sintetica/1999`, ADMIN);
            expect(r.status).toBe(400);
            expect(r.json).toMatchObject({ codigo: 'ARAU-400-PERIODO' });
        });
        it('borrar sin confirmacion exacta responde 400 ARAU-400-CONFIRMACION', async () => {
            const sin = await env.pedir('DELETE', `${BASE}/fuente-sintetica/2027`, ADMIN);
            expect(sin.status).toBe(400);
            expect(sin.json).toMatchObject({ codigo: 'ARAU-400-CONFIRMACION' });
            const mala = await env.pedir('DELETE', `${BASE}/fuente-sintetica/2027?confirmar=BORRAR-SINTETICO-2026`, ADMIN);
            expect(mala.json).toMatchObject({ codigo: 'ARAU-400-CONFIRMACION' });
        });
        it('el analista no puede sembrar ni borrar (403 ARAU-403-ROL)', async () => {
            const r = await env.pedir('POST', `${BASE}/fuente-sintetica/2027`, ANALISTA);
            expect(r.status).toBe(403);
            expect(r.json).toMatchObject({ codigo: 'ARAU-403-ROL' });
        });
    });
});
//# sourceMappingURL=api.test.js.map