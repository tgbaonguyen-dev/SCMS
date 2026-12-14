import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const E2E = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(E2E, '..')
const FRONTEND = join(ROOT, 'frontend')
const read = (file) => readFileSync(file, 'utf8')
const json = (file) => JSON.parse(read(file))
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (['node_modules', 'test-results', 'playwright-report'].includes(name)) return []
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

describe('E2E project layout (independent npm project at the repository root)', () => {
  it('has the documented structure', () => {
    for (const entry of ['specs', 'specs/integration', 'fixtures', 'helpers', 'helpers/integration', 'lib', 'runner.mjs', 'playwright.config.ts', 'vite.config.mjs', 'tsconfig.json', 'package.json', 'package-lock.json', 'README.md']) {
      assert.ok(existsSync(join(E2E, entry)), `e2e/${entry} is missing`)
    }
    for (const dir of ['frontend', 'backend', 'docs']) assert.ok(existsSync(join(ROOT, dir)), `${dir}/ must be a sibling of e2e/`)
  })

  it('left no E2E source behind in frontend/ and no second copy anywhere', () => {
    assert.ok(!existsSync(join(FRONTEND, 'e2e')), 'frontend/e2e must not exist any more')
    for (const old of ['scripts', 'playwright.config.ts', 'tsconfig.e2e.json', 'playwright-report', 'test-results']) assert.ok(!existsSync(join(FRONTEND, old)), `frontend/${old} must not exist any more`)
    for (const old of ['scms78', 'support']) assert.ok(!existsSync(join(E2E, old)), `e2e/${old} must not exist any more`)
  })

  it('keeps every spec under e2e/specs, every SQL fixture under e2e/fixtures and every infrastructure test under e2e/lib', () => {
    const all = walk(E2E)
    const inside = (dir, file) => !relative(join(E2E, dir), file).startsWith('..')
    for (const file of all.filter((f) => /\.(?:spec|test)\.[cm]?[jt]sx?$/.test(f))) {
      assert.ok(file.endsWith('.test.mjs') ? inside('lib', file) : inside('specs', file), `${relative(E2E, file)} is in the wrong directory`)
    }
    for (const file of all.filter((f) => f.endsWith('.sql'))) assert.ok(inside('fixtures', file), `${relative(E2E, file)} is a SQL file outside e2e/fixtures`)
  })

  it('has no ticket-based naming in the active implementation (files, identifiers, runtime names)', () => {
    const offenders = []
    for (const file of walk(E2E)) {
      // These name the old variables only to refuse them; the README documents the rename.
      if (['README.md', 'lib/layout.test.mjs', 'lib/stack-identity.test.mjs', 'lib/stack-identity.mjs', 'package-lock.json'].includes(relative(E2E, file))) continue
      if (/\.(?:png|webm)$/.test(file)) continue
      if (/scms[-_]?78|scms84/i.test(relative(E2E, file))) offenders.push(`${relative(E2E, file)} (path)`)
      const hit = /scms78|scms84|scms-84/i.exec(read(file))
      if (hit) offenders.push(`${relative(E2E, file)}: ${hit[0]}`)
    }
    assert.deepEqual(offenders, [])
  })
})

describe('npm project ownership', () => {
  const e2e = json(join(E2E, 'package.json'))
  const frontend = json(join(FRONTEND, 'package.json'))

  it('exposes the official entry points, all pointing at files that exist', () => {
    for (const name of ['test', 'test:all', 'test:integration', 'test:infra', 'test:infra:db', 'typecheck']) assert.ok(e2e.scripts[name], `e2e script ${name} is missing`)
    assert.match(e2e.scripts.test, /playwright test --config playwright\.config\.ts/)
    assert.equal(e2e.scripts['test:all'], 'node runner.mjs --with-shared')
    assert.equal(e2e.scripts['test:integration'], 'node runner.mjs')
    assert.equal(e2e.scripts['test:infra'], 'node --test "lib/*.test.mjs"')
    assert.equal(e2e.scripts['test:infra:db'], 'node --test "lib/db/*.test.mjs"')
    for (const name of ['test:all', 'test:integration', 'test:deps']) assert.ok(existsSync(join(E2E, /node (\S+)/.exec(e2e.scripts[name])[1])), name)
  })

  it('keeps the E2E-only toolchain in e2e/ and out of frontend/, with no E2E script left in frontend/', () => {
    assert.ok(e2e.devDependencies['@playwright/test'], 'e2e must own @playwright/test')
    assert.equal(frontend.devDependencies?.['@playwright/test'], undefined, 'frontend must not depend on @playwright/test any more')
    assert.deepEqual(Object.keys(frontend.scripts).filter((n) => /e2e|playwright/i.test(n)), [])
    const lock = json(join(FRONTEND, 'package-lock.json')).packages
    for (const name of ['@playwright/test', 'playwright', 'playwright-core']) assert.equal(lock[`node_modules/${name}`], undefined, `${name} must not be in the frontend lockfile`)
  })

  it('keeps the frontend dependencies the application and its Vite server still need', () => {
    for (const name of ['react', 'react-dom']) assert.ok(frontend.dependencies[name], name)
    for (const name of ['vite', '@vitejs/plugin-react', '@tailwindcss/vite', 'typescript', 'oxlint', '@types/node']) assert.ok(frontend.devDependencies[name], name)
  })

  it('does not depend on the frontend through symlinks or file: dependencies', () => {
    assert.ok(!existsSync(join(E2E, 'node_modules')) || !statSync(join(E2E, 'node_modules')).isSymbolicLink(), 'e2e/node_modules must be a real directory')
    for (const deps of [e2e.dependencies, e2e.devDependencies]) for (const [name, range] of Object.entries(deps ?? {})) assert.doesNotMatch(range, /^(file|link|workspace):/, name)
    assert.equal(e2e.workspaces, undefined)
    assert.equal(frontend.workspaces, undefined)
  })

  it('pins the e2e lockfile to the versions the frontend lockfile had verified', () => {
    const a = json(join(E2E, 'package-lock.json')).packages
    const b = json(join(FRONTEND, 'package-lock.json')).packages
    for (const name of ['@playwright/test', 'playwright', 'playwright-core', 'typescript', '@types/node', 'oxlint']) {
      assert.ok(a[`node_modules/${name}`], `${name} is missing in the e2e lockfile`)
      if (b[`node_modules/${name}`]) assert.equal(a[`node_modules/${name}`].version, b[`node_modules/${name}`].version, `${name} differs between the two lockfiles`)
    }
  })
})

