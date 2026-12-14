import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { composeFixtureScript, OWNER_GUARD } from '../../lib/fixture-sql.mjs'

/**
 * Destructive access to the database of an E2E integration run. Nothing here is usable with a
 * database the runner (`e2e/runner.mjs`) did not create in the same run:
 *
 *   1. the container carries the label `scms-e2e.owner=<run id>` and the matching name;
 *   2. the database contains the ownership marker table `_scms_e2e_owner` with the same run id,
 *      created within the last 6 hours (every statement is prefixed with a guard that re-checks it);
 *   3. the backend under test is proven to use THIS database (identity probe, see
 *      `assertBackendUsesOwnedDatabase`) before any fixture statement runs.
 *
 * Names and "yes" flags are not accepted as evidence: a pre-existing development database has
 * neither the marker table nor the label, so every mutation is refused and fails closed.
 */
/** `e2e/fixtures`, two levels above this file (helpers/integration). Checked by lib/fixture-dir.test.mjs. */
export const FIXTURE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures')

export interface OwnedDb {
  runId: string
  container: string
  database: string
  user: string
}

export function readOwnedDb(): OwnedDb {
  const runId = process.env.SCMS_E2E_RUN_ID?.trim()
  const container = process.env.SCMS_E2E_PG_CONTAINER?.trim()
  const database = process.env.SCMS_E2E_PG_DB?.trim()
  const user = process.env.SCMS_E2E_PG_USER?.trim() || 'scms'
  if (!runId || !container || !database || process.env.SCMS_E2E_OWNED !== '1') {
    throw new Error(
      [
        'The E2E integration suite owns its database and backend; it must be started with:',
        '  npm run test:integration',
        '(e2e/runner.mjs provisions a disposable PostgreSQL container and a test backend, then exports',
        'SCMS_E2E_OWNED, SCMS_E2E_RUN_ID, SCMS_E2E_PG_CONTAINER and SCMS_E2E_PG_DB). Pointing these variables at an existing database',
        'is refused: ownership is verified from the container label and a marker table inside the database.',
      ].join('\n'),
    )
  }
  return { runId, container, database, user }
}

function docker(args: string[]): string {
  try {
    return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (error) {
    throw new Error(`docker ${args.join(' ')} failed: ${(error as { stderr?: string }).stderr ?? String(error)}`)
  }
}

function runPsql(db: OwnedDb, sql: string, extraVars: string[] = []): string {
  try {
    return execFileSync(
      'docker',
      ['exec', '-i', db.container, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-v', `owner_run_id=${db.runId}`, ...extraVars,
        '-U', db.user, '-d', db.database],
      { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
    )
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? String(error)
    throw new Error(`psql failed in container "${db.container}" (db "${db.database}"):\n${stderr}`)
  }
}

/** Verifies the container label, name and the in-database marker. Throws (fail closed) otherwise. */
export function assertOwned(): OwnedDb {
  const db = readOwnedDb()
  if (!/^scms-e2e-[0-9a-f]{8,}$/.test(db.container) || db.container !== `scms-e2e-${db.runId}`) {
    throw new Error(`Container "${db.container}" does not match the run id ${db.runId}; refusing to touch it.`)
  }
  if (db.database !== `scms_e2e_${db.runId}`) {
    throw new Error(`Database "${db.database}" does not match the run id ${db.runId}; refusing to touch it.`)
  }
  const label = docker(['inspect', '-f', '{{index .Config.Labels "scms-e2e.owner"}}', db.container]).trim()
  if (label !== db.runId) {
    throw new Error(`Container "${db.container}" is not labelled as owned by run ${db.runId} (label "${label}"); refusing to touch it.`)
  }
  const reported = runPsql(db, `${OWNER_GUARD}\n\\pset tuples_only on\n\\pset format unaligned\nSELECT current_database();\n`).trim()
  if (reported !== db.database) {
    throw new Error(`Connected database is "${reported}", expected "${db.database}".`)
  }
  return db
}

function removeProbeSql(email: string): string {
  return `DELETE FROM refresh_tokens WHERE user_id IN (SELECT id FROM users WHERE email = '${email}');
DELETE FROM audit_logs WHERE actor_id IN (SELECT id FROM users WHERE email = '${email}');
DELETE FROM users WHERE email = '${email}';
`
}

/**
 * Identity probe: a throw-away user is written into the owned database and must be able to sign in
 * through the backend under test. If the backend uses another database, the login fails and no
 * fixture statement has run yet.
 *
 * The probe e-mail is unique per probe (run id + random suffix) and removed by that exact address, so probes of
 * different workers or processes can never delete each other's user. The login does not follow redirects.
 */
export async function assertBackendUsesOwnedDatabase(apiBase: string, password: string): Promise<void> {
  const db = assertOwned()
  const email = `probe-${db.runId}-${randomBytes(4).toString('hex')}@kinetra.local`
  runPsql(
    db,
    composeFixtureScript([
      removeProbeSql(email),
      `INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password)
SELECT '${email}', password_hash, 'E2E identity probe', role_id, status, false
FROM users WHERE email = 'coach.hoa@kinetra.local';
`,
    ]),
  )
  try {
    const res = await fetch(`${apiBase}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
      redirect: 'manual',
    })
    if (!res.ok) {
      throw new Error(
        `Identity probe failed (HTTP ${res.status}): the backend at ${apiBase} does not use the database "${db.database}" ` +
          'of this run. No fixture statement was executed.',
      )
    }
  } finally {
    // A successful login leaves a refresh token (and possibly audit rows) that reference the probe user.
    runPsql(db, composeFixtureScript([removeProbeSql(email)]))
  }
}

function fixture(name: string): string {
  return readFileSync(join(FIXTURE_DIR, name), 'utf8')
}

/**
 * Runs arbitrary SQL after the ownership guard and the fixture identity resolver (_identity.sql), which defines the psql
 * variables :fx_class_id, :fx_coach_id, :fx_hoa_id, :fx_an_id, :fx_linh_id, :fx_s1..:fx_s4 and fails fast when a
 * business identity is missing or ambiguous. Use those variables instead of numeric ids.
 */
export function runGuardedSql(sql: string): string {
  const db = assertOwned()
  return runPsql(db, composeFixtureScript([fixture('_identity.sql'), sql]))
}

/** Re-resolves the fixture identities from the owned database (used by the preflight to cross-check the manifest). */
export function resolveFixtureIdentities(): unknown {
  const db = assertOwned()
  const out = runPsql(db, composeFixtureScript([fixture('_identity.sql'), fixture('_manifest.sql')]))
  return JSON.parse(out.trim())
}

export const PREPARED_FIXTURES = ['manager-prep.sql', 'c05-ai-prep.sql', 'c04-plans-prep.sql', 'c03-session-prep.sql', 'c06-note-prep.sql']

/** Idempotent, deterministic fixtures (order matters: AI rows reference plans). Requires a verified backend identity. Each file runs after the identity resolver. */
export function prepareFixtures(): void {
  const db = assertOwned()
  for (const name of PREPARED_FIXTURES) {
    runPsql(db, composeFixtureScript([fixture('_identity.sql'), fixture(name)]))
  }
}

export function setSystemSetting(key: string, value: string): void {
  if (!/^[a-z_.]+$/.test(key) || !/^[0-9A-Za-z:._-]+$/.test(value)) {
    throw new Error(`Refusing unusual system setting ${key}=${value}`)
  }
  runGuardedSql(`UPDATE system_settings SET value = '${value}' WHERE key = '${key}';\n`)
}

export function getSystemSetting(key: string): string {
  return runGuardedSql(`\\pset tuples_only on\n\\pset format unaligned\nSELECT value FROM system_settings WHERE key = '${key}';\n`).trim()
}

/** Only for tests that insert data they own (e.g. extra class reviews). */
export function execOwnedSql(sql: string): string {
  return runGuardedSql(sql)
}
