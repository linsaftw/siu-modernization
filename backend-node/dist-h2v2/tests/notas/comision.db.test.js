/**
 * Port de NotasActaComisionIntegracionTest.java (1 metodo) contra PostgreSQL real.
 * Requiere DATABASE_URL con el seed demo del catalogo (catalogo.seed.enabled=true en el baseline):
 * el docente docente.a debe tener comisiones asignadas en catalogo_comision.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAY_DB, abrirEntornoNotas, crearActa, crearEscala, peticion, sesion, } from './db.js';
import { sembrarDemoParaPruebas } from '../soporte/semillaDemo.js';
const BASE = '/api/demo/v1/notas';
const DOCENTE_TITULAR = 'docente.a';
describe.skipIf(!HAY_DB)('notas acta por comision (PostgreSQL real, seed demo)', () => {
    let env;
    beforeAll(async () => {
        env = abrirEntornoNotas();
        await sembrarDemoParaPruebas(env.pool);
    });
    afterAll(async () => {
        await env.cerrar();
    });
    it('actaPorComisionRespetaRolYAsignacionYExponeSeudonimos', async () => {
        const comisionRes = await env.pool.query('SELECT id::text AS id FROM catalogo_comision WHERE docente_usuario = $1 ORDER BY id LIMIT 1', [DOCENTE_TITULAR]);
        const comision = comisionRes.rows[0]?.id;
        if (comision === undefined) {
            throw new Error('El seed demo debe asignar comisiones a docente.a');
        }
        const tenantRes = await env.pool.query('SELECT institucion_id::text AS institucion_id FROM acc_usuario WHERE usuario = $1', [DOCENTE_TITULAR]);
        const inst = Number(tenantRes.rows[0]?.institucion_id);
        const otraRes = await env.pool.query('SELECT id::text AS id FROM catalogo_comision WHERE docente_usuario IS DISTINCT FROM $1 ORDER BY id LIMIT 1', [DOCENTE_TITULAR]);
        const otraComision = otraRes.rows[0]?.id ?? '';
        const admin = sesion('admin-a', inst, 'ADMIN');
        const docente = sesion(DOCENTE_TITULAR, inst, 'DOCENTE');
        const docenteAjeno = sesion('docente-b', inst, 'DOCENTE');
        const alumno = sesion('alumno.a', inst, 'ALUMNO');
        const inscripcion = crypto.randomUUID();
        await env.pool.query(`
INSERT INTO inscripcion_oferta (institucion_id, oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta)
VALUES ($1, $2, $3, $4, 40, 1, true)`, [String(inst), comision, `COM-${comision}`, 'Oferta sintetica de prueba']);
        await env.pool.query(`
INSERT INTO inscripcion_solicitud (id, institucion_id, alumno_id, oferta_id, estado, origen, creada_at)
VALUES ($1::uuid, $2, $3, $4, 'CONFIRMADA', 'DIRECTA', now())`, [inscripcion, String(inst), 'alumno.a', comision]);
        const escala = await crearEscala(env, admin, 'Escala-acta-comision', 2);
        const acta = await crearActa(env, admin, escala, comision, inscripcion);
        // Docente titular: ve su acta, con escala numerica y seudonimo de alumno; sin nota cargada aun.
        let r = await peticion(env, 'GET', `${BASE}/comisiones/${comision}/acta`, docente);
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({
            actaId: acta,
            estado: 'abierta',
            escala: { decimales: 2, notaAprobacion: 4 },
            alumnos: [{ inscripcionId: inscripcion, legajoSintetico: 'alumno.a', calificacion: null }],
        });
        expect((await peticion(env, 'PUT', `${BASE}/actas/${acta}/calificaciones/${inscripcion}`, docente, '{"valor":"7.5"}')).status).toBe(200);
        r = await peticion(env, 'GET', `${BASE}/comisiones/${comision}/acta`, docente);
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({ alumnos: [{ calificacion: '7.50' }] });
        // Docente sin asignacion sobre la misma comision: 403, sin filtrar datos.
        r = await peticion(env, 'GET', `${BASE}/comisiones/${comision}/acta`, docenteAjeno);
        expect(r.status).toBe(403);
        expect(r.json).toMatchObject({ codigo: 'COMISION_NO_ASIGNADA' });
        // Admin ve cualquier comision de su institucion, aunque no sea la del docente titular.
        const insAdmin = `INS-ADMIN-${crypto.randomUUID()}`;
        const actaAjena = await crearActa(env, admin, escala, otraComision, insAdmin);
        r = await peticion(env, 'GET', `${BASE}/comisiones/${otraComision}/acta`, admin);
        expect(r.status).toBe(200);
        expect(r.json).toMatchObject({ actaId: actaAjena });
        expect(String(r.json.alumnos[0]?.legajoSintetico))
            .toMatch(/^INS-ADMIN-/);
        // Sin acta para una comision: 404 explicito.
        r = await peticion(env, 'GET', `${BASE}/comisiones/999999999/acta`, admin);
        expect(r.status).toBe(404);
        expect(r.json).toMatchObject({ codigo: 'ACTA_NO_ENCONTRADA' });
        // Periodo sin acta: 404 explicito, no se devuelve el acta de otro periodo.
        expect((await peticion(env, 'GET', `${BASE}/comisiones/${comision}/acta?periodo=2030-2`, docente)).status)
            .toBe(404);
        // Alumno: rol no permitido.
        r = await peticion(env, 'GET', `${BASE}/comisiones/${comision}/acta`, alumno);
        expect(r.status).toBe(403);
        expect(r.json).toMatchObject({ codigo: 'ROL_NO_PERMITIDO' });
    });
});
//# sourceMappingURL=comision.db.test.js.map