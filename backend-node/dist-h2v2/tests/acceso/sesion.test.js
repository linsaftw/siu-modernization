import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/platform/http/errors.js';
import { verificarCsrf } from '../../src/platform/auth/csrf.js';
import { requerirAutenticado, requerirRol } from '../../src/platform/auth/rbac.js';
import { tenantDe, asegurarMismoTenant } from '../../src/platform/auth/tenant.js';
import { AlmacenSesiones, cabeceraSetCookieSesion, leerCookie, NOMBRE_COOKIE_SESION, } from '../../src/platform/auth/sesion.js';
const alumno = { id: 1, institucionId: 10, usuario: 'alumno.a', rol: 'ALUMNO', institucionCodigo: 'INST-SINT-A' };
function codigoDe(fn) {
    try {
        fn();
    }
    catch (error) {
        if (error instanceof AppError) {
            return { estado: error.statusCode, codigo: error.codigo };
        }
        throw error;
    }
    throw new Error('se esperaba AppError');
}
describe('AlmacenSesiones', () => {
    it('una sesion vencida por inactividad deja de existir (expirada = no autenticada)', () => {
        let ahora = 1_000;
        const almacen = new AlmacenSesiones({ vigenciaMs: 60_000, ahora: () => ahora });
        const registro = almacen.autenticar(undefined, alumno, 'csrf-1');
        ahora += 59_000;
        expect(almacen.obtener(registro.id)?.principal?.usuario).toBe('alumno.a');
        ahora += 60_001;
        expect(almacen.obtener(registro.id)).toBeUndefined();
    });
    it('el login invalida el identificador previo y conserva el token CSRF', () => {
        const almacen = new AlmacenSesiones();
        const previa = almacen.crearAnonima();
        const nueva = almacen.autenticar(previa.id, alumno, previa.csrfToken);
        expect(nueva.id).not.toBe(previa.id);
        expect(nueva.csrfToken).toBe(previa.csrfToken);
        expect(almacen.obtener(previa.id)).toBeUndefined();
    });
    it('cerrar elimina la sesion en servidor', () => {
        const almacen = new AlmacenSesiones();
        const registro = almacen.autenticar(undefined, alumno, 'csrf-2');
        almacen.cerrar(registro.id);
        expect(almacen.obtener(registro.id)).toBeUndefined();
    });
});
describe('cookie de sesion', () => {
    it('se emite HttpOnly, SameSite=Strict y Secure segun configuracion', () => {
        const segura = cabeceraSetCookieSesion('abc', true);
        expect(segura).toContain('JSESSIONID=abc');
        expect(segura).toContain('HttpOnly');
        expect(segura).toContain('SameSite=Strict');
        expect(segura).toContain('Secure');
        expect(cabeceraSetCookieSesion('abc', false)).not.toContain('Secure');
    });
    it('leerCookie encuentra el nombre exacto entre varias cookies', () => {
        expect(leerCookie(`a=1; ${NOMBRE_COOKIE_SESION}=xyz; b=2`, NOMBRE_COOKIE_SESION)).toBe('xyz');
        expect(leerCookie('JSESSIONIDX=no', NOMBRE_COOKIE_SESION)).toBeUndefined();
        expect(leerCookie(undefined, NOMBRE_COOKIE_SESION)).toBeUndefined();
    });
});
describe('CSRF', () => {
    const registro = new AlmacenSesiones().crearAnonima();
    it('no exige token en metodos seguros', () => {
        expect(() => verificarCsrf('GET', undefined, undefined)).not.toThrow();
    });
    it('mutacion sin token o con token ajeno responde 403', () => {
        expect(codigoDe(() => verificarCsrf('POST', undefined, registro))).toEqual({ estado: 403, codigo: 'CSRF_INVALIDO' });
        expect(codigoDe(() => verificarCsrf('POST', 'otro', registro))).toEqual({ estado: 403, codigo: 'CSRF_INVALIDO' });
        expect(codigoDe(() => verificarCsrf('DELETE', registro.csrfToken, undefined))).toEqual({ estado: 403, codigo: 'CSRF_INVALIDO' });
    });
    it('mutacion con el token de la sesion pasa', () => {
        expect(() => verificarCsrf('POST', registro.csrfToken, registro)).not.toThrow();
    });
});
describe('RBAC y tenant', () => {
    it('sin principal responde 401; rol insuficiente responde 403', () => {
        expect(codigoDe(() => requerirAutenticado(undefined))).toEqual({ estado: 401, codigo: 'NO_AUTENTICADO' });
        expect(codigoDe(() => requerirRol(alumno, ['ADMIN']))).toEqual({ estado: 403, codigo: 'PROHIBIDO' });
        expect(requerirRol(alumno, ['ALUMNO', 'ADMIN']).usuario).toBe('alumno.a');
    });
    it('el tenant sale de la sesion y otro tenant se ve como 404', () => {
        expect(tenantDe(alumno)).toBe(10);
        expect(() => asegurarMismoTenant(alumno, 10)).not.toThrow();
        expect(codigoDe(() => asegurarMismoTenant(alumno, 11))).toEqual({ estado: 404, codigo: 'NO_ENCONTRADO' });
    });
});
//# sourceMappingURL=sesion.test.js.map