/**
 * Pruebas unitarias del modulo inscripcion sin base de datos: recibo (SHA-256, contenido,
 * formato ISO_INSTANT), plazo de baja, deteccion de bloqueo y forma de los errores HTTP.
 * Las pruebas de SQL, concurrencia y auditoria estan en *.db.test.ts (requieren DATABASE_URL).
 */
import Fastify, {} from 'fastify';
import { describe, expect, it } from 'vitest';
import { InscripcionError, problemaDe } from '../../src/modules/inscripcion/errores.js';
import inscripcionPlugin, { BASE_INSCRIPCION } from '../../src/modules/inscripcion/index.js';
import { contenidoRecibo, formatoIsoInstant, numeroRecibo, sha256Hex } from '../../src/modules/inscripcion/recibo.js';
import { esBloqueo, verificarPlazo } from '../../src/modules/inscripcion/servicio.js';
const ofertaBase = {
    ofertaId: 'OF-1', codigo: 'SYN-OF-1', nombre: 'x', cupoTotal: 5, cupoOcupado: 0,
    abierta: true, bajaHasta: null, carreraId: 'C1',
};
describe('recibo (ReciboInscripcion)', () => {
    it('sha256Hex produce el digest hexadecimal conocido', () => {
        expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });
    it('numeroRecibo tiene el formato REC-AAAA-NNNNNN', () => {
        expect(numeroRecibo(2027, 1)).toBe('REC-2027-000001');
        expect(numeroRecibo(2027, 123456)).toBe('REC-2027-123456');
    });
    it('formatoIsoInstant replica ISO_INSTANT: 0, 3 o 6 decimales segun corresponda', () => {
        expect(formatoIsoInstant('2027-03-01T10:00:00.000000Z')).toBe('2027-03-01T10:00:00Z');
        expect(formatoIsoInstant('2027-03-01T10:00:00.123000Z')).toBe('2027-03-01T10:00:00.123Z');
        expect(formatoIsoInstant('2027-03-01T10:00:00.123456Z')).toBe('2027-03-01T10:00:00.123456Z');
    });
    it('contenidoRecibo es determinista y lleva las lineas del baseline', () => {
        const texto = contenidoRecibo({
            numeroRecibo: 'REC-2027-000001', tipo: 'INSCRIPCION', institucionId: 'SYN-1', alumnoId: 'SYN-A',
            ofertaId: 'OF-1', solicitudId: '00000000-0000-0000-0000-000000000001',
            eventoIso: '2027-03-01T10:00:00.500000Z',
        });
        expect(texto).toBe('RECIBO DE INSCRIPCION (DEMO, DATOS SINTETICOS)\n' +
            'numero: REC-2027-000001\ntipo: INSCRIPCION\ninstitucion: SYN-1\nalumno: SYN-A\n' +
            'oferta: OF-1\nsolicitud: 00000000-0000-0000-0000-000000000001\n' +
            'evento: 2027-03-01T10:00:00.500Z\n');
    });
});
describe('plazo de baja (verificarPlazo)', () => {
    it('sin bajaHasta nunca vence', () => {
        expect(() => verificarPlazo(ofertaBase, '2099-01-01T00:00:00.000000Z')).not.toThrow();
    });
    it('despues de bajaHasta responde fuera_de_plazo_baja (422)', () => {
        const oferta = { ...ofertaBase, bajaHasta: '2027-03-01T10:00:00.000000Z' };
        expect(() => verificarPlazo(oferta, '2027-03-01T10:00:00.000001Z')).toThrow(InscripcionError);
        try {
            verificarPlazo(oferta, '2027-03-01T10:00:00.000001Z');
        }
        catch (e) {
            expect(e.estado).toBe(422);
            expect(e.codigo).toBe('fuera_de_plazo_baja');
        }
    });
    it('exactamente en bajaHasta todavia esta dentro de plazo (isAfter estricto)', () => {
        const oferta = { ...ofertaBase, bajaHasta: '2027-03-01T10:00:00.000000Z' };
        expect(() => verificarPlazo(oferta, '2027-03-01T10:00:00.000000Z')).not.toThrow();
    });
});
describe('deteccion de bloqueo (esBloqueo)', () => {
    it('reconoce 40001, 40P01 y 55P03 en la cadena de causas', () => {
        expect(esBloqueo({ code: '40001' })).toBe(true);
        expect(esBloqueo({ code: '40P01' })).toBe(true);
        expect(esBloqueo({ code: '55P03' })).toBe(true);
        expect(esBloqueo(new Error('x', { cause: { code: '40P01' } }))).toBe(true);
    });
    it('no reintenta otros errores', () => {
        expect(esBloqueo({ code: '23505' })).toBe(false);
        expect(esBloqueo(new Error('sin codigo'))).toBe(false);
        expect(esBloqueo(undefined)).toBe(false);
    });
});
describe('forma de error HTTP (ProblemDetail, como InscripcionErrores.java)', () => {
    it('problemaDe emite detail, instance, status, title = codigo y propiedad codigo, sin type', () => {
        const p = problemaDe(new InscripcionError(409, 'ya_inscripto', 'El alumno ya tiene una inscripcion activa en esta oferta.'), '/api/demo/v1/inscripcion/solicitudes');
        expect(Object.keys(p)).toEqual(['detail', 'instance', 'status', 'title', 'codigo']);
        expect(p).toEqual({
            detail: 'El alumno ya tiene una inscripcion activa en esta oferta.',
            instance: '/api/demo/v1/inscripcion/solicitudes',
            status: 409,
            title: 'ya_inscripto',
            codigo: 'ya_inscripto',
        });
    });
});
/** Pool que no debe usarse: las validaciones de entrada responden antes de tocar la base. */
const poolNoUsado = {
    connect: () => Promise.reject(new Error('la base no debe usarse en esta prueba')),
};
async function appDeValidacion() {
    const app = Fastify({ logger: false });
    await app.register(inscripcionPlugin, {
        pool: poolNoUsado,
        resolveIdentidad: () => ({ institucionId: 'SYN-1', alumnoId: 'SYN-A' }),
    });
    return app;
}
describe('plugin inscripcion: validaciones previas a la base', () => {
    it('POST sin Idempotency-Key responde 400 idempotency_key_invalida en formato problema', async () => {
        const app = await appDeValidacion();
        const res = await app.inject({
            method: 'POST',
            url: `${BASE_INSCRIPCION}/solicitudes`,
            payload: { ofertaId: 'OF-1' },
        });
        expect(res.statusCode).toBe(400);
        expect(res.headers['content-type']).toContain('application/problem+json');
        expect(res.json()).toMatchObject({ title: 'idempotency_key_invalida', status: 400, codigo: 'idempotency_key_invalida' });
        await app.close();
    });
    it('POST con ofertaId en blanco responde 400 Bad Request (validacion de Spring)', async () => {
        const app = await appDeValidacion();
        const res = await app.inject({
            method: 'POST',
            url: `${BASE_INSCRIPCION}/solicitudes`,
            headers: { 'idempotency-key': 'clave-1' },
            payload: { ofertaId: '   ' },
        });
        // Spring sin handler en InscripcionErrores: error por defecto {timestamp, status, error, path}.
        expect(res.statusCode).toBe(400);
        expect(res.headers['content-type']).toBe('application/json');
        expect(res.json()).toMatchObject({ status: 400, error: 'Bad Request', path: `${BASE_INSCRIPCION}/solicitudes` });
        await app.close();
    });
    it('page fuera de rango responde 400 pagina_invalida sin consultar la base', async () => {
        const app = await appDeValidacion();
        const res = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/ofertas?page=10001` });
        expect(res.statusCode).toBe(400);
        expect(res.json()).toMatchObject({ codigo: 'pagina_invalida' });
        await app.close();
    });
    it('sin identidad de alumno responde 401 sin_identidad_alumno', async () => {
        const app = Fastify({ logger: false });
        await app.register(inscripcionPlugin, { pool: poolNoUsado, resolveIdentidad: () => undefined });
        const res = await app.inject({ method: 'GET', url: `${BASE_INSCRIPCION}/solicitudes` });
        expect(res.statusCode).toBe(401);
        expect(res.json()).toMatchObject({ codigo: 'sin_identidad_alumno' });
        await app.close();
    });
    it('DELETE de lista de espera con id no numerico responde 400', async () => {
        const app = await appDeValidacion();
        const res = await app.inject({ method: 'DELETE', url: `${BASE_INSCRIPCION}/lista-espera/abc` });
        expect(res.statusCode).toBe(400);
        await app.close();
    });
});
//# sourceMappingURL=reglas.test.js.map