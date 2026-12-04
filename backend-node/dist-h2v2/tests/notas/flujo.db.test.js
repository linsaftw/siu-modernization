/** Port de NotasFlujoIntegracionTest.java (9 metodos) contra PostgreSQL real. Requiere DATABASE_URL. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAY_DB, abrirEntornoNotas, crearActa, crearEscala, nuevaInstitucion, peticion, sesion, } from './db.js';
const BASE = '/api/demo/v1/notas';
describe.skipIf(!HAY_DB)('notas flujos (PostgreSQL real)', () => {
    let env;
    beforeAll(() => {
        env = abrirEntornoNotas();
    });
    afterAll(async () => {
        await env.cerrar();
    });
    it('flujoCompletoCargaCierreExportacionEHistorial', async () => {
        const inst = nuevaInstitucion();
        const admin = sesion('admin-a', inst, 'ADMIN');
        const docente = sesion('docente-a', inst, 'DOCENTE');
        const escala = await crearEscala(env, admin, 'Num-0-10-1dec', 1);
        const acta = await crearActa(env, docente, escala, 'COM-101', 'INS-001', 'INS-002', 'INS-003');
        let r = await peticion(env, 'PUT', `${BASE}/actas/${acta}/calificaciones/INS-001`, docente, '{"valor":"7,5"}');
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({ valorFormateado: '7,5', aprobado: true });
        r = await peticion(env, 'PUT', `${BASE}/actas/${acta}/calificaciones/INS-002`, docente, '{"ausente":true}');
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({ ausente: true });
        r = await peticion(env, 'POST', `${BASE}/actas/${acta}/cierre`, docente);
        expect(r.status).toBe(409);
        expect(r.json).toMatchObject({ codigo: 'ACTA_INCOMPLETA' });
        r = await peticion(env, 'PUT', `${BASE}/actas/${acta}/calificaciones/INS-003`, docente, '{"valor":"3.0"}');
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({ aprobado: false });
        r = await peticion(env, 'POST', `${BASE}/actas/${acta}/cierre`, docente);
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({ estado: 'CERRADA', pendientes: 0 });
        r = await peticion(env, 'PUT', `${BASE}/actas/${acta}/calificaciones/INS-001`, docente, '{"valor":"8"}');
        expect(r.status).toBe(409);
        expect(r.json).toMatchObject({ codigo: 'ACTA_CERRADA' });
        const csvComa = (await peticion(env, 'GET', `${BASE}/actas/${acta}/exportacion?decimal=coma`, docente)).body;
        expect(csvComa).toContain('INS-001;7,5;CALIFICADA');
        expect(csvComa).toContain('INS-002;;AUSENTE');
        expect(csvComa).toContain('INS-003;3,0;CALIFICADA');
        const csvPunto = (await peticion(env, 'GET', `${BASE}/actas/${acta}/exportacion?decimal=punto`, docente)).body;
        expect(csvPunto).toContain('INS-001,7.5,CALIFICADA');
        const historial = await peticion(env, 'GET', `${BASE}/actas/${acta}/historial`, docente);
        expect(historial.status).toBe(200);
        expect(historial.body).toContain('ACTA_CREADA');
        expect(historial.body).toContain('NOTA_CARGADA');
        expect(historial.body).toContain('ACTA_CERRADA');
    });
    it('escalaInvalidaSeRechaza', async () => {
        const admin = sesion('admin-a', nuevaInstitucion(), 'ADMIN');
        const r = await peticion(env, 'POST', `${BASE}/escalas`, admin, '{"nombre":"Mala","minimo":0,"maximo":10,"decimales":1,"notaAprobacion":11}');
        expect(r.status).toBe(400);
        expect(r.json).toMatchObject({ codigo: 'ESCALA_INVALIDA' });
    });
    it('otroTenantRecibeNoEncontradoYNadaCambia', async () => {
        const instA = nuevaInstitucion();
        const instB = instA + 1;
        const adminA = sesion('admin-a', instA, 'ADMIN');
        const docenteA = sesion('docente-a', instA, 'DOCENTE');
        const docenteB = sesion('docente-b', instB, 'DOCENTE');
        const escala = await crearEscala(env, adminA, 'Tenant-A', 1);
        const acta = await crearActa(env, docenteA, escala, 'COM-tenant', 'INS-T1');
        let r = await peticion(env, 'GET', `${BASE}/actas/${acta}`, docenteB);
        expect(r.status).toBe(404);
        expect(r.json).toMatchObject({ codigo: 'ACTA_NO_ENCONTRADA' });
        expect((await peticion(env, 'PUT', `${BASE}/actas/${acta}/calificaciones/INS-T1`, docenteB, '{"valor":"9"}')).status).toBe(404);
        expect((await peticion(env, 'POST', `${BASE}/actas/${acta}/cierre`, docenteB)).status).toBe(404);
        expect((await peticion(env, 'GET', `${BASE}/actas/${acta}/exportacion`, docenteB)).status).toBe(404);
        r = await peticion(env, 'POST', `${BASE}/actas`, docenteB, JSON.stringify({
            comisionId: 'COM-x', periodo: '2026-1', escalaId: escala, inscripcionIds: ['INS-X'],
        }));
        expect(r.status).toBe(404);
        expect(r.json).toMatchObject({ codigo: 'ESCALA_NO_ENCONTRADA' });
    });
    it('rolesSinPermisoReciben403', async () => {
        const inst = nuevaInstitucion();
        const admin = sesion('admin-a', inst, 'ADMIN');
        const docente = sesion('docente-a', inst, 'DOCENTE');
        const alumno = sesion('alumno-a', inst, 'ALUMNO');
        const escala = await crearEscala(env, admin, 'Roles', 1);
        const acta = await crearActa(env, docente, escala, 'COM-roles', 'INS-R1');
        let r = await peticion(env, 'POST', `${BASE}/escalas`, docente, '{"nombre":"Nueva","minimo":0,"maximo":10,"decimales":1,"notaAprobacion":4}');
        expect(r.status).toBe(403);
        expect(r.json).toMatchObject({ codigo: 'ROL_NO_PERMITIDO' });
        expect((await peticion(env, 'GET', `${BASE}/actas/${acta}`, alumno)).status).toBe(403);
        expect((await peticion(env, 'POST', `${BASE}/actas/${acta}/reapertura`, docente, '{"motivo":"Motivo suficientemente largo"}')).status).toBe(403);
        expect((await peticion(env, 'POST', `${BASE}/actas/${acta}/calificaciones/INS-R1/correcciones`, docente, '{"motivo":"Motivo suficientemente largo","valor":"5"}')).status).toBe(403);
        r = await peticion(env, 'GET', `${BASE}/actas/${acta}`, { usuario: 'sin-tenant', institucion: undefined, roles: ['DOCENTE'] });
        expect(r.status).toBe(403);
        expect(r.json).toMatchObject({ codigo: 'SIN_INSTITUCION' });
    });
    it('correccionAuditadaYReaperturaQuedanEnHistorial', async () => {
        const inst = nuevaInstitucion();
        const admin = sesion('admin-a', inst, 'ADMIN');
        const docente = sesion('docente-a', inst, 'DOCENTE');
        const escala = await crearEscala(env, admin, 'Correccion', 1);
        const acta = await crearActa(env, docente, escala, 'COM-corr', 'INS-C1');
        const ruta = `${BASE}/actas/${acta}`;
        expect((await peticion(env, 'PUT', `${ruta}/calificaciones/INS-C1`, docente, '{"valor":"7,5"}')).status).toBe(200);
        let r = await peticion(env, 'POST', `${ruta}/calificaciones/INS-C1/correcciones`, admin, '{"motivo":"Correccion sobre acta todavia abierta","valor":"8"}');
        expect(r.status).toBe(409);
        expect(r.json).toMatchObject({ codigo: 'ACTA_ABIERTA' });
        expect((await peticion(env, 'POST', `${ruta}/cierre`, docente)).status).toBe(200);
        r = await peticion(env, 'POST', `${ruta}/calificaciones/INS-C1/correcciones`, admin, '{"motivo":"corto","valor":"8"}');
        expect(r.status).toBe(400);
        expect(r.json).toMatchObject({ codigo: 'VALIDACION' });
        r = await peticion(env, 'POST', `${ruta}/calificaciones/INS-C1/correcciones`, admin, '{"motivo":"Error de carga en el acta 2026-1","valor":"7,5"}');
        expect(r.status).toBe(409);
        expect(r.json).toMatchObject({ codigo: 'SIN_CAMBIOS' });
        r = await peticion(env, 'POST', `${ruta}/calificaciones/INS-C1/correcciones`, admin, '{"motivo":"Error de carga en el acta 2026-1","valor":"8,0"}');
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({ valorFormateado: '8,0' });
        r = await peticion(env, 'POST', `${ruta}/reapertura`, admin, '{"motivo":"Pedido de revision del docente"}');
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({ estado: 'ABIERTA' });
        expect((await peticion(env, 'PUT', `${ruta}/calificaciones/INS-C1`, docente, '{"valor":"9"}')).status).toBe(200);
        const historial = (await peticion(env, 'GET', `${ruta}/historial`, docente)).body;
        expect(historial).toContain('"tipo":"CORRECCION_AUDITADA"');
        expect(historial).toContain('"antes":"7.5"');
        expect(historial).toContain('"despues":"8.0"');
        expect(historial).toContain('Error de carga en el acta 2026-1');
        expect(historial).toContain('"tipo":"ACTA_REABIERTA"');
        expect(historial).toContain('Pedido de revision del docente');
    });
    it('exportacionNeutralizaInyeccionDeFormulas', async () => {
        const inst = nuevaInstitucion();
        const admin = sesion('admin-a', inst, 'ADMIN');
        const docente = sesion('docente-a', inst, 'DOCENTE');
        const escala = await crearEscala(env, admin, 'Export', 1);
        const acta = await crearActa(env, docente, escala, 'COM-exp', '=HYPERLINK("http://evil.example")');
        const csv = (await peticion(env, 'GET', `${BASE}/actas/${acta}/exportacion`, docente)).body;
        expect(csv).toContain('"\'=HYPERLINK');
        expect(csv).not.toContain('\n=HYPERLINK');
    });
    it('decimalInvalidoEnExportacionSeRechaza', async () => {
        const inst = nuevaInstitucion();
        const admin = sesion('admin-a', inst, 'ADMIN');
        const docente = sesion('docente-a', inst, 'DOCENTE');
        const escala = await crearEscala(env, admin, 'Decimal', 1);
        const acta = await crearActa(env, docente, escala, 'COM-dec', 'INS-D1');
        const r = await peticion(env, 'GET', `${BASE}/actas/${acta}/exportacion?decimal=raro`, docente);
        expect(r.status).toBe(400);
        expect(r.json).toMatchObject({ codigo: 'DECIMAL_INVALIDO' });
    });
    it('historialEsInmutableEnLaBaseDeDatos', async () => {
        const inst = nuevaInstitucion();
        const admin = sesion('admin-a', inst, 'ADMIN');
        const docente = sesion('docente-a', inst, 'DOCENTE');
        const escala = await crearEscala(env, admin, 'Inmutable', 1);
        await crearActa(env, docente, escala, 'COM-inm', 'INS-I1');
        const { rows } = await env.pool.query('select min(id)::text as id from notas_historial');
        const id = rows[0]?.id;
        expect(id).toBeDefined();
        await expect(env.pool.query("update notas_historial set motivo = 'alterado' where id = $1", [id])).rejects.toThrow();
        await expect(env.pool.query('delete from notas_historial where id = $1', [id])).rejects.toThrow();
        await expect(env.pool.query('truncate notas_historial')).rejects.toThrow();
        const restantes = await env.pool.query('select count(*)::text as n from notas_historial where id = $1', [id]);
        expect(restantes.rows[0]?.n).toBe('1');
    });
    it('cargasConcurrentesSobreUnActaSeSerializan', async () => {
        const inst = nuevaInstitucion();
        const admin = sesion('admin-a', inst, 'ADMIN');
        const docente = sesion('docente-a', inst, 'DOCENTE');
        const escala = await crearEscala(env, admin, 'Concurrencia', 1);
        const inscripciones = Array.from({ length: 20 }, (_, i) => `INS-P${i}`);
        const acta = await crearActa(env, docente, escala, 'COM-conc', ...inscripciones);
        const respuestas = await Promise.all(inscripciones.map((insc, i) => peticion(env, 'PUT', `${BASE}/actas/${acta}/calificaciones/${insc}`, docente, JSON.stringify({ valor: `${i % 10},0` }))));
        for (const r of respuestas) {
            expect(r.status).toBe(200);
        }
        const conNota = await env.pool.query('select count(*)::text as n from notas_calificacion where acta_id = $1 and valor is not null', [acta]);
        const historial = await env.pool.query("select count(*)::text as n from notas_historial where acta_id = $1 and tipo = 'NOTA_CARGADA'", [acta]);
        expect(conNota.rows[0]?.n).toBe('20');
        expect(historial.rows[0]?.n).toBe('20');
    });
});
//# sourceMappingURL=flujo.db.test.js.map