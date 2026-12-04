import { defineConfig } from 'vitest/config';
export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        passWithNoTests: false,
        restoreMocks: true,
        clearMocks: true,
        reporters: ['default'],
        globalSetup: ['tests/soporte/globalSetup.ts'],
    },
});
//# sourceMappingURL=vitest.config.js.map