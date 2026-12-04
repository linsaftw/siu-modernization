import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../src/platform/config/index.js';
const BASE = { DATABASE_URL: 'postgres://demo:demo@127.0.0.1:5432/demo' };
describe('loadConfig', () => {
    it('aplica defaults cuando solo se informa DATABASE_URL', () => {
        const cfg = loadConfig(BASE);
        expect(cfg.port).toBe(8080);
        expect(cfg.host).toBe('0.0.0.0');
        expect(cfg.nodeEnv).toBe('development');
        expect(cfg.logLevel).toBe('info');
        expect(cfg.database.poolMax).toBe(10);
        expect(cfg.database.url).toBe(BASE.DATABASE_URL);
    });
    it('convierte PORT y limites numericos desde strings de entorno', () => {
        const cfg = loadConfig({ ...BASE, PORT: '3000', DB_POOL_MAX: '4', SHUTDOWN_TIMEOUT_MS: '2500' });
        expect(cfg.port).toBe(3000);
        expect(cfg.database.poolMax).toBe(4);
        expect(cfg.shutdownTimeoutMs).toBe(2500);
    });
    it('trata variables vacias como ausentes y usa el default', () => {
        const cfg = loadConfig({ ...BASE, PORT: '' });
        expect(cfg.port).toBe(8080);
    });
    it('rechaza DATABASE_URL ausente', () => {
        expect(() => loadConfig({})).toThrow(ConfigError);
    });
    it('rechaza PORT fuera de rango', () => {
        expect(() => loadConfig({ ...BASE, PORT: '70000' })).toThrow(ConfigError);
    });
    it('rechaza NODE_ENV fuera de enum', () => {
        expect(() => loadConfig({ ...BASE, NODE_ENV: 'staging' })).toThrow(ConfigError);
    });
    it('no repite valores sensibles en el error (credenciales de DATABASE_URL)', () => {
        const secret = 'CLAVE_SECRETA_NO_DEBE_APARECER';
        let caught;
        try {
            loadConfig({ DATABASE_URL: `http://user:${secret}@host/db`, PORT: 'abc' });
        }
        catch (err) {
            caught = err;
        }
        expect(caught).toBeInstanceOf(ConfigError);
        const issues = caught.issues;
        expect(issues.length).toBeGreaterThanOrEqual(2);
        expect(caught.message).not.toContain(secret);
        expect(issues.join('\n')).not.toContain(secret);
    });
    it('ignora variables no declaradas', () => {
        const cfg = loadConfig({ ...BASE, OTRA_VARIABLE: 'x' });
        expect(Object.keys(cfg)).not.toContain('OTRA_VARIABLE');
    });
});
//# sourceMappingURL=config.test.js.map