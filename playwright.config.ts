import { defineConfig, devices } from '@playwright/test'

/**
 * E2E against the real stack (identity :8090, stream :8092, media :1935/:8091, MinIO :9000) started
 * separately, e.g. `make nxl-up-all` (edge) or `make nxl-media-up` in nexuslive-be. The dev server is started here.
 * E2E_PUBLISH_CMD (optional) publishes a test stream with the key the test creates.
 */
/** Same default as `APP_URL` in e2e/helpers.ts; another port (a second dev server) sets E2E_BASE_URL. */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173'

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    // Selectors use the Vietnamese copy; the UI follows the browser language on first visit.
    locale: 'vi-VN',
    launchOptions: process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], locale: 'vi-VN' } }],
  webServer: {
    command: 'pnpm dev --strictPort',
    url: baseURL,
    reuseExistingServer: true,
  },
})
