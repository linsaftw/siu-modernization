import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { CLAVE_DEMO_POR_DEFECTO, USUARIOS_SEMILLA, sembrarAccesoDemo, semillaHabilitada, } from '../../src/modules/acceso/semilla.js';
import { FakeDb } from './fakeDb.js';
function hasherContador() {
    // Simula un hash bcrypt: no debe contener la clave en claro.
    return {
        hashear: vi.fn(async (clave) => `$2b$12$${createHash('sha256').update(clave).digest('hex').slice(0, 53)}`),
    };
}
describe('SemillaAccesoDemo (portado)', () => {
    it('siembra las 8 cuentas sinteticas incluidas las de viewport de e2e', async () => {
        const db = new FakeDb();
        const hasher = hasherContador();
        await sembrarAccesoDemo(db, hasher);
        const nombres = db.estado.usuarios.map((u) => u.usuario);
        expect(nombres).toHaveLength(8);
        expect(nombres).toEqual(USUARIOS_SEMILLA.map((u) => u.usuario));
        expect(nombres).toContain('alumno.a');
        expect(nombres).toContain('alumno.a.movil360');
        expect(nombres).toContain('alumno.a.tablet768');
        expect(hasher.hashear).toHaveBeenCalledTimes(8);
    });
    it('correos en dominio .example y roles/instituciones del baseline', async () => {
        const db = new FakeDb();
        await sembrarAccesoDemo(db, hasherContador());
        const alumnoA = db.estado.usuarios.find((u) => u.usuario === 'alumno.a');
        expect(alumnoA).toMatchObject({ correo: 'alumno.a@demo.example', rol: 'ALUMNO', institucion_id: 1 });
        const adminB = db.estado.usuarios.find((u) => u.usuario === 'admin.b');
        expect(adminB).toMatchObject({ rol: 'ADMIN', institucion_id: 2 });
    });
    it('solo persiste el hash de la clave demo, nunca la clave en claro', async () => {
        const db = new FakeDb();
        await sembrarAccesoDemo(db, hasherContador());
        for (const u of db.estado.usuarios) {
            expect(u.clave_hash.startsWith('$2')).toBe(true);
            expect(u.clave_hash).not.toContain(CLAVE_DEMO_POR_DEFECTO);
        }
    });
    it('es idempotente: una segunda corrida no inserta ni hashea', async () => {
        const db = new FakeDb();
        await sembrarAccesoDemo(db, hasherContador());
        const hasher = hasherContador();
        await sembrarAccesoDemo(db, hasher);
        expect(db.estado.usuarios).toHaveLength(8);
        expect(hasher.hashear).not.toHaveBeenCalled();
    });
    it('institucion ausente aborta la siembra y no deja usuarios a medias', async () => {
        const db = new FakeDb(false);
        // Sin instituciones previas, la insercion de INST-SINT-A/B la crea; simulamos ausencia borrando tras insertar.
        db.estado.instituciones.splice(0, db.estado.instituciones.length);
        const sinInstituciones = db;
        const pool = {
            connect: async () => {
                const cliente = await sinInstituciones.connect();
                return {
                    query: async (text, valores) => {
                        if (text.trim().startsWith('INSERT INTO acc_institucion')) {
                            return { rows: [] };
                        }
                        return cliente.query(text, valores);
                    },
                    release: cliente.release,
                };
            },
        };
        await expect(sembrarAccesoDemo(pool, hasherContador())).rejects.toThrow('Institucion sintetica ausente: INST-SINT-A');
        expect(db.estado.usuarios).toHaveLength(0);
    });
});
describe('habilitacion de la semilla (ConditionalOnProperty)', () => {
    it('ausente = habilitada; "true" = habilitada; cualquier otro valor = deshabilitada', () => {
        expect(semillaHabilitada(undefined)).toBe(true);
        expect(semillaHabilitada('true')).toBe(true);
        expect(semillaHabilitada('false')).toBe(false);
        expect(semillaHabilitada('TRUE')).toBe(false);
    });
});
//# sourceMappingURL=semilla.test.js.map