import { defineConfig, devices } from '@playwright/test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertLoopbackHttpUrl, assertNoLegacyEnv } from './lib/stack-identity.mjs'
import { discoverSharedSpecs } from './helpers/spec-discovery.ts'
import { classificationProblems, WRITE_SPEC_FILES } from './helpers/write-specs.ts'

const ownedRun = process.env.SCMS_E2E_OWNED === '1'
// A runtime variable of the previous naming must fail loudly: silently ignoring it would run with a different guard configuration.
assertNoLegacyEnv(process.env)
// In an owned run the base URL is the Vite server of the runner; a different value (an inherited variable, a decoy) is refused when the
// config loads, before any project exists. Outside an owned run the shared specs may target the developer's own stack.
const baseURL = ownedRun
  ? assertLoopbackHttpUrl(process.env.E2E_BASE_URL ?? 'http://localhost:5173', { name: 'E2E_BASE_URL', port: 5173 })
  : (process.env.E2E_BASE_URL ?? 'http://localhost:5173')

// Tests are classified by the REAL directory of this checkout, never by a name pattern: a checkout directory called
// e.g. "scms-coach-fix" must not pull unrelated specs into the integration project.
// This file lives in e2e/ at the repository root: e2e/ is its own npm project, and the frontend project (the application, started by Vite
// with ITS dependencies) is the sibling directory frontend/.
const CONFIG_DIR = dirname(fileURLToPath(import.meta.url))
const FRONTEND_DIR = join(CONFIG_DIR, '..', 'frontend')
const SPECS_DIR = join(CONFIG_DIR, 'specs')
const INTEGRATION_DIR = join(SPECS_DIR, 'integration')
const INTEGRATION_DIR_PATTERN = new RegExp(`^${INTEGRATION_DIR.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\\\/]`)
const integrationEnabled = ownedRun
const skipWebServer = process.env.E2E_SKIP_WEBSERVER === 'true'

// Fail closed on write safety: every shared spec must be classified (e2e/helpers/write-specs.ts), and the specs that write
// data are not even loaded unless the run was started by e2e/runner.mjs (the only owner of a disposable database).
// Ownership itself is verified again, from the container label and an in-database marker, by installWriteGuard().
// Discovery is recursive and mirrors Playwright's own testMatch, so a spec in a sub-directory cannot escape classification.
const sharedSpecFiles = discoverSharedSpecs(SPECS_DIR)
const classification = classificationProblems(sharedSpecFiles)
if (classification.length > 0) {
  throw new Error(`Playwright config refused to load; classify the specs first:\n  - ${classification.join('\n  - ')}`)
}
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Anchored on the full path of the checkout's specs directory plus the relative path: same base name in another directory is another spec.
const writeSpecPatterns = integrationEnabled
  ? []
  : WRITE_SPEC_FILES.map((f) => new RegExp(`^${escapeRegExp(SPECS_DIR)}[\\\\/]${escapeRegExp(f).replace(/\//g, '[\\\\/]')}$`))
if (writeSpecPatterns.length > 0 && !process.env.TEST_WORKER_INDEX && !process.env.PW_E2E_QUIET) {
  console.log(`[e2e] ${WRITE_SPEC_FILES.length} spec file(s) that write data are not part of this run (they need the disposable stack: npm run test:all).`)
}

export default defineConfig({
  testDir: SPECS_DIR,
  // Artifacts belong to the E2E project: e2e/test-results and e2e/playwright-report (both git-ignored).
  outputDir: join(CONFIG_DIR, 'test-results'),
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
    ['html', { open: 'never', outputFolder: join(CONFIG_DIR, 'playwright-report') }],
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
    // Shared specs (everything under e2e/specs/ except e2e/specs/integration/): this is what `npm test` runs.
    {
      name: 'chromium',
      testIgnore: [INTEGRATION_DIR_PATTERN, ...writeSpecPatterns],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    // E2E integration suite: only defined for `npm run test:integration`, which owns a disposable database and backend.
    ...(integrationEnabled
      ? [
          {
            name: 'integration-preflight',
            testDir: INTEGRATION_DIR,
            testMatch: [/preflight\.setup\.ts$/],
            use: { ...devices['Desktop Chrome'] },
          },
          {
            name: 'integration',
            testDir: INTEGRATION_DIR,
            testIgnore: [/preflight\.setup\.ts$/],
            dependencies: ['integration-preflight'],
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
        // The same Vite the runner starts: the frontend's own binary, started from frontend/ with the e2e Vite config (see e2e/vite.config.mjs).
        command: 'npx vite --config ../e2e/vite.config.mjs --port 5173 --strictPort',
        cwd: FRONTEND_DIR,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
})
