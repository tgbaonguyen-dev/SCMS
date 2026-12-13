import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const E2E = join(FRONTEND, 'e2e')
const read = (file) => readFileSync(file, 'utf8')
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === 'node_modules') return []
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

describe('E2E source layout', () => {
  it('has the documented top-level structure', () => {
    for (const entry of ['specs', 'specs/integration', 'fixtures', 'helpers', 'helpers/integration', 'lib', 'runner.mjs', 'playwright.config.ts', 'tsconfig.json', 'README.md']) {
      assert.ok(existsSync(join(E2E, entry)), `e2e/${entry} is missing`)
    }
  })

  it('left nothing of the previous layout behind', () => {
    for (const old of ['scripts', 'playwright.config.ts', 'tsconfig.e2e.json']) assert.ok(!existsSync(join(FRONTEND, old)), `frontend/${old} must not exist any more`)
    for (const old of ['scms78', 'support']) assert.ok(!existsSync(join(E2E, old)), `e2e/${old} must not exist any more`)
  })

  it('keeps every spec under e2e/specs and every SQL fixture under e2e/fixtures', () => {
    const all = walk(E2E)
    for (const file of all.filter((f) => /\.(?:spec|test)\.[cm]?[jt]sx?$/.test(f) && !f.endsWith('.test.mjs'))) {
      assert.ok(relative(join(E2E, 'specs'), file).startsWith('..') === false, `${relative(E2E, file)} is a spec outside e2e/specs`)
    }
    for (const file of all.filter((f) => f.endsWith('.sql'))) assert.ok(relative(join(E2E, 'fixtures'), file).startsWith('..') === false, `${relative(E2E, file)} is a SQL file outside e2e/fixtures`)
    for (const file of all.filter((f) => f.endsWith('.test.mjs'))) assert.ok(relative(join(E2E, 'lib'), file).startsWith('..') === false, `${relative(E2E, file)} is an infrastructure test outside e2e/lib`)
  })

  it('has no ticket-based naming in the active implementation (files, identifiers, runtime names)', () => {
    const offenders = []
    const sources = [...walk(E2E), join(FRONTEND, 'package.json')]
    for (const file of sources) {
      if (file === join(E2E, 'README.md') || file === join(E2E, 'lib', 'layout.test.mjs') || file === join(E2E, 'lib', 'stack-identity.test.mjs') || file === join(E2E, 'lib', 'stack-identity.mjs')) continue // these name the old variables only to refuse them; the README documents the rename
      if (/\.(?:png|webm)$/.test(file)) continue
      if (/scms[-_]?78|scms84/i.test(relative(FRONTEND, file))) offenders.push(`${relative(FRONTEND, file)} (path)`)
      const text = read(file)
      const hit = /scms78|scms84|scms-84/i.exec(text)
      if (hit) offenders.push(`${relative(FRONTEND, file)}: ${hit[0]}`)
    }
    assert.deepEqual(offenders, [])
  })

  it('points every npm E2E entry point at a file that exists, with the config inside e2e/', () => {
    const scripts = JSON.parse(read(join(FRONTEND, 'package.json'))).scripts
    for (const name of ['test:e2e:integration', 'test:e2e:all', 'test:e2e:deps']) {
      const file = /node (e2e\/\S+)/.exec(scripts[name])?.[1]
      assert.ok(file && existsSync(join(FRONTEND, file)), `${name} -> ${scripts[name]}`)
    }
    for (const name of ['test:e2e', 'test:e2e:headed', 'test:e2e:ui']) assert.match(scripts[name], /--config e2e\/playwright\.config\.ts/, name)
    assert.equal(scripts['test:e2e:infra'], 'node --test "e2e/lib/*.test.mjs"')
    assert.equal(scripts['test:e2e:infra:db'], 'node --test "e2e/lib/db/*.test.mjs"')
    assert.ok(!('test:e2e:scms78' in scripts), 'the old entry point must not remain as an alias')
  })

  it('the runner always passes its own Playwright config and the config keeps artifacts in frontend/', () => {
    assert.match(read(join(E2E, 'runner.mjs')), /'playwright', 'test', '--config', PLAYWRIGHT_CONFIG/)
    const config = read(join(E2E, 'playwright.config.ts'))
    assert.match(config, /outputDir: join\(FRONTEND_DIR, 'test-results'\)/)
    assert.match(config, /outputFolder: join\(FRONTEND_DIR, 'playwright-report'\)/)
    assert.match(config, /cwd: FRONTEND_DIR/)
    assert.match(config, /assertNoLegacyEnv\(process\.env\)/)
    assert.match(read(join(E2E, 'runner.mjs')), /assertNoLegacyEnv\(process\.env\)/)
  })

  it('defines the projects by their function, with the same dependency edge as before', () => {
    const config = read(join(E2E, 'playwright.config.ts'))
    for (const name of ['chromium', 'integration-preflight', 'integration']) assert.match(config, new RegExp(`name: '${name}'`))
    assert.match(config, /dependencies: \['integration-preflight'\]/)
    assert.match(config, /process\.env\.SCMS_E2E_OWNED === '1'/)
  })
})
