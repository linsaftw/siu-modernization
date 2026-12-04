/**
 * Helper de PostgreSQL real para las pruebas de notas (port de NotasIntegracionBase.java).
 * Requiere DATABASE_URL apuntando a PostgreSQL 17 con las migraciones Flyway V500 aplicadas
 * (backend/src/main/resources/db/migration). El esquema NO se duplica aqui.
 * Sin DATABASE_URL las pruebas con DB se omiten (no se simula la base).
 *
 * La sesion de prueba viaja en la cabecera x-sesion-test (JSON de SesionNotas). Es solo para
 * estas pruebas: la plataforma real la resuelve desde acceso.
 */
import Fastify, {} from 'fastify';
import pg from 'pg';
import notasPlugin from '../../src/modules/notas/index.js';
export const HAY_DB = Boolean(process.env['DATABASE_URL']);
export function abrirEntornoNotas() {
    const pool = new pg.Pool({ connectionString: process.env['DATABASE_URL'], max: 10 });
    const app = Fastify();
    void app.register(notasPlugin, {
        pool,
        resolveSesion: (request) => {
            const cabecera = request.headers['x-sesion-test'];
            return typeof cabecera === 'string' ? JSON.parse(cabecera) : undefined;
        },
    });
    return {
        pool,
        app,
        cerrar: async () => {
            await app.close();
            await pool.end();
        },
    };
}
/** Tenant aleatorio para aislar cada prueba (el esquema es compartido). */
export function nuevaInstitucion() {
    return Math.floor(Math.random() * 1_000_000_000) + 100_000;
}
export function sesion(usuario, institucion, ...roles) {
    return { usuario, institucion: institucion === undefined ? undefined : String(institucion), roles };
}
export async function peticion(entorno, metodo, url, quien, cuerpo) {
    const headers = {};
    if (quien !== undefined) {
        headers['x-sesion-test'] = JSON.stringify(quien);
    }
    if (cuerpo !== undefined) {
        headers['content-type'] = 'application/json';
    }
    const r = await entorno.app.inject({ method: metodo, url, headers, ...(cuerpo !== undefined ? { payload: cuerpo } : {}) });
    let json = undefined;
    try {
        json = JSON.parse(r.body);
    }
    catch {
        json = undefined;
    }
    return { status: r.statusCode, body: r.body, json };
}
/** Escala 0-10 con {decimales} y aprobacion 4 (como crearEscala en NotasIntegracionBase). */
export async function crearEscala(entorno, admin, nombre, decimales) {
    const r = await peticion(entorno, 'POST', '/api/demo/v1/notas/escalas', admin, JSON.stringify({ nombre, minimo: 0, maximo: 10, decimales, notaAprobacion: 4 }));
    return String(r.json.id);
}
export async function crearActa(entorno, docente, escalaId, comision, ...inscripciones) {
    const r = await peticion(entorno, 'POST', '/api/demo/v1/notas/actas', docente, JSON.stringify({ comisionId: comision, periodo: '2026-1', escalaId, inscripcionIds: inscripciones }));
    return String(r.json.id);
}
//# sourceMappingURL=db.js.map