import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const E2E = join(FRONTEND, 'e2e')
const SPECS = join(E2E, 'specs')
const INTEGRATION = join(SPECS, 'integration')
const read = (file) => readFileSync(file, 'utf8')
const { SHARED_SPECS, classificationProblems } = await import(join(E2E, 'helpers', 'write-specs.ts'))
const { discoverSharedSpecs } = await import(join(E2E, 'helpers', 'spec-discovery.ts'))

describe('write safety classification of the shared specs', () => {
  const files = discoverSharedSpecs(SPECS)

  it('classifies every shared spec exactly once and lists nothing stale', () => {
    assert.deepEqual(classificationProblems(files), [])
  })

  it('reports an unclassified spec and a stale entry', () => {
    assert.match(classificationProblems([...files, 'new-thing.spec.ts']).join('\n'), /new-thing\.spec\.ts is not classified/)
    assert.match(classificationProblems(files.slice(1)).join('\n'), /does not exist/)
  })

  it('discovery is recursive, uses relative paths and leaves out only the integration project', () => {
    const root = mkdtempSync(join(tmpdir(), 'scms-discovery-'))
    try {
      for (const f of ['a.spec.ts', 'nested/deep/b.spec.ts', 'nested/a.spec.ts', 'c.test.ts', 'helpers/not-a-spec.ts', 'integration/own.spec.ts', 'node_modules/x/y.spec.ts', 'nested/integration/inner.spec.ts']) {
        mkdirSync(dirname(join(root, f)), { recursive: true })
        writeFileSync(join(root, f), '')
      }
      assert.deepEqual(discoverSharedSpecs(root), ['a.spec.ts', 'c.test.ts', 'nested/a.spec.ts', 'nested/deep/b.spec.ts', 'nested/integration/inner.spec.ts'])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('rejects an unclassified spec in a sub-directory, even when its base name is classified', () => {
    const problems = classificationProblems([...files, 'admin/smoke.spec.ts', 'deep/er/new.test.ts']).join('\n')
    assert.match(problems, /admin\/smoke\.spec\.ts is not classified/)
    assert.match(problems, /deep\/er\/new\.test\.ts is not classified/)
    assert.doesNotMatch(problems, /^smoke\.spec\.ts/m)
  })

  it('matches what Playwright itself discovers (shared projects, no integration)', () => {
    const run = spawnSync('npx', ['playwright', 'test', '--config', 'e2e/playwright.config.ts', '--list', '--reporter=json', '--project=chromium'], {
      cwd: FRONTEND,
      encoding: 'utf8',
      env: { ...process.env, SCMS_E2E_OWNED: '1', PW_E2E_QUIET: '1', E2E_SKIP_WEBSERVER: 'true' },
      maxBuffer: 64 * 1024 * 1024,
    })
    assert.equal(run.status, 0, run.stderr.slice(0, 500))
    const listed = new Set()
    const walk = (suite) => {
      if (suite.file) listed.add(suite.file.replace(/\\/g, '/'))
      for (const child of suite.suites ?? []) walk(child)
    }
    for (const suite of JSON.parse(run.stdout).suites) walk(suite)
    assert.deepEqual([...listed].sort(), discoverSharedSpecs(SPECS))
    assert.ok(![...listed].some((f) => f.startsWith('integration/')))
  })

  it('every spec that writes calls the write guard; read-only specs do not write through the API', () => {
    for (const file of [...SHARED_SPECS.writes, ...SHARED_SPECS.mixed]) {
      assert.match(read(join(SPECS, file)), /installWriteGuard|requireDisposableStack/, `${file} writes but does not call the write guard`)
    }
    for (const file of SHARED_SPECS.readOnly) {
      const source = read(join(SPECS, file))
      assert.doesNotMatch(source, /installWriteGuard|requireDisposableStack/, `${file} is read-only but calls the write guard: reclassify it`)
      const writes = [...source.matchAll(/request\.(post|put|patch|delete)\(\s*[`'"]([^`'"]*)/g)].filter((m) => !/auth\/login/.test(m[2]))
      assert.deepEqual(writes.map((m) => m[0]), [], `${file} is read-only but sends API writes: reclassify it`)
    }
  })

  it('the write guard never trusts a boolean alone: every write goes through the whole-stack verification', () => {
    const guard = read(join(E2E, 'helpers', 'write-guard.ts'))
    assert.match(guard, /ensureOwnedStack\(\)/)
    assert.match(guard, /test\.beforeEach/, 'the proof must be renewed before every test, not only once per file')
    const stack = read(join(E2E, 'helpers', 'stack-guard.ts'))
    for (const required of [/assertOwned\(\)/, /assertBackendUsesOwnedDatabase/, /assertFrontendServesApi/, /assertLoopbackHttpUrl/, /SCMS_E2E_STACK_FILE/, /createOwnershipVerifier/]) assert.match(stack, required)
  })
})

/** Numeric ids used as entity identity in SQL: `class_id = 1`, `id IN (5, 6)`, ... Comment lines are ignored. */
export function findNumericEntityIds(sql) {
  const idComparison = /\b(?:class_id|member_id|coach_id|created_by|user_id|session_id|plan_id|room_id|equipment_id)\s*(?:=|IN\s*\()\s*\d|\bid\s*(?:=|IN\s*\()\s*\d/i
  const code = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
  return [...code.matchAll(new RegExp(idComparison, 'gi'))].map((m) => m[0])
}

describe('no hard-coded database entity ids in the integration fixtures and helpers', () => {
  const sqlFiles = readdirSync(join(E2E, 'fixtures')).filter((f) => f.endsWith('.sql'))

  it('the fixture SQL locates entities by business identity, not by numeric id', () => {
    for (const file of sqlFiles) {
      assert.deepEqual(findNumericEntityIds(read(join(E2E, 'fixtures', file))), [], `${file} compares a column with a numeric entity id`)
    }
  })

  it('MUTATION CHECK: the detector flags the hard-coded forms of the pre-Phase-1 fixtures and ignores comments and variables', () => {
    for (const bad of [
      'UPDATE sessions SET status = 1 WHERE class_id = 1;',
      'DELETE FROM attendances WHERE session_id IN (1, 2, 3);',
      'UPDATE users SET must_change_password = false WHERE id IN (5, 6);',
      "INSERT INTO progress_notes (class_id) SELECT 1 WHERE member_id = 5;",
      'SELECT 1 FROM training_plans WHERE created_by = 2',
    ]) assert.notDeepEqual(findNumericEntityIds(bad), [], bad)
    for (const good of ['-- class_id = 1 in a comment', 'WHERE class_id = :fx_class_id', 'WHERE id = (SELECT id FROM users WHERE email = x)', 'VALUES (1, 0, 300)']) {
      assert.deepEqual(findNumericEntityIds(good), [], good)
    }
  })

  it('the identity resolver names a missing or ambiguous business identity', () => {
    const sql = read(join(E2E, 'fixtures', '_identity.sql'))
    assert.match(sql, /Fixture identity missing/)
    assert.match(sql, /Fixture identity ambiguous/)
    assert.match(sql, /r\.code = 'COACH'/)
    assert.match(sql, /r\.code = 'MEMBER'/)
  })

  it('the identity resolver reads every variable back from the verified ids, never from a second, weaker lookup', () => {
    const sql = read(join(E2E, 'fixtures', '_identity.sql'))
    const finalSelect = sql.slice(sql.lastIndexOf('SELECT\n  max(v)'))
    assert.match(finalSelect, /FROM pg_temp\.fx_ids \\gset/)
    for (const table of ['users', 'classes', 'sessions', 'equipment']) assert.doesNotMatch(finalSelect, new RegExp(`\\b(FROM|JOIN)\\s+${table}\\b`), `the final SELECT re-reads ${table}`)
  })

  it('every fixture file refuses with an ERROR (never \\quit) unless the guarded transaction marker is set', () => {
    for (const file of sqlFiles) {
      const code = read(join(E2E, 'fixtures', file)).split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
      assert.match(code, /\\set ON_ERROR_STOP on/, `${file} does not set ON_ERROR_STOP itself`)
      assert.match(code, /\\if :\{\?scms_e2e_fixture_tx\}/, `${file} does not require the guarded transaction`)
      assert.match(code, /RAISE EXCEPTION 'REFUSING TO RUN/, `${file} does not raise an error when refused`)
      assert.doesNotMatch(code, /\\quit/, `${file} would end the script with success when refused`)
      assert.doesNotMatch(code, /disposable_test_db/, `${file} still trusts the old flag`)
    }
  })

  it('specs and helpers do not call fixture endpoints with literal ids', () => {
    const sources = [...readdirSync(INTEGRATION).filter((f) => /^coach-.*\.spec\.ts$/.test(f)).map((f) => join(INTEGRATION, f)), join(E2E, 'helpers', 'integration', 'ai.ts'), join(E2E, 'helpers', 'integration', 'coach-schedule-data.ts')]
    for (const file of sources) {
      const code = read(file)
      assert.doesNotMatch(code, /\/api\/(?:classes|sessions|members)\/\d+/, `${file} hard-codes an entity id in an API path`)
      assert.doesNotMatch(code, /\bclassId: ?\d+\b|\bmemberId: ?\d+\b/, `${file} hard-codes an entity id in a payload`)
    }
  })
})

describe('the runner cannot trust an unverified listener or skip its checks', () => {
  const runner = read(join(E2E, 'runner.mjs'))

  it('attributes listeners through the fail-closed library, with no warning-and-continue path', () => {
    assert.match(runner, /assertListenersOwned/)
    assert.doesNotMatch(runner, /WARNING: neither/)
    assert.doesNotMatch(runner, /could not be attributed to this run\.`\)\s*\n\s*return/)
  })

  it('refuses a forged or unsafe command line before anything is provisioned, and never waits for midnight', () => {
    assert.match(runner, /parseRunnerArgs\(process\.argv\.slice\(2\)\)/)
    assert.doesNotMatch(runner, /waiting \$\{remaining/)
    assert.match(runner, /assessRunWindow/)
    assert.match(runner, /dayChanged\(startDate\)/)
  })

  it('pins and verifies the writable directories (uploads, data-protection keys, mail) of the backend', () => {
    assert.match(runner, /uploadsDir/)
    assert.match(runner, /keysDir/)
    assert.match(runner, /assertBackendEnvIsolated\(backendEnv, \{[^}]*runDir[^}]*uploadsDir[^}]*keysDir/)
  })
})
