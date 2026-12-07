import { defineConfig } from 'vitest/config';

// Config focal sin globalSetup de DB: los tests de esta carpeta son de logica pura.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/migrador/migrar-guardia.test.ts'],
    passWithNoTests: false,
    restoreMocks: true,
    clearMocks: true,
    reporters: ['default'],
  },
});
