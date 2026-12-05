import { describe, expect, it } from 'vitest';
import { buildServer } from '../../src/platform/http/server.js';
import { testConfig } from '../helpers/config.js';

describe('health/ready', () => {
  it('503 sin pool configurado y sin exigir sesion', async () => {
    const app = buildServer({ config: testConfig(), logging: false });
    const r = await app.inject({ method: 'GET', url: '/api/demo/v1/health/ready' });
    expect(r.statusCode).toBe(503);
    expect(r.json().estado).toBe('no-listo');
    await app.close();
  });
});
