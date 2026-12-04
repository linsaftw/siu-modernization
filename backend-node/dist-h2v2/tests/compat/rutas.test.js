import { describe, expect, it } from 'vitest';
import { OPERACIONES_GUARANI } from '../../src/modules/compat/operaciones.js';
import { esRutaPublica, resolverRuta } from '../../src/modules/compat/rutas.js';
import { verificarBasic, credencialesDesdeEntorno } from '../../src/modules/compat/auth/basic.js';
describe('inventario compat Guarani', () => {
    it('tiene 83 operaciones versionadas (39 v1 + 44 v2 segun ROUTES.md)', () => {
        expect(OPERACIONES_GUARANI).toHaveLength(83);
        expect(OPERACIONES_GUARANI.filter((o) => o.version === 'v1')).toHaveLength(39);
        expect(OPERACIONES_GUARANI.filter((o) => o.version === 'v2')).toHaveLength(44);
    });
    it('solo status e info son publicas', () => {
        const publicas = OPERACIONES_GUARANI.filter((o) => o.publica).map((o) => o.ruta).sort();
        expect(publicas).toEqual([
            '/guarani/rest/v1/info',
            '/guarani/rest/v1/status',
            '/guarani/rest/v2/info',
            '/guarani/rest/v2/status',
        ]);
        expect(esRutaPublica('GET', '/guarani/rest/v1/status')).toBe(true);
        expect(esRutaPublica('GET', '/guarani/rest/v1/alumnos')).toBe(false);
    });
});
describe('resolverRuta', () => {
    it('ruta inexistente => ruta_inexistente (404 COMPAT_RUTA_NO_EXISTE en la capa HTTP)', () => {
        expect(resolverRuta('GET', '/guarani/rest/v1/no-existe').tipo).toBe('ruta_inexistente');
    });
    it('metodo no declarado => metodo_no_permitido con Allow', () => {
        const r = resolverRuta('PATCH', '/guarani/rest/v1/cursos/abc');
        expect(r.tipo).toBe('metodo_no_permitido');
        if (r.tipo === 'metodo_no_permitido') {
            expect([...r.allow].sort()).toEqual(['DELETE', 'GET', 'PUT']);
        }
    });
    it('parametros {x} resuelven con valor no vacio', () => {
        const r = resolverRuta('GET', '/guarani/rest/v2/cursos/C-1/alumnos');
        expect(r.tipo).toBe('operacion');
    });
    it('certificados ya no son GAP: responden con la regla sintetica (ver certificados-y-v2-lectura.test.ts)', () => {
        const r = resolverRuta('GET', '/guarani/rest/v2/alumnos/A1/certificados/X9');
        expect(r.tipo === 'operacion' && r.gap).toBe(false);
    });
});
describe('HTTP Basic sintetico (ADR 0015)', () => {
    const cred = { usuario: 'demo-usuario', clave: 'demo-clave' };
    const basic = (u, c) => `Basic ${Buffer.from(`${u}:${c}`).toString('base64')}`;
    it('sin credencial configurada falla cerrado', () => {
        expect(verificarBasic(basic('a', 'b'), undefined)).toEqual({ ok: false, motivo: 'sin_configurar' });
    });
    it('acepta credenciales correctas y rechaza incorrectas, sin cabecera y esquema erroneo', () => {
        expect(verificarBasic(basic('demo-usuario', 'demo-clave'), cred).ok).toBe(true);
        expect(verificarBasic(basic('demo-usuario', 'otra'), cred).motivo).toBe('credenciales_invalidas');
        expect(verificarBasic(undefined, cred).motivo).toBe('sin_cabecera');
        expect(verificarBasic('Bearer xyz', cred).motivo).toBe('esquema_invalido');
        expect(verificarBasic('Basic !!!', cred).motivo).toBe('base64_invalido');
    });
    it('lee credenciales solo desde entorno y no tiene default', () => {
        expect(credencialesDesdeEntorno({})).toBeUndefined();
        expect(credencialesDesdeEntorno({ COMPAT_BASIC_USUARIO: 'u', COMPAT_BASIC_CLAVE: 'c' })).toEqual({ usuario: 'u', clave: 'c' });
    });
});
//# sourceMappingURL=rutas.test.js.map