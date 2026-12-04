import { defineConfig, devices } from '@playwright/test'

// Ejecutar desde frontend/ con el servidor del demo levantado:
//   PORT=8765 node scripts/serve-public.mjs --offline
//   E2E_BASE_URL=http://localhost:8765 npx playwright test -c ../e2e/playwright.config.ts
// Las dependencias (@playwright/test, @axe-core/playwright) están en frontend/package.json.

export default defineConfig({
  testDir: '.',
  outputDir: '../.artifacts/e2e/test-results',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['junit', { outputFile: process.env.E2E_JUNIT_FILE || '../.artifacts/e2e/junit.xml' }]],
  globalSetup: require.resolve('./global-setup'),
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8765',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'movil-360', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 740 } } },
    { name: 'tablet-768', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'escritorio-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
})
