import { describe, expect, it, vi } from 'vitest';
import { AccesoRecuperacionError, MENSAJE_RECUPERACION_UNIFORME, OPCIONES_RECUPERACION_POR_DEFECTO, ServicioRecuperacion, generarToken, permitirTasa, sha256Hex, validarConfirmacionRecuperacion, validarPoliticaClave, validarSolicitudRecuperacion, } from '../../src/modules/acceso/recuperacion.js';
import { FakeDb } from './fakeDb.js';
const CLAVE_SEMILLA = 'Clave-Sintetica-2027!';
const CLAVE_NUEVA = 'Nueva-Clave-Sintetica-2027';
const TOKEN_EN_CORREO = /token=([A-Za-z0-9_-]{43})/;
/** Hasher de prueba: deterministico, sin bcrypt (el bcrypt real llega con la dependencia pedida). */
const hasherFalso = {
    llamadas: 0,
    async hashear(clave) {
        this.llamadas++;
        return `$2b$12$fake${sha256Hex(clave)}`;
    },
};
function crearEscenario(opciones = {}) {
    const db = new FakeDb();
    const hash = `$2b$12$fake${sha256Hex(CLAVE_SEMILLA)}`;
    const idUsuario = db.agregarUsuario('limite.uno', 1, hash);
    const cerrarSesiones = vi.fn(async () => undefined);
    const servicio = new ServicioRecuperacion(db, hasherFalso, { ...OPCIONES_RECUPERACION_POR_DEFECTO, ...opciones }, cerrarSesiones);
    return { db, idUsuario, servicio, cerrarSesiones };
}
/** Extrae el token en claro del ultimo correo simulado (lo unico que lo ve el usuario). */
function tokenDelUltimoCorreo(db) {
    const ultimo = db.estado.buzon.at(-1);
    const m = ultimo?.cuerpo.match(TOKEN_EN_CORREO);
    if (m?.[1] === undefined) {
        throw new Error('el correo simulado no contiene token');
    }
    return m[1];
}
describe('politica de clave (ReglasAccesoTest)', () => {
    it('rechaza claves cortas, comunes y con nombre de usuario', () => {
        expect(() => validarPoliticaClave('alumno.a', 'corta')).toThrow(AccesoRecuperacionError);
        expect(() => validarPoliticaClave('alumno.a', 'password1234')).toThrow(AccesoRecuperacionError);
        expect(() => validarPoliticaClave('alumno.a', 'xx-alumno.a-2027')).toThrow(AccesoRecuperacionError);
    });
    it('rechaza mas de 72 bytes UTF-8 (37 letras enie = 74 bytes)', () => {
        expect(() => validarPoliticaClave('docente.a', 'ñ'.repeat(37))).toThrow(AccesoRecuperacionError);
    });
    it('acepta la clave de demo', () => {
        expect(() => validarPoliticaClave('alumno.a', CLAVE_SEMILLA)).not.toThrow();
    });
    it('mensajes de CLAVE_NO_VALIDA con codigo 400', () => {
        try {
            validarPoliticaClave('alumno.a', 'corta');
            expect.unreachable();
        }
        catch (e) {
            expect(e).toMatchObject({ estado: 400, codigo: 'CLAVE_NO_VALIDA',
                message: 'La clave debe tener al menos 12 caracteres.' });
        }
    });
});
describe('criptografia (ReglasAccesoTest)', () => {
    it('token de recuperacion: 256 bits en base64url sin relleno y no repetido', () => {
        const vistos = new Set();
        for (let i = 0; i < 200; i++) {
            const token = generarToken();
            expect(token).toHaveLength(43);
            expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
            expect(vistos.has(token)).toBe(false);
            vistos.add(token);
        }
    });
    it('sha256 con vector conocido ("abc")', () => {
        expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });
});
describe('limitador de tasa (AccesoLimiteTasaTest.limitadorCuentaVentanaFijaYRechazaTrasElMaximo)', () => {
    it('cuenta ventana fija y rechaza tras el maximo', async () => {
        const db = new FakeDb();
        const clave = `prueba.${generarToken()}`;
        expect(await permitirTasa(db, 'prueba', clave, 2, 300)).toBe(true);
        expect(await permitirTasa(db, 'prueba', clave, 2, 300)).toBe(true);
        expect(await permitirTasa(db, 'prueba', clave, 2, 300)).toBe(false);
    });
    it('el valor se normaliza a minusculas antes de contar', async () => {
        const db = new FakeDb();
        expect(await permitirTasa(db, 'rec-usuario', 'Alumno.A', 1, 3600)).toBe(true);
        expect(await permitirTasa(db, 'rec-usuario', 'alumno.a', 1, 3600)).toBe(false);
    });
});
describe('recuperacion (AccesoLimiteTasaTest.recuperacionPorUsuarioSeLimitaDespuesDelMaximo)', () => {
    it('429 con Retry-After (ventana completa) despues del maximo por usuario', async () => {
        const { servicio } = crearEscenario({ recuperacionPorUsuario: 2 });
        await servicio.solicitar('limite.uno', '10.0.0.1');
        await servicio.solicitar('limite.uno', '10.0.0.1');
        const tercera = servicio.solicitar('limite.uno', '10.0.0.1');
        await expect(tercera).rejects.toMatchObject({
            estado: 429,
            codigo: 'DEMASIADOS_INTENTOS',
            reintentarSegundos: 3600,
        });
    });
});
describe('recuperacion: solicitud (RecuperacionNoEnumera + tokenVencido parte de emision)', () => {
    it('cuenta existente e inexistente responden igual; solo la existente genera correo', async () => {
        const { db, servicio } = crearEscenario();
        await expect(servicio.solicitar('limite.uno', '10.0.0.2')).resolves.toBeUndefined();
        await expect(servicio.solicitar(`fantasma.${generarToken()}`, '10.0.0.3')).resolves.toBeUndefined();
        expect(db.estado.buzon).toHaveLength(1);
        expect(MENSAJE_RECUPERACION_UNIFORME).toBe('Si la cuenta existe, se envio un enlace de recuperacion a su correo registrado.');
    });
    it('el token en claro no se persiste: solo su SHA-256', async () => {
        const { db, servicio } = crearEscenario();
        await servicio.solicitar('limite.uno', '10.0.0.4');
        const claro = tokenDelUltimoCorreo(db);
        expect(db.estado.tokens.some((k) => k.token_hash === claro)).toBe(false);
        expect(db.estado.tokens.some((k) => k.token_hash === sha256Hex(claro))).toBe(true);
    });
    it('el correo simulado usa dominio sintetico y el asunto del baseline', async () => {
        const { db, servicio } = crearEscenario();
        await servicio.solicitar('limite.uno', '10.0.0.5');
        const correo = db.estado.buzon[0];
        expect(correo?.destinatario).toBe('limite.uno@demo.example');
        expect(correo?.asunto).toBe('Recuperacion de acceso (demo sintetica)');
        expect(correo?.cuerpo).toContain('vence en 15 minutos: http://localhost:8765/recuperar?token=');
    });
    it('una nueva solicitud invalida los tokens activos previos', async () => {
        const { db, servicio } = crearEscenario();
        await servicio.solicitar('limite.uno', '10.0.0.6');
        const primero = tokenDelUltimoCorreo(db);
        await servicio.solicitar('limite.uno', '10.0.0.6');
        const segundo = tokenDelUltimoCorreo(db);
        expect(primero).not.toBe(segundo);
        await expect(servicio.confirmar(primero, CLAVE_NUEVA, '10.0.0.7'))
            .rejects.toMatchObject({ estado: 400, codigo: 'TOKEN_INVALIDO' });
    });
});
describe('recuperacion: confirmacion (RecuperacionNoEnumera + reuso)', () => {
    it('token de un solo uso: reutilizar devuelve TOKEN_INVALIDO y la clave nueva queda activa', async () => {
        const { db, servicio, cerrarSesiones, idUsuario } = crearEscenario();
        await servicio.solicitar('limite.uno', '10.0.1.1');
        const token = tokenDelUltimoCorreo(db);
        await expect(servicio.confirmar(token, CLAVE_NUEVA, '10.0.1.2')).resolves.toBeUndefined();
        await expect(servicio.confirmar(token, 'Otra-Clave-Sintetica-2027', '10.0.1.2'))
            .rejects.toMatchObject({ estado: 400, codigo: 'TOKEN_INVALIDO' });
        const usuario = db.estado.usuarios.find((u) => u.id === idUsuario);
        expect(usuario?.clave_hash).toBe(`$2b$12$fake${sha256Hex(CLAVE_NUEVA)}`);
        expect(cerrarSesiones).toHaveBeenCalledWith(idUsuario, 1);
        expect(db.estado.auditoria.map((a) => a.evento)).toContain('RECUPERACION_CONFIRMADA');
    });
    it('clave no valida revierte el consumo del token: el enlace sigue sirviendo', async () => {
        const { db, servicio, cerrarSesiones } = crearEscenario();
        await servicio.solicitar('limite.uno', '10.0.2.1');
        const token = tokenDelUltimoCorreo(db);
        await expect(servicio.confirmar(token, 'corta', '10.0.2.2'))
            .rejects.toMatchObject({ estado: 400, codigo: 'CLAVE_NO_VALIDA' });
        expect(cerrarSesiones).not.toHaveBeenCalled();
        await expect(servicio.confirmar(token, CLAVE_NUEVA, '10.0.2.2')).resolves.toBeUndefined();
    });
    it('token desconocido responde TOKEN_INVALIDO sin tocar usuarios', async () => {
        const { servicio } = crearEscenario();
        await expect(servicio.confirmar(generarToken(), CLAVE_NUEVA, '10.0.3.1'))
            .rejects.toMatchObject({ estado: 400, codigo: 'TOKEN_INVALIDO',
            message: 'El enlace no es valido o ya no esta disponible.' });
    });
    it('token vencido en la BD se rechaza (equivalente a expira_en en el pasado)', async () => {
        const { db, servicio } = crearEscenario();
        await servicio.solicitar('limite.uno', '10.0.4.1');
        const token = tokenDelUltimoCorreo(db);
        for (const k of db.estado.tokens) {
            k.vencido = true;
        }
        await expect(servicio.confirmar(token, CLAVE_NUEVA, '10.0.4.2'))
            .rejects.toMatchObject({ estado: 400, codigo: 'TOKEN_INVALIDO' });
    });
    it('limite de confirmacion por IP usa la ventana de login (900 s) como Retry-After', async () => {
        const { servicio } = crearEscenario({ confirmacionPorIp: 1 });
        await expect(servicio.confirmar(generarToken(), CLAVE_NUEVA, '10.0.5.1')).rejects.toMatchObject({ estado: 400 });
        await expect(servicio.confirmar(generarToken(), CLAVE_NUEVA, '10.0.5.1'))
            .rejects.toMatchObject({ estado: 429, reintentarSegundos: 900 });
    });
});
describe('validacion de cuerpos (@NotBlank / @Size)', () => {
    it('usuario en blanco o ausente se rechaza con 400', () => {
        expect(() => validarSolicitudRecuperacion({ usuario: '   ' })).toThrow(AccesoRecuperacionError);
        expect(() => validarSolicitudRecuperacion({})).toThrow(AccesoRecuperacionError);
        expect(() => validarSolicitudRecuperacion(null)).toThrow(AccesoRecuperacionError);
    });
    it('usuario de mas de 64 caracteres se rechaza', () => {
        expect(() => validarSolicitudRecuperacion({ usuario: 'a'.repeat(65) })).toThrow(AccesoRecuperacionError);
        expect(validarSolicitudRecuperacion({ usuario: 'a'.repeat(64) }).usuario).toHaveLength(64);
    });
    it('token (max 128) y clave (max 256) son obligatorios', () => {
        expect(() => validarConfirmacionRecuperacion({ token: '', clave: CLAVE_NUEVA })).toThrow();
        expect(() => validarConfirmacionRecuperacion({ token: 'x'.repeat(129), clave: CLAVE_NUEVA })).toThrow();
        expect(() => validarConfirmacionRecuperacion({ token: 'x', clave: 'y'.repeat(257) })).toThrow();
        expect(validarConfirmacionRecuperacion({ token: 'x', clave: CLAVE_NUEVA })).toEqual({
            token: 'x',
            clave: CLAVE_NUEVA,
        });
    });
});
//# sourceMappingURL=recuperacion.test.js.map