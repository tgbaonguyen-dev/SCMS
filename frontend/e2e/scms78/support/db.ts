import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { APIRequestContext } from '@playwright/test'

/**
 * Destructive access to the database of an SCMS-78 integration run. Nothing here is usable with a
 * database the runner (`scripts/e2e-scms78.mjs`) did not create in the same run:
 *
 *   1. the container carries the label `scms78-e2e.owner=<run id>` and the matching name;
 *   2. the database contains the ownership marker table `_scms78_e2e_owner` with the same run id,
 *      created within the last 6 hours (every statement is prefixed with a guard that re-checks it);
 *   3. the backend under test is proven to use THIS database (identity probe, see
 *      `assertBackendUsesOwnedDatabase`) before any fixture statement runs.
 *
 * Names and "yes" flags are not accepted as evidence: a pre-existing development database has
 * neither the marker table nor the label, so every mutation is refused and fails closed.
 */
const FIXTURE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures')
const MARKER_MAX_AGE_HOURS = 6

export interface OwnedDb {
  runId: string
  container: string
  database: string
  user: string
}

export function readOwnedDb(): OwnedDb {
  const runId = process.env.SCMS78_RUN_ID?.trim()
  const container = process.env.SCMS78_PG_CONTAINER?.trim()
  const database = process.env.SCMS78_PG_DB?.trim()
  const user = process.env.SCMS78_PG_USER?.trim() || 'scms'
  if (!runId || !container || !database || process.env.SCMS78_E2E !== '1') {
    throw new Error(
      [
        'The SCMS-78 integration suite owns its database and backend; it must be started with:',
        '  npm run test:e2e:scms78',
        '(scripts/e2e-scms78.mjs provisions a disposable PostgreSQL container and a test backend, then exports',
        'SCMS78_E2E, SCMS78_RUN_ID, SCMS78_PG_CONTAINER and SCMS78_PG_DB). Pointing these variables at an existing database',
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

/** Statements run through this guard fail (psql exit code 3) unless the ownership marker matches. */
const OWNER_GUARD = `
SELECT EXISTS (
  SELECT 1 FROM _scms78_e2e_owner
  WHERE run_id = :'owner_run_id' AND created_at > now() - interval '${MARKER_MAX_AGE_HOURS} hours'
) AS owned \\gset
\\if :owned
\\else
  SELECT 1/0 AS refused_database_is_not_owned_by_this_run;
\\endif
`

/** Verifies the container label, name and the in-database marker. Throws (fail closed) otherwise. */
export function assertOwned(): OwnedDb {
  const db = readOwnedDb()
  if (!/^scms78-e2e-[0-9a-f]{8,}$/.test(db.container) || db.container !== `scms78-e2e-${db.runId}`) {
    throw new Error(`Container "${db.container}" does not match the run id ${db.runId}; refusing to touch it.`)
  }
  if (db.database !== `scms78_e2e_${db.runId}`) {
    throw new Error(`Database "${db.database}" does not match the run id ${db.runId}; refusing to touch it.`)
  }
  const label = docker(['inspect', '-f', '{{index .Config.Labels "scms78-e2e.owner"}}', db.container]).trim()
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
 */
export async function assertBackendUsesOwnedDatabase(request: APIRequestContext, apiBase: string, password: string): Promise<void> {
  const db = assertOwned()
  const email = `probe-${db.runId}@kinetra.local`
  runPsql(
    db,
    `${OWNER_GUARD}
${removeProbeSql(email)}
INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password)
SELECT '${email}', password_hash, 'SCMS-78 identity probe', role_id, status, false
FROM users WHERE email = 'coach.hoa@kinetra.local';
`,
  )
  try {
    const res = await request.post(`${apiBase}/api/auth/login`, { data: { email, password } })
    if (!res.ok()) {
      throw new Error(
        `Identity probe failed (HTTP ${res.status()}): the backend at ${apiBase} does not use the database "${db.database}" ` +
          'of this run. No fixture statement was executed.',
      )
    }
  } finally {
    // A successful login leaves a refresh token (and possibly audit rows) that reference the probe user.
    runPsql(db, `${OWNER_GUARD}\n${removeProbeSql(email)}`)
  }
}

function fixture(name: string): string {
  return readFileSync(join(FIXTURE_DIR, name), 'utf8')
}

/** Runs arbitrary SQL after the ownership guard and the seed-shape guard. */
export function runGuardedSql(sql: string): string {
  const db = assertOwned()
  return runPsql(db, OWNER_GUARD + fixture('_guard.sql') + sql, ['-v', 'disposable_test_db=1'])
}

/** Idempotent, deterministic fixtures (order matters: AI rows reference plans). Requires a verified backend identity. */
export function prepareFixtures(): void {
  const db = assertOwned()
  for (const name of ['manager-prep.sql', 'c05-ai-prep.sql', 'c04-plans-prep.sql', 'c03-session-prep.sql', 'c06-note-prep.sql']) {
    runPsql(db, OWNER_GUARD + fixture(name), ['-v', 'disposable_test_db=1'])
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
