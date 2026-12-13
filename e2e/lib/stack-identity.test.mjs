import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { assertFrontendServesApi, assertLoopbackHttpUrl, assertNoLegacyEnv, extractViteApiBase, parseRunnerArgs } from './stack-identity.mjs'

describe('base URL validation', () => {
  const ok = (value, port) => assertLoopbackHttpUrl(value, { name: 'URL', port })
  it('accepts loopback http URLs on the expected port', () => {
    assert.equal(ok('http://localhost:5012', 5012), 'http://localhost:5012')
    assert.equal(ok('http://127.0.0.1:5173/', 5173), 'http://127.0.0.1:5173')
    assert.equal(ok('http://[::1]:5012', 5012), 'http://[::1]:5012')
  })
  for (const [label, value, pattern] of [
    ['https scheme', 'https://localhost:5012', /scheme must be http/],
    ['another host', 'http://dev.example.com:5012', /host must be/],
    ['a look-alike host', 'http://localhost.evil.test:5012', /host must be/],
    ['userinfo that hides the real host', 'http://localhost:5012@evil.test:5012', /host must be|credentials/],
    ['another port', 'http://localhost:5013', /port must be 5012/],
    ['no explicit port', 'http://localhost', /port must be 5012/],
    ['credentials', 'http://user:pw@localhost:5012', /credentials/],
    ['a path', 'http://localhost:5012/api', /path, query/],
    ['a query', 'http://localhost:5012/?x=1', /path, query/],
    ['an empty value', '', /not set/],
    ['garbage', 'not a url', /not a valid URL/],
  ]) it(`rejects ${label}`, () => assert.throws(() => ok(value, 5012), pattern))
})

describe('legacy runtime configuration', () => {
  it('accepts an environment without the previous variable names', () => {
    assert.doesNotThrow(() => assertNoLegacyEnv({ PATH: '/bin', SCMS_E2E_OWNED: '1', SCMS_E2E_RUN_ID: 'a1b2c3d4e5' }))
  })
  for (const key of ['SCMS78_E2E', 'SCMS78_STACK_FILE', 'SCMS78_RUN_ID', 'SCMS78_RUN_BUDGET_MINUTES', 'SCMS78_PG_CONTAINER']) {
    it(`refuses ${key} instead of silently ignoring it`, () => {
      assert.throws(() => assertNoLegacyEnv({ [key]: 'x' }), (error) => {
        assert.match(error.message, new RegExp(`${key}.*no longer supported`))
        assert.doesNotMatch(error.message, /=x|: x/, 'the value must not be printed')
        return true
      })
    })
  }
})

describe('runner command line', () => {
  it('keeps the runner flags and passes ordinary Playwright options through', () => {
    const r = parseRunnerArgs(['--with-shared', '--grep', 'C03', 'e2e/specs/integration/coach-schedule.spec.ts', '--retries=0', '--simulate=dirty-state'])
    assert.deepEqual(r, { withShared: true, sharedOnly: false, simulate: 'dirty-state', passthrough: ['--grep', 'C03', 'e2e/specs/integration/coach-schedule.spec.ts', '--retries=0'] })
  })
  for (const flag of ['--no-deps', '--project=integration', '--project', '-c', '--config=other.config.ts', '--config', '-j', '--workers=4', '--fully-parallel', '--ui', '--debug', '--base-url=http://x', '--pass-with-no-tests', '--tsconfig=x', '--test-list=x']) {
    it(`refuses ${flag}`, () => assert.throws(() => parseRunnerArgs([flag]), /not accepted by the runner/))
  }
  it('refuses contradictory or unknown runner flags', () => {
    assert.throws(() => parseRunnerArgs(['--with-shared', '--shared-only']), /exclude each other/)
    assert.throws(() => parseRunnerArgs(['--simulate=drop-guard']), /Unknown --simulate hook/)
    assert.throws(() => parseRunnerArgs(['--simulate']), /Unknown --simulate hook/)
    assert.throws(() => parseRunnerArgs(['--simulate=no-backend', '--simulate=dirty-state']), /At most one/)
  })
  it('names every refused flag and why, once', () => {
    assert.throws(() => parseRunnerArgs(['--no-deps', '--workers=3']), (e) => /--no-deps: skips the project dependencies/.test(e.message) && /--workers: the suites run serially/.test(e.message))
  })
})

describe('Vite -> API identity (local decoy servers on ephemeral ports)', () => {
  const servers = []
  const listen = (handler) =>
    new Promise((resolve) => {
      const server = createServer(handler)
      servers.push(server)
      server.listen(0, '127.0.0.1', () => resolve(server.address().port))
    })
  const envModule = (api) => `import.meta.env = {"BASE_URL": "/", "DEV": true, "VITE_API_BASE_URL": "${api}"};export const x = 1`
  let apiPort
  before(async () => {
    apiPort = await listen((req, res) => { res.statusCode = req.url === '/health/ready' ? 200 : 404; res.end('ok') })
  })
  after(() => servers.forEach((s) => s.close()))
  const run = (webPort, over = {}) =>
    assertFrontendServesApi({ webBase: `http://localhost:${webPort}`, apiBase: `http://localhost:${apiPort}`, ports: { web: webPort, api: apiPort }, ...over })

  it('accepts a frontend built against the verified API', async () => {
    const web = await listen((req, res) => res.end(envModule(`http://localhost:${apiPort}`)))
    await run(web)
  })

  it('rejects a frontend built against ANOTHER API port', async () => {
    const web = await listen((req, res) => res.end(envModule('http://localhost:5013')))
    await assert.rejects(run(web), /not the stack of this run|another API/)
  })

  it('rejects a frontend built against a non-loopback API', async () => {
    const web = await listen((req, res) => res.end(envModule('https://api.production.example')))
    await assert.rejects(run(web), /scheme must be http|host must be/)
  })

  it('rejects a frontend that does not show its API base', async () => {
    const web = await listen((req, res) => res.end('export const x = 1'))
    await assert.rejects(run(web), /VITE_API_BASE_URL not found/)
  })

  it('rejects redirects on the frontend and on the API', async () => {
    const redirecting = await listen((req, res) => { res.statusCode = 302; res.setHeader('location', 'http://elsewhere.invalid/'); res.end() })
    await assert.rejects(run(redirecting), /redirects/)
    const web = await listen((req, res) => res.end(envModule(`http://localhost:${apiPort}`)))
    await assert.rejects(assertFrontendServesApi({ webBase: `http://localhost:${web}`, apiBase: `http://localhost:${redirecting}`, ports: { web, api: redirecting } }), /redirects/)
  })

  it('rejects a frontend or API URL outside the expected ports before any request is sent', async () => {
    let requests = 0
    const web = await listen((req, res) => { requests += 1; res.end(envModule(`http://localhost:${apiPort}`)) })
    await assert.rejects(assertFrontendServesApi({ webBase: `http://localhost:${web}`, apiBase: `http://localhost:${apiPort}`, ports: { web: web + 1, api: apiPort } }), /port must be/)
    assert.equal(requests, 0)
  })

  it('extracts the injected value', () => {
    assert.equal(extractViteApiBase(envModule('http://localhost:5012')), 'http://localhost:5012')
    assert.equal(extractViteApiBase('nothing'), undefined)
  })
})
