import { describe, expect, it } from 'vitest';
import { firmarWebhook, parsearTimestamp, verificarWebhook } from '../../src/modules/pagos/firma.js';
import { errorDeValidacionEvento, parsearEvento } from '../../src/modules/pagos/evento.js';
// Secreto y cuerpos sinteticos. Nunca credenciales reales.
const SECRETO = 'secreto-sandbox-sintetico-0001';
const AHORA = 1_800_000_000;
const CUERPO = Buffer.from('{"eventId":"evt-2027-0001","tipo":"payment.succeeded","referencia":"PAG-ABCD1234","monto":"120.50","moneda":"ARS"}', 'utf8');
describe('firma HMAC del webhook sandbox', () => {
    it('firma valida dentro de la ventana', () => {
        const firma = firmarWebhook(SECRETO, AHORA, CUERPO);
        expect(firma.startsWith('v1=')).toBe(true);
        expect(firma).toHaveLength(3 + 64);
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, firma, AHORA)).toBe(true);
    });
    it('acepta el borde exacto de tolerancia (300 s) y rechaza 301 s', () => {
        const firma = firmarWebhook(SECRETO, AHORA, CUERPO);
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, firma, AHORA + 300)).toBe(true);
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, firma, AHORA + 301)).toBe(false);
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, firma, AHORA - 301)).toBe(false);
    });
    it('rechaza replay fuera de ventana aunque la firma sea correcta', () => {
        const firma = firmarWebhook(SECRETO, AHORA, CUERPO);
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, firma, AHORA + 3600)).toBe(false);
    });
    it('cambiar un solo byte del cuerpo invalida la firma', () => {
        const firma = firmarWebhook(SECRETO, AHORA, CUERPO);
        const alterado = Buffer.from(CUERPO);
        alterado[alterado.length - 2] = alterado[alterado.length - 2] === 0x44 ? 0x45 : 0x44;
        expect(verificarWebhook(SECRETO, AHORA, alterado, firma, AHORA)).toBe(false);
    });
    it('firma sobre bytes exactos: un espacio extra en el cuerpo cambia la firma', () => {
        const firma = firmarWebhook(SECRETO, AHORA, CUERPO);
        const conEspacio = Buffer.from(`${CUERPO.toString('utf8')} `, 'utf8');
        expect(verificarWebhook(SECRETO, AHORA, conEspacio, firma, AHORA)).toBe(false);
    });
    it('rechaza secreto vacio, firma sin prefijo v1, longitud distinta y hex incorrecto', () => {
        const firma = firmarWebhook(SECRETO, AHORA, CUERPO);
        expect(verificarWebhook('', AHORA, CUERPO, firma, AHORA)).toBe(false);
        expect(verificarWebhook('   ', AHORA, CUERPO, firma, AHORA)).toBe(false);
        expect(verificarWebhook(undefined, AHORA, CUERPO, firma, AHORA)).toBe(false);
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, firma.slice(3), AHORA)).toBe(false);
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, firma.slice(0, -2), AHORA)).toBe(false);
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, undefined, AHORA)).toBe(false);
        const otraFirma = `v1=${'0'.repeat(64)}`;
        expect(verificarWebhook(SECRETO, AHORA, CUERPO, otraFirma, AHORA)).toBe(false);
    });
    it('el timestamp firmado debe coincidir con el recibido', () => {
        const firma = firmarWebhook(SECRETO, AHORA, CUERPO);
        expect(verificarWebhook(SECRETO, AHORA + 1, CUERPO, firma, AHORA + 1)).toBe(false);
    });
    it('parsea timestamp como Long.parseLong: signo opcional, rechaza basura', () => {
        expect(parsearTimestamp('1800000000')).toBe(AHORA);
        expect(parsearTimestamp('+1800000000')).toBe(AHORA);
        expect(parsearTimestamp('18e8')).toBeNull();
        expect(parsearTimestamp(' 1800000000')).toBeNull();
        expect(parsearTimestamp('')).toBeNull();
        expect(parsearTimestamp(undefined)).toBeNull();
    });
});
describe('validacion del evento sandbox', () => {
    const base = {
        eventId: 'evt-2027-0001',
        tipo: 'payment.succeeded',
        referencia: 'PAG-ABCD1234',
        monto: '120.50',
        moneda: 'ARS',
    };
    it('acepta un evento valido', () => {
        expect(errorDeValidacionEvento(base)).toBeNull();
    });
    it('rechaza monto float, con 3 decimales, cero o negativo', () => {
        expect(errorDeValidacionEvento({ ...base, monto: 120.5 })).toBe('monto invalido');
        expect(errorDeValidacionEvento({ ...base, monto: '120.500' })).toBe('monto invalido');
        expect(errorDeValidacionEvento({ ...base, monto: '0' })).toBe('monto invalido');
        expect(errorDeValidacionEvento({ ...base, monto: '-1.00' })).toBe('monto invalido');
    });
    it('rechaza tipo, referencia, moneda y event_id invalidos', () => {
        expect(errorDeValidacionEvento({ ...base, tipo: 'payment.refunded' })).toBe('tipo de evento no soportado');
        expect(errorDeValidacionEvento({ ...base, referencia: 'pag-abcd1234' })).toBe('referencia invalida');
        expect(errorDeValidacionEvento({ ...base, moneda: 'ars' })).toBe('moneda invalida');
        expect(errorDeValidacionEvento({ ...base, eventId: 'corto' })).toBe('event_id invalido');
    });
    it('JSON no objeto o mal formado devuelve null', () => {
        expect(parsearEvento(Buffer.from('[1,2]', 'utf8'))).toBeNull();
        expect(parsearEvento(Buffer.from('{no-json', 'utf8'))).toBeNull();
        expect(parsearEvento(CUERPO)).not.toBeNull();
    });
});
//# sourceMappingURL=firma.test.js.map