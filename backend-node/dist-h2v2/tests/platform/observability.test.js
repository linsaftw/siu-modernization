import { describe, expect, it } from 'vitest';
import { buildLoggerOptions, pathOnly, REDACTED_PATHS } from '../../src/platform/observability/logger.js';
describe('logger sin PII', () => {
    it('pathOnly quita el query string', () => {
        expect(pathOnly('/api/demo/v1/x?dni=123&token=abc')).toBe('/api/demo/v1/x');
        expect(pathOnly('/api/demo/v1/health')).toBe('/api/demo/v1/health');
    });
    it('redacta cabeceras de autenticacion y campos sensibles', () => {
        expect(REDACTED_PATHS).toContain('req.headers.authorization');
        expect(REDACTED_PATHS).toContain('req.headers.cookie');
        expect(REDACTED_PATHS).toContain('*.password');
    });
    it('serializer de request registra solo method y path', () => {
        const opts = buildLoggerOptions('info');
        const serializers = opts.serializers;
        const out = serializers['req']?.({ method: 'GET', url: '/a/b?email=x@y.z' });
        expect(out).toEqual({ method: 'GET', url: '/a/b' });
    });
});
//# sourceMappingURL=observability.test.js.map