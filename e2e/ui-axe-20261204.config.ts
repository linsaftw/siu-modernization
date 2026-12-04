import { defineConfig, devices } from '@playwright/test'

// Config propia del gate UI 360/768/1440 (2026-12-04). Sin globalSetup: no requiere backend.
export default defineConfig({
  testDir: '.',
  testMatch: /ui-axe-20261204\.spec\.ts$/,
  outputDir: '../.artifacts/ui-axe-20261204/test-results',
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: '../.artifacts/ui-axe-20261204/results.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:18110',
    trace: 'off',
    screenshot: 'off',
  },
  projects: [
    { name: 'movil-360', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 740 } } },
    { name: 'tablet-768', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'escritorio-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
})
