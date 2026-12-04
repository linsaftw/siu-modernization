/**
 * Port de ReglasAccesoTest.java (sin base de datos) y pruebas nuevas de ConfiguracionAcceso,
 * propiedades y autoridades (sin equivalente Java directo).
 */
import { describe, expect, it } from 'vitest';
import { AccesoError } from '../../src/modules/acceso/errores-acceso.js';
import { ClaveHasher } from '../../src/modules/acceso/clave-hasher.js';
import { generarToken, sha256Hex } from '../../src/modules/acceso/criptografia.js';
import { validarClave } from '../../src/modules/acceso/politica-clave.js';
import { cookieDeSesion, decidirAcceso, estaEnCadenaAcceso, } from '../../src/modules/acceso/configuracion.js';
import { ACCESO_DEFAULTS, leerAccesoProperties, parsearDuracionMs } from '../../src/modules/acceso/propiedades.js';
import { autoridadesDe } from '../../src/modules/acceso/tipos.js';
import { errorToResponse } from '../../src/platform/http/errors.js';
const alumno = { id: 1n, institucionId: 7n, usuario: 'alumno.a', rol: 'ALUMNO' };
const admin = { id: 2n, institucionId: 7n, usuario: 'admin.a', rol: 'ADMIN' };
describe('ReglasAccesoTest (port)', () => {
    it('politicaRechazaClavesCortasComunesYConNombreDeUsuario', () => {
        expect(() => validarClave('alumno.a', 'corta')).toThrow(AccesoError);
        expect(() => validarClave('alumno.a', 'password1234')).toThrow(AccesoError);
        expect(() => validarClave('alumno.a', 'xx-alumno.a-2027')).toThrow(AccesoError);
    });
    it('politicaRechazaMasDe72BytesUtf8', () => {
        const ene = 'ñ'.repeat(37);
        expect(() => validarClave('docente.a', ene)).toThrow(AccesoError);
    });
    it('politicaAceptaClaveDeDemo', () => {
        expect(() => validarClave('alumno.a', 'Clave-Sintetica-2027!')).not.toThrow();
    });
    it('tokenDeRecuperacionTiene256BitsEnBase64UrlYNoRepite', () => {
        const vistos = new Set();
        for (let i = 0; i < 200; i++) {
            const token = generarToken();
            expect(token.length, '32 bytes en base64url sin relleno son 43 caracteres').toBe(43);
            expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
            expect(vistos.has(token), 'Los tokens no deben repetirse').toBe(false);
            vistos.add(token);
        }
    });
    it('sha256ConVectorConocido', () => {
        expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });
    it('hashFicticioNuncaCoincide', async () => {
        const hasher = new ClaveHasher();
        await expect(hasher.coincideFicticio('Clave-Sintetica-2027!')).resolves.toBe(false);
    }, 30_000);
});
describe('politica de clave: limites de caracteres y bytes (nuevo)', () => {
    it('cuenta puntos de codigo, no unidades UTF-16 (12 caracteres exactos pasan)', () => {
        expect(() => validarClave('alumno.a', 'ñññññññññññññ')).not.toThrow();
        expect(() => validarClave('alumno.a', 'ñ'.repeat(11))).toThrow(AccesoError);
    });
    it('una clave vacia o nula se rechaza con CLAVE_NO_VALIDA', () => {
        expect(() => validarClave('alumno.a', null)).toThrow(AccesoError);
        try {
            validarClave('alumno.a', '');
        }
        catch (e) {
            expect(e.codigo).toBe('CLAVE_NO_VALIDA');
            expect(errorToResponse(e).statusCode).toBe(400);
        }
    });
});
describe('ConfiguracionAcceso: reglas de acceso (nuevo)', () => {
    it('endpoints publicos responden permitida sin sesion', () => {
        expect(decidirAcceso('GET', '/api/demo/v1/acceso/csrf', undefined)).toEqual({ tipo: 'permitida' });
        expect(decidirAcceso('POST', '/api/demo/v1/acceso/sesiones', undefined)).toEqual({ tipo: 'permitida' });
        expect(decidirAcceso('POST', '/api/demo/v1/acceso/recuperaciones/confirmaciones', undefined))
            .toEqual({ tipo: 'permitida' });
    });
    it('GET de sesiones sin sesion responde 401, no redirige', () => {
        expect(decidirAcceso('GET', '/api/demo/v1/acceso/sesion', undefined)).toEqual({ tipo: 'no_autenticado', status: 401 });
    });
    it('usuarios exige ADMIN: alumno 403, admin permitido', () => {
        expect(decidirAcceso('GET', '/api/demo/v1/acceso/usuarios/9', alumno)).toEqual({ tipo: 'prohibido', status: 403 });
        expect(decidirAcceso('GET', '/api/demo/v1/acceso/usuarios', admin)).toEqual({ tipo: 'permitida' });
    });
    it('inscripcion exige sesion; el rol lo resuelve el controlador', () => {
        expect(decidirAcceso('GET', '/api/demo/v1/inscripcion/ofertas', undefined)).toEqual({ tipo: 'no_autenticado', status: 401 });
        expect(decidirAcceso('GET', '/api/demo/v1/inscripcion/ofertas', admin)).toEqual({ tipo: 'permitida' });
    });
    it('ruta no listada dentro de la cadena se deniega por defecto', () => {
        expect(decidirAcceso('GET', '/api/demo/v1/acceso/desconocida', alumno)).toEqual({ tipo: 'prohibido', status: 403 });
        expect(decidirAcceso('GET', '/api/demo/v1/acceso/desconocida', undefined)).toEqual({ tipo: 'no_autenticado', status: 401 });
    });
    it('fuera de la cadena del modulo no decide nada', () => {
        expect(estaEnCadenaAcceso('/api/demo/v1/catalogo/x')).toBe(false);
        expect(decidirAcceso('GET', '/actuator/health', undefined)).toEqual({ tipo: 'fuera_de_cadena' });
    });
    it('cookie de sesion HttpOnly, SameSite=Strict y Secure segun configuracion', () => {
        expect(cookieDeSesion({ cookieSegura: true })).toEqual({ httpOnly: true, secure: true, sameSite: 'Strict', path: '/' });
        expect(cookieDeSesion({ cookieSegura: false }).secure).toBe(false);
    });
});
describe('autoridades y propiedades (nuevo)', () => {
    it('autoridades: ROLE_<ROL> e INSTITUCION_<id>', () => {
        expect(autoridadesDe(alumno)).toEqual(['ROLE_ALUMNO', 'INSTITUCION_7']);
    });
    it('duraciones del baseline PT15M, PT1H, PT90S', () => {
        expect(parsearDuracionMs('PT15M')).toBe(15 * 60_000);
        expect(parsearDuracionMs('PT1H')).toBe(3_600_000);
        expect(parsearDuracionMs('PT90S')).toBe(90_000);
        expect(() => parsearDuracionMs('P1D')).toThrow();
        expect(() => parsearDuracionMs('PT')).toThrow();
    });
    it('defaults igual que AccesoProperties.java y claves kebab-case', () => {
        expect(leerAccesoProperties({})).toEqual(ACCESO_DEFAULTS);
        const p = leerAccesoProperties({ 'login-por-usuario': 3, 'ventana-recuperacion': 'PT2H' });
        expect(p.loginPorUsuario).toBe(3);
        expect(p.ventanaRecuperacionMs).toBe(2 * 3_600_000);
        expect(() => leerAccesoProperties({ 'login-por-ip': -1 })).toThrow(/login-por-ip/);
    });
    it('AccesoError se serializa como { codigo, mensaje } con Retry-After', () => {
        const r = errorToResponse(AccesoError.limiteAlcanzado(42));
        expect(r.statusCode).toBe(429);
        expect(r.body).toEqual({ codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos. Espere antes de volver a intentar.' });
        expect(r.headers['retry-after']).toBe('42');
    });
});
//# sourceMappingURL=reglas.test.js.map