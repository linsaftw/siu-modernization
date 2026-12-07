import { defineConfig } from 'vitest/config';

/** Config focal sin globalSetup de DB: las pruebas D09 usan solo fixtures JSON en tmp. */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/factory/*.test.ts'],
    passWithNoTests: false,
    restoreMocks: true,
    clearMocks: true,
    reporters: ['default'],
  },
});
