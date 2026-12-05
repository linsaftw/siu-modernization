import { defineConfig, devices } from '@playwright/test'

// Config propia de rutas-axe.spec.ts. Sin globalSetup: no requiere sesion ni backend.
export default defineConfig({
  testDir: '.',
  testMatch: /rutas-axe\.spec\.ts$/,
  outputDir: '../.artifacts/rutas-axe/test-results',
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: '../.artifacts/rutas-axe/results.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8765',
    trace: 'off',
    screenshot: 'off',
  },
  projects: [
    { name: 'movil-360', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 740 } } },
    { name: 'tablet-768', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'escritorio-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
})
