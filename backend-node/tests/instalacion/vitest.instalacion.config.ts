import { defineConfig } from 'vitest/config';

// Config focal sin globalSetup de DB: decision de arranque sin Docker ni PostgreSQL.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/instalacion/arranque-instalacion.test.ts'],
    passWithNoTests: false,
    restoreMocks: true,
    clearMocks: true,
    reporters: ['default'],
  },
});
