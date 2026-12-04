/**
 * Port de backend/src/test/java/ar/linsaftw/demo/preinscripcion/PreinscripcionApiIntegracionTest.java
 * (9 metodos) sobre PostgreSQL real. Requiere DATABASE_URL con las migraciones Flyway del backend Java
 * aplicadas (V300 en adelante). Sin DATABASE_URL se omite con motivo explicito; no se simula la DB.
 *
 * Diferencia de harness: la identidad llega por cabecera x-titular (el plugin recibe resolveTitular).
 * El CSRF y la cookie de sesion pertenecen a acceso/plataforma y no se prueban aca.
 */
import Fastify, {} from 'fastify';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { createPool } from '../../src/platform/db/pool.js';
import preinscripcionPlugin, { BASE_PREINSCRIPCION } from '../../src/modules/preinscripcion/index.js';
const DATABASE_URL = process.env['DATABASE_URL'];
const HAY_DB = DATABASE_URL !== undefined && DATABASE_URL !== '';
const BASE = BASE_PREINSCRIPCION;
const PERIODO = '2027-1';
const PROGRAMA = 'PROG-SINT-01';
describe.skipIf(!HAY_DB)('PreinscripcionApiIntegracionTest (PostgreSQL real)', () => {
    let app;
    let pool;
    beforeAll(async () => {
        const database = {
            url: DATABASE_URL,
            poolMax: 10,
            idleTimeoutMs: 1_000,
            connectionTimeoutMs: 5_000,
            statementTimeoutMs: 15_000,
        };
        pool = createPool(database);
        app = Fastify();
        await app.register(preinscripcionPlugin, {
            pool,
            resolveTitular: (request) => {
                const cabecera = request.headers['x-titular'];
                return typeof cabecera === 'string' ? cabecera : undefined;
            },
        });
        await app.ready();
    });
    afterAll(async () => {
        await app.close();
        await pool.end();
    });
    const cuerpo = (valor) => JSON.stringify(valor);
    async function crear(titular) {
        return inyectar('POST', BASE, titular, { periodo: PERIODO, programa: PROGRAMA });
    }
    async function guardar(titular, id, paso, version, campos) {
        return inyectar('PUT', `${BASE}/${id}/pasos/${paso}`, titular, { version, campos });
    }
    async function enviar(titular, id, version) {
        return inyectar('POST', `${BASE}/${id}/enviar`, titular, { version });
    }
    async function inyectar(metodo, url, titular, payload) {
        const headers = {};
        if (titular !== undefined) {
            headers['x-titular'] = titular;
        }
        if (payload !== undefined) {
            headers['content-type'] = 'application/json';
        }
        const r = await app.inject({
            method: metodo,
            url,
            headers,
            ...(payload === undefined ? {} : { payload: cuerpo(payload) }),
        });
        return { status: r.statusCode, body: r.body, json: r.body.startsWith('{') || r.body.startsWith('[') ? JSON.parse(r.body) : undefined };
    }
    async function completarBorrador(titular, id) {
        const pasos = [
            ['datos_personales', {
                    apellido: 'Pérez Sintético', nombre: 'Lucía', tipo_documento: 'DNI',
                    numero_documento: '30111222', fecha_nacimiento: '1990-05-14',
                }],
            ['contacto', {
                    email: 'aspirante.sintetico@example.test', telefono: '+54 11 5555-0101',
                    domicilio_calle: 'Calle Ficticia', domicilio_numero: '123',
                    localidad: 'Ciudad Demo', codigo_postal: 'C1043AAB',
                }],
            ['formacion', {
                    turno: 'TARDE', titulo_secundario: true,
                    institucion_secundaria: 'Escuela Sintética N.º 1', anio_egreso_secundario: '2008',
                }],
            ['documentacion', { acepta_datos: true, acepta_veracidad: true, observaciones: '' }],
            ['revision', {}],
        ];
        let version = 0;
        for (const [paso, campos] of pasos) {
            const r = await guardar(titular, id, paso, version, campos);
            expect(r.status).toBe(200);
            version = r.json.version;
        }
        return version;
    }
    it('crearEsIdempotentePorPeriodoYPrograma', async () => {
        const titular = 'aspirante-idempotente';
        const primera = await crear(titular);
        expect(primera.status).toBe(201);
        const segunda = await crear(titular);
        expect(segunda.status).toBe(200);
        expect(segunda.json.id).toBe(primera.json.id);
        const lista = await inyectar('GET', BASE, titular);
        expect(lista.body).toContain(primera.json.id);
    });
    it('autosaveConVersionVieja_devuelveConflictoConVersionActual', async () => {
        const titular = 'aspirante-version';
        const id = (await crear(titular)).json.id;
        const ok = await guardar(titular, id, 'datos_personales', 0, { apellido: 'Pérez', nombre: 'Lucía' });
        expect(ok.status).toBe(200);
        expect(ok.json.version).toBe(1);
        const viejo = await guardar(titular, id, 'datos_personales', 0, { fecha_nacimiento: '1990-05-14' });
        expect(viejo.status).toBe(409);
        expect(viejo.json.versionActual).toBe(1);
    });
    it('camposDeDistintosPasosSeFusionanSinPerderse', async () => {
        const titular = 'aspirante-fusion';
        const id = (await crear(titular)).json.id;
        const primero = await guardar(titular, id, 'datos_personales', 0, { apellido: 'Pérez' });
        const segundo = await guardar(titular, id, 'contacto', primero.json.version, { localidad: 'Ciudad Demo' });
        const lectura = await inyectar('GET', `${BASE}/${id}`, titular);
        expect(lectura.status).toBe(200);
        expect(lectura.json.campos.apellido).toBe('Pérez');
        expect(lectura.json.campos.localidad).toBe('Ciudad Demo');
        expect(lectura.json.version).toBe(2);
        expect(segundo.json.version).toBe(2);
    });
    it('formatoInvalidoSeRechazaYNoSeGuarda', async () => {
        const titular = 'aspirante-validacion';
        const id = (await crear(titular)).json.id;
        const r = await guardar(titular, id, 'contacto', 0, { email: 'no-es-correo-xyz' });
        expect(r.status).toBe(422);
        expect(r.json.errores.email).toBeTruthy();
        const lectura = await inyectar('GET', `${BASE}/${id}`, titular);
        expect(lectura.body).not.toContain('no-es-correo-xyz');
        expect(lectura.json.version).toBe(0);
    });
    it('reanudarDevuelveCamposPasosPendientesYVersion', async () => {
        const titular = 'aspirante-reanudar';
        const id = (await crear(titular)).json.id;
        await guardar(titular, id, 'datos_personales', 0, { apellido: 'Gómez' });
        const reanudado = await inyectar('GET', BASE, titular);
        expect(reanudado.status).toBe(200);
        expect(reanudado.body).toContain(id);
        const detalle = await inyectar('GET', `${BASE}/${id}`, titular);
        expect(detalle.json.estado).toBe('BORRADOR');
        expect(detalle.json.listoParaEnviar).toBe(false);
        expect(detalle.json.pasos[0].pendientes).toEqual(expect.arrayContaining(['nombre', 'numero_documento']));
    });
    it('enviarValidaCompletitudYDevuelveConfirmacionSinDobleEnvio', async () => {
        const titular = 'aspirante-envio';
        const id = (await crear(titular)).json.id;
        const version = await completarBorrador(titular, id);
        const primero = await enviar(titular, id, version);
        expect(primero.status).toBe(200);
        const codigo = primero.json.confirmacion.codigo;
        expect(codigo.startsWith('PRE-2')).toBe(true);
        expect(primero.json.reenvio).toBe(false);
        const segundo = await enviar(titular, id, version);
        expect(segundo.status).toBe(200);
        expect(segundo.json.confirmacion.codigo).toBe(codigo);
        expect(segundo.json.reenvio).toBe(true);
        const tardio = await enviar(titular, id, version + 7);
        expect(tardio.json.confirmacion.codigo).toBe(codigo);
        const cambioPostEnvio = await guardar(titular, id, 'contacto', version, { localidad: 'Otra' });
        expect(cambioPostEnvio.status).toBe(409);
        const confirmacion = await inyectar('GET', `${BASE}/${id}/confirmacion`, titular);
        expect(confirmacion.status).toBe(200);
        expect(confirmacion.json.verificacion.coincide).toBe(true);
        expect(confirmacion.json.verificacion.algoritmo).toBe('SHA-256');
    });
    it('enviarIncompletoDevuelveErroresPorCampo', async () => {
        const titular = 'aspirante-incompleto';
        const id = (await crear(titular)).json.id;
        const r = await enviar(titular, id, 0);
        expect(r.status).toBe(422);
        expect(r.json.errores.apellido).toBeTruthy();
        expect(r.json.errores.acepta_datos).toBeTruthy();
    });
    it('otroAspiranteNoPuedeLeerNiModificarElBorrador', async () => {
        const dueno = 'aspirante-dueno';
        const ajeno = 'aspirante-ajeno';
        const id = (await crear(dueno)).json.id;
        expect((await inyectar('GET', `${BASE}/${id}`, ajeno)).status).toBe(404);
        expect((await guardar(ajeno, id, 'contacto', 0, { localidad: 'X' })).status).toBe(404);
        expect((await enviar(ajeno, id, 0)).status).toBe(404);
        expect((await inyectar('GET', `${BASE}/${id}/confirmacion`, ajeno)).status).toBe(404);
    });
    it('sinSesionNoHayAcceso', async () => {
        const r = await inyectar('GET', BASE, undefined);
        expect(r.status).toBe(401);
        expect(r.body).not.toContain(PERIODO);
    });
});
//# sourceMappingURL=api.db.test.js.map