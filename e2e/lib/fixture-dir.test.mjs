import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const E2E = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DB_HELPER = join(E2E, 'helpers', 'integration', 'db.ts')
const { FIXTURE_DIR, PREPARED_FIXTURES } = await import(DB_HELPER)

describe('fixture directory used by the owned-database helpers (helpers/integration/db.ts)', () => {
  it('resolves to e2e/fixtures of this standalone project', () => {
    assert.equal(resolve(FIXTURE_DIR), join(E2E, 'fixtures'))
  })

  it('holds the identity resolver, the manifest and every prepared fixture the helpers read', () => {
    for (const name of ['_identity.sql', '_manifest.sql', ...PREPARED_FIXTURES]) {
      assert.ok(existsSync(join(FIXTURE_DIR, name)), `${name} is missing under ${FIXTURE_DIR}`)
    }
  })

  it('MUTATION CHECK: the path of the pre-fix helper (one level short) is detected as wrong', () => {
    const helperDir = dirname(DB_HELPER)
    const oldPath = join(helperDir, '..', 'fixtures') // e2e/helpers/fixtures: the extraction regression
    assert.notEqual(resolve(oldPath), join(E2E, 'fixtures'))
    assert.equal(existsSync(join(oldPath, '_identity.sql')), false)
  })
})
