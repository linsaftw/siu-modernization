import { describe, expect, it } from 'vitest';
import { buildServer } from '../../src/platform/http/server.js';
import { testConfig } from '../helpers/config.js';

describe('cabeceras de seguridad', () => {
  it('CSP, nosniff, DENY y Referrer-Policy en toda respuesta; sin HSTS fuera de produccion', async () => {
    const app = buildServer({ config: testConfig(), logging: false });
    const r = await app.inject({ method: 'GET', url: '/api/demo/v1/health/ready' });
    expect(r.headers['content-security-policy']).toContain("default-src 'self'");
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(r.headers['strict-transport-security']).toBeUndefined();
    await app.close();
  });

  it('HSTS en produccion', async () => {
    const app = buildServer({ config: testConfig({ nodeEnv: 'production' }), logging: false });
    const r = await app.inject({ method: 'GET', url: '/api/demo/v1/health/ready' });
    expect(r.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    await app.close();
  });
});
