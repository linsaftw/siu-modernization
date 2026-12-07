import { defineConfig } from 'vitest/config';

// Config focal B3-W04: sin DB, sin Docker y sin globalSetup.
export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'tests/instalacion/estado-instalacion.test.ts',
      'tests/instalacion/arranque-config-invalida.test.ts',
    ],
    passWithNoTests: false,
    restoreMocks: true,
    clearMocks: true,
    reporters: ['default'],
  },
});
