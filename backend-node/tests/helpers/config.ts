import type { AppConfig } from '../../src/platform/config/index.js';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'test',
    host: '127.0.0.1',
    port: 0,
    logLevel: 'silent',
    bodyLimitBytes: 1_048_576,
    shutdownTimeoutMs: 5_000,
    database: {
      url: 'postgres://demo:demo@127.0.0.1:5432/demo',
      poolMax: 2,
      idleTimeoutMs: 1_000,
      connectionTimeoutMs: 1_000,
      statementTimeoutMs: 1_000,
    },
    ...overrides,
  };
}