describe('path resolution and artifacts', () => {
  const runner = read(join(E2E, 'runner.mjs'))
  const config = read(join(E2E, 'playwright.config.ts'))

  it('derives every directory from the module location, never from process.cwd()', () => {
    assert.doesNotMatch(runner.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n'), /process\.cwd\(\)/)
    assert.match(runner, /const E2E_DIR = dirname\(fileURLToPath\(import\.meta\.url\)\)/)
    assert.match(runner, /const ROOT = join\(E2E_DIR, '\.\.'\)/)
    assert.match(runner, /const FRONTEND = join\(ROOT, 'frontend'\)/)
    assert.match(config, /const CONFIG_DIR = dirname\(fileURLToPath\(import\.meta\.url\)\)/)
    assert.match(config, /const FRONTEND_DIR = join\(CONFIG_DIR, '\.\.', 'frontend'\)/)
  })

  it('starts Playwright from e2e/ with its own config and Vite from frontend/ with the e2e Vite config', () => {
    assert.match(runner, /'playwright', 'test', '--config', PLAYWRIGHT_CONFIG/)
    assert.match(runner, /startChild\('npx', \['vite', '--config', VITE_CONFIG, '--port', '5173', '--strictPort'\], \{ cwd: FRONTEND,/)
    assert.match(runner, /cwd: E2E_DIR,\s*\n\s*detached: true/)
    assert.match(config, /cwd: FRONTEND_DIR/)
  })

  it('checks the dependencies of both npm projects before provisioning anything', () => {
    assert.match(runner, /label: 'e2e', dir: E2E_DIR/)
    assert.match(runner, /label: 'frontend', dir: FRONTEND/)
    assert.match(runner, /assertNoLegacyEnv\(process\.env\)/)
    assert.match(config, /assertNoLegacyEnv\(process\.env\)/)
  })

  it('keeps artifacts in e2e/ (git-ignored)', () => {
    assert.match(config, /outputDir: join\(CONFIG_DIR, 'test-results'\)/)
    assert.match(config, /outputFolder: join\(CONFIG_DIR, 'playwright-report'\)/)
    const ignore = read(join(E2E, '.gitignore'))
    for (const entry of ['node_modules', 'test-results/', 'playwright-report/']) assert.ok(ignore.split('\n').includes(entry), `e2e/.gitignore lacks ${entry}`)
  })

  it('defines the projects by their function, with the same dependency edge as before', () => {
    for (const name of ['chromium', 'integration-preflight', 'integration']) assert.match(config, new RegExp(`name: '${name}'`))
    assert.match(config, /dependencies: \['integration-preflight'\]/)
    assert.match(config, /process\.env\.SCMS_E2E_OWNED === '1'/)
  })
})

describe('Vite configuration for the component harness', () => {
  const vite = read(join(E2E, 'vite.config.mjs'))

  it('loads the application configuration and only narrows file access to the frontend and the harness directory', () => {
    assert.match(vite, /join\(FRONTEND_DIR, 'vite\.config\.ts'\)/)
    assert.match(vite, /allow: \[FRONTEND_DIR, HARNESS_DIR\]/)
    assert.match(vite, /const HARNESS_DIR = join\(E2E_DIR, 'helpers', 'harness'\)/)
    assert.doesNotMatch(vite, /strict: false|allow: \[[^\]]*(ROOT|\.\.'\))/, 'the allow list must not be widened')
  })

  it('shares one React instance with the application', () => {
    assert.match(vite, /dedupe: \[\.\.\.\(application\.resolve\?\.dedupe \?\? \[\]\), 'react', 'react-dom'\]/)
  })
})
