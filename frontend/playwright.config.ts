import { defineConfig, devices } from '@playwright/test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173'

// Tests are classified by the REAL directory of this checkout, never by a name pattern: a checkout directory called
// e.g. "scms-coach-fix" must not pull unrelated specs into the SCMS-78 project.
const CONFIG_DIR = dirname(fileURLToPath(import.meta.url))
const SCMS78_DIR = join(CONFIG_DIR, 'e2e', 'scms78')
const SCMS78_DIR_PATTERN = new RegExp(`^${SCMS78_DIR.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\\\/]`)
const scms78Enabled = process.env.SCMS78_E2E === '1'
const skipWebServer = process.env.E2E_SKIP_WEBSERVER === 'true'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],
  use: {
    baseURL,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    // Shared specs (everything under e2e/ except e2e/scms78/): this is what `npm run test:e2e` runs.
    {
      name: 'chromium',
      testIgnore: [SCMS78_DIR_PATTERN],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    // SCMS-78 integration suite: only defined for `npm run test:e2e:scms78`, which owns a disposable database and backend.
    ...(scms78Enabled
      ? [
          {
            name: 'scms78-preflight',
            testDir: SCMS78_DIR,
            testMatch: [/preflight\.setup\.ts$/],
            use: { ...devices['Desktop Chrome'] },
          },
          {
            name: 'scms78',
            testDir: SCMS78_DIR,
            testIgnore: [/preflight\.setup\.ts$/],
            dependencies: ['scms78-preflight'],
            use: {
              ...devices['Desktop Chrome'],
              viewport: { width: 1440, height: 900 },
            },
          },
        ]
      : []),
  ],
  webServer: skipWebServer
    ? undefined
    : {
        command: 'npm run dev -- --port 5173 --strictPort',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
})
