#!/usr/bin/env node
/**
 * E2E integration test runner (`npm run test:integration`).
 *
 * It PROVISIONS AND OWNS everything the destructive integration fixtures touch, so no pre-existing database can ever be
 * modified:
 *   1. a new PostgreSQL 17 container (`scms-e2e-<run id>`, label `scms-e2e.owner=<run id>`) on a random loopback port;
 *   2. schema v1.5 + docs/db/seed-dev.sql, plus an ownership marker table inside that database;
 *   3. a test backend started by this script, connected ONLY to that database, on :5012;
 *   4. the Vite dev server on :5173 (the backend's CORS origin);
 *   5. Playwright with SCMS_E2E_OWNED=1 (the only way the integration projects exist).
 * Before anything is provisioned the runner checks the dependencies of both npm projects (e2e/ and frontend/) against their package-lock.json (e2e/lib/check-deps.mjs),
 * proves that the personal backend configuration (appsettings.Local.json, User Secrets) holds nothing it cannot isolate, and
 * pins the external services of the backend it starts (Email Pickup into a per-run directory, PayOs Fake, no Gemini key, no
 * background jobs; e2e/lib/isolation.mjs). It never installs or upgrades dependencies.
 * Ports 5012/5173 must be free: the script never stops processes it did not start. On exit (also on Ctrl+C) it removes
 * only the resources it created. Inside Playwright, e2e/specs/integration/preflight.setup.ts re-verifies ownership and proves that
 * the backend uses this database before any fixture statement runs.
 *
 *   npm run test:integration                 integration suite only
 *   npm run test:integration -- --with-shared  also the shared specs (smoke, sidebar, ...) on the same owned stack
 *   Extra arguments after `--` are passed to `playwright test` (the suite supports serial execution only).
 *   npm run test:integration -- --shared-only <files>  only shared specs (no integration fixture preparation at all)
 *   npm run test:all                    = --with-shared: shared + integration specs on ONE owned stack (see e2e/README.md)
 * A run in which any test is skipped (or flaky) exits non-zero: the mandatory suites must run completely.
 * Verification-only hooks: --simulate=no-backend | backend-db-mismatch | dirty-state
 * The Playwright options that could leave the owned stack or drop the preflight (--config, --project, --no-deps, --workers, ...)
 * are refused (e2e/lib/stack-identity.mjs). The suite refuses to start when the Vietnam clock leaves no room for it before the
 * 23:59 attendance cutoff or before the fixture sessions of the day have begun (e2e/lib/day-boundary.mjs); it never waits
 * for midnight, and a run during which the Vietnam date changed is reported as invalid.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { closeSync, copyFileSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import net from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkDependencies, formatDependencyFailure } from './lib/check-deps.mjs'
import { assessRunWindow, dayChanged, parseBudgetMinutes, vnClock } from './lib/day-boundary.mjs'
import { composeFixtureScript } from './lib/fixture-sql.mjs'
import { assertListenersOwned, processStartTime } from './lib/listeners.mjs'
import { assertFrontendServesApi, assertNoLegacyEnv, parseRunnerArgs } from './lib/stack-identity.mjs'
import {
  assertBackendEnvIsolated,
  assertConfigurationSourcesUnderstood,
  buildBackendEnv,
  buildFrontendEnv,
  buildPlaywrightEnv,
  scanConfigurationSources,
} from './lib/isolation.mjs'

// The runner lives in e2e/ at the repository root; every path is derived from this module's location, never from process.cwd().
//   E2E_DIR   this npm project (Playwright, specs, fixtures, the config the runner passes)
//   FRONTEND  the application's npm project (Vite is started from here, with its dependencies)
//   ROOT      the repository root (backend/, docs/db/ schema and seed)
const E2E_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = join(E2E_DIR, '..')
const FRONTEND = join(ROOT, 'frontend')
const VITE_CONFIG = join(E2E_DIR, 'vite.config.mjs')
const PLAYWRIGHT_CONFIG = join(E2E_DIR, 'playwright.config.ts')
const FIXTURES_DIR = join(E2E_DIR, 'fixtures')
let parsedArgs
try {
  assertNoLegacyEnv(process.env) // before anything is read or provisioned: a variable of the previous naming is an error, never ignored
  parsedArgs = parseRunnerArgs(process.argv.slice(2))
} catch (error) {
  console.error(`[e2e-runner] ${error.message}`)
  process.exit(2)
}
const { withShared, sharedOnly, simulate, passthrough } = parsedArgs

const runId = randomBytes(5).toString('hex')
const container = `scms-e2e-${runId}`
const database = `scms_e2e_${runId}`
const pgUser = 'scms'
const pgPassword = randomBytes(12).toString('hex')
const owned = { containers: [], children: [], dirs: [] } // containers: { name, labelId }; children: processes THIS runner spawned; dirs: private run directories
let stopping = false // set by the first SIGINT/SIGTERM/SIGHUP: nothing new may be started afterwards
const log = (m) => console.log(`[e2e-runner] ${m}`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts })
}

/** Free on IPv4 loopback AND IPv6 loopback (a listener on ::1 would otherwise answer a request to "localhost"). */
function portIsFree(port) {
  const probe = (host) =>
    new Promise((resolve) => {
      const server = net.createServer()
      server.once('error', (error) => resolve(error.code === 'EADDRNOTAVAIL' || error.code === 'EAFNOSUPPORT')) // no such family: not a conflict
      server.once('listening', () => server.close(() => resolve(true)))
      server.listen(port, host)
    })
  return Promise.all([probe('127.0.0.1'), probe('::1')]).then(([v4, v6]) => v4 && v6)
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

/** [{ pid, ppid }] of every process (POSIX `ps`; not available on Windows, where only the process groups are signalled). */
function listProcesses() {
  if (process.platform === 'win32') return []
  try {
    return run('ps', ['-e', '-o', 'pid=,ppid='])
      .split('\n')
      .map((line) => line.trim().split(/\s+/).map(Number))
      .filter(([pid, ppid]) => Number.isInteger(pid) && Number.isInteger(ppid))
      .map(([pid, ppid]) => ({ pid, ppid }))
  } catch {
    return []
  }
}

/** Start time of a process: pid + start time identify it, so a recycled pid is never signalled by mistake. */
function startTimeOf(pid) {
  try {
    return run('ps', ['-o', 'lstart=', '-p', String(pid)]).trim()
  } catch {
    return ''
  }
}

/**
 * Every process that descends from a process THIS runner spawned (backend, Vite, Playwright with its workers and the
 * browsers they launched, which Playwright puts in their own process groups). Anything not reachable through the
 * parent links of those roots - another Playwright run, an operator's Chromium, an unrelated process - is never part
 * of it. Taken BEFORE signalling, because children are re-parented to init once their parent dies.
 */
function ownedProcessTree() {
  const all = listProcesses()
  const found = new Map() // pid -> start time
  const queue = owned.children.map((c) => c.pid).filter(Boolean)
  for (const pid of queue) found.set(pid, startTimeOf(pid))
  while (queue.length > 0) {
    const parent = queue.shift()
    for (const { pid, ppid } of all) {
      if (ppid === parent && !found.has(pid)) {
        found.set(pid, startTimeOf(pid))
        queue.push(pid)
      }
    }
  }
  return found
}

const isAlive = (pid, startedAt) => {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  return startTimeOf(pid) === startedAt
}

async function stopOwnedProcesses() {
  const tree = ownedProcessTree()
  const groups = owned.children.splice(0).map((c) => c.pid).filter(Boolean)
  // 1. polite: the process groups the runner created, then every individual descendant (browsers have their own group).
  for (const group of groups) {
    try {
      process.kill(-group, 'SIGTERM')
    } catch {
      /* already gone */
    }
  }
  for (const [pid, startedAt] of tree) {
    if (isAlive(pid, startedAt)) {
      try {
        process.kill(pid, 'SIGTERM')
      } catch {
        /* already gone */
      }
    }
  }
  // 2. wait up to 8 s, then force-kill only what is still the very same process of that tree.
  for (let i = 0; i < 16; i += 1) {
    if ([...tree].every(([pid, startedAt]) => !isAlive(pid, startedAt))) return
    await sleep(500)
  }
  for (const [pid, startedAt] of tree) {
    if (isAlive(pid, startedAt)) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        /* already gone */
      }
    }
  }
  await sleep(300)
}

/** Idempotent: every caller (signal handler, `finally`, a second signal) awaits the same single clean-up. */
let cleanupPromise
function cleanup() {
  cleanupPromise ??= (async () => {
    await stopOwnedProcesses()
    for (const { name, labelId } of owned.containers.splice(0)) {
      try {
        // Remove only a container that still carries the label this process gave it.
        const label = run('docker', ['inspect', '-f', '{{index .Config.Labels "scms-e2e.owner"}}', name]).trim()
        if (label === labelId) run('docker', ['rm', '-f', '-v', name])
      } catch {
        /* already removed */
      }
    }
  })()
  return cleanupPromise
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    if (!stopping) log(`${signal} received: stopping the processes and containers of this run only`)
    stopping = true
    cleanup().finally(() => {
      for (const dir of owned.dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
      process.exit(130)
    })
  })
}

function assertNotStopping() {
  if (stopping) throw new Error('interrupted: no new process or container is started')
}

/** The owned container must be exactly what this runner just created: name, label, image, loopback-only port. */
function assertContainerIdentity(name, labelId, hostPort) {
  if (!/^scms-e2e-[0-9a-f]{8,}$/.test(name) || /scms-postgres/i.test(name)) {
    throw new Error(`Refusing container name "${name}": it is not a disposable E2E container.`)
  }
  const info = JSON.parse(run('docker', ['inspect', name]))[0]
  if (info.Name !== `/${name}`) throw new Error(`Container identity mismatch: docker reports ${info.Name}.`)
  if (info.Config.Labels?.['scms-e2e.owner'] !== labelId) throw new Error(`Container ${name} does not carry the label of this run.`)
  if (!/^postgres:17/.test(info.Config.Image)) throw new Error(`Container ${name} runs ${info.Config.Image}, expected postgres:17.`)
  const bindings = Object.entries(info.HostConfig.PortBindings ?? {}).flatMap(([, list]) => list ?? [])
  if (bindings.length !== 1 || bindings[0].HostIp !== '127.0.0.1' || String(bindings[0].HostPort) !== String(hostPort)) {
    throw new Error(`Container ${name} must publish PostgreSQL on 127.0.0.1:${hostPort} only (found ${JSON.stringify(bindings)}).`)
  }
}

async function provisionDatabase(name, dbName, id, labelId) {
  assertNotStopping()
  const port = await freePort()
  run('docker', [
    'run', '-d', '--name', name, '--label', `scms-e2e.owner=${labelId}`, '--label', `scms-e2e.runner-pid=${process.pid}`,
    '-e', `POSTGRES_DB=${dbName}`, '-e', `POSTGRES_USER=${pgUser}`, '-e', `POSTGRES_PASSWORD=${pgPassword}`,
    '-p', `127.0.0.1:${port}:5432`, 'postgres:17',
    // Verification aid (never needed for a normal run): SCMS_E2E_PG_LOG_STATEMENTS=mod logs every data-changing statement with a timestamp.
    ...(['mod', 'ddl', 'all'].includes(process.env.SCMS_E2E_PG_LOG_STATEMENTS ?? '')
      ? ['-c', `log_statement=${process.env.SCMS_E2E_PG_LOG_STATEMENTS}`, '-c', 'log_line_prefix=%m [%p] ']
      : []),
  ])
  owned.containers.push({ name, labelId })
  assertContainerIdentity(name, labelId, port)
  // pg_isready answers before the init restart finishes: require a real query to succeed on two consecutive polls.
  let good = 0
  for (let i = 0; i < 90 && good < 2; i += 1) {
    assertNotStopping()
    try {
      run('docker', ['exec', name, 'psql', '-U', pgUser, '-d', dbName, '-Atc', 'select 1'])
      good += 1
    } catch {
      good = 0
    }
    await sleep(1000)
  }
  if (good < 2) throw new Error(`PostgreSQL in ${name} did not become ready`)
  // Database identity BEFORE anything is written: it is the database this run named, and it is brand new (no tables yet).
  const probe = run('docker', ['exec', name, 'psql', '-U', pgUser, '-d', dbName, '-Atc',
    "select current_database() || '|' || (select count(*) from pg_tables where schemaname not in ('pg_catalog','information_schema'))"]).trim()
  if (probe !== `${dbName}|0`) throw new Error(`Database identity check failed before provisioning: expected "${dbName}|0", got "${probe}".`)
  const psql = (file, extra = []) =>
    run('docker', ['exec', '-i', name, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', ...extra, '-U', pgUser, '-d', dbName], {
      input: readFileSync(file, 'utf8'),
    })
  psql(join(ROOT, 'docs', 'db', 'v1.6-2026-12-15', 'schema.sql'))
  psql(join(ROOT, 'docs', 'db', 'seed-dev.sql'))
  psql(join(E2E_DIR, 'fixtures', 'class-teaching-sports.sql'))
  run('docker', [
    'exec', '-i', name, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-U', pgUser, '-d', dbName, '-c',
    `CREATE TABLE _scms_e2e_owner (run_id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()); INSERT INTO _scms_e2e_owner (run_id) VALUES ('${id}');`,
  ])
  // Brand-new database owned by this process: the account prerequisite can be applied here.
  run('docker', ['exec', '-i', name, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-v', `owner_run_id=${id}`, '-U', pgUser, '-d', dbName], {
    input: composeFixtureScript([readFileSync(join(FIXTURES_DIR, 'manager-prep.sql'), 'utf8')]),
  })
  return port
}

/**
 * Resolves the fixture entities by business identity (fixtures/_identity.sql). Read-only. Fails fast with the missing or
 * ambiguous identity named; the result is the manifest the specs read (SCMS_E2E_FIXTURE_MANIFEST).
 */
function resolveFixtureManifest(name, dbName, id) {
  const fixtures = FIXTURES_DIR
  const sql = composeFixtureScript([readFileSync(join(fixtures, '_identity.sql'), 'utf8'), readFileSync(join(fixtures, '_manifest.sql'), 'utf8')])
  let out
  try {
    out = run('docker', ['exec', '-i', name, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-v', `owner_run_id=${id}`, '-U', pgUser, '-d', dbName], { input: sql })
  } catch (error) {
    const detail = String(error.stderr ?? error.message).split('\n').find((l) => /Fixture identity/.test(l)) ?? String(error.stderr ?? error.message).trim()
    throw new Error(`Fixture identities cannot be resolved in the disposable database: ${detail}`)
  }
  return JSON.parse(out.trim())
}

/** Waits for `url` to answer, but gives up at once when the child that should serve it already exited. */
async function waitFor(url, label, seconds, child) {
  for (let i = 0; i < seconds; i += 1) {
    assertNotStopping()
    if (child && child.exitCode !== null) {
      throw new Error(`${label} exited with code ${child.exitCode} before answering ${url} (see ${join(runDir ?? '.', 'logs')}).`)
    }
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      /* not yet */
    }
    await sleep(1000)
  }
  throw new Error(`${label} did not answer ${url} within ${seconds}s`)
}

/**
 * The process answering on `port` must belong to this run's process tree (a foreign listener could answer instead).
 * Fail closed: when the listener cannot be attributed (no ss/lsof, a listener whose process is not visible, a socket
 * beyond loopback, a foreign pid on either IPv4 or IPv6) this throws; there is no fallback to "HTTP answered".
 */
function assertPortServedByOwnedProcess(port, label) {
  return assertListenersOwned({ port, label, ownedPids: ownedProcessTree().keys() })
}

let runDir // private per-run directory: logs, pickup mail, fixture manifest (outside tracked source)

function startChild(cmd, args, options, logName) {
  assertNotStopping()
  const logs = join(runDir, 'logs')
  mkdirSync(logs, { recursive: true })
  const out = openSync(join(logs, `${logName}.log`), 'a')
  const child = spawn(cmd, args, { ...options, detached: true, stdio: ['ignore', out, out] })
  closeSync(out) // the child keeps its own descriptor
  owned.children.push(child)
  child.on('error', (e) => log(`${logName} failed to start: ${e.message}`))
  return child
}

/** Checksum of every table the integration fixtures can touch (logins and other tables are excluded on purpose). */
function fixtureChecksum(name, dbName) {
  const tables = ['system_settings', 'attendances', 'session_results', 'ai_recommendations', 'training_plans',
    'training_plan_versions', 'progress_notes', 'sessions', 'enrollments', 'classes']
  const sql = tables.map((t) => `SELECT '${t}' AS t, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM ${t} x`).join(' UNION ALL ')
  const users = `SELECT 'users.must_change_password', md5(string_agg(id::text || email || must_change_password::text, '|' ORDER BY id)) FROM users`
  const out = run('docker', ['exec', name, 'psql', '-U', pgUser, '-d', dbName, '-Atc', `${sql} UNION ALL ${users}`])
  return out.trim()
}

/** Listeners of `port` proven to belong to this run, as "pid@start time" (what the write guard compares later). */
function verifiedListeners(port, label) {
  return assertPortServedByOwnedProcess(port, label).map((pid) => `${pid}@${processStartTime(pid)}`).sort()
}

async function main() {
  const recorded = { runId: '', container: '', containerId: '', api: [], web: [] }
  // 1. Static preflight: nothing is provisioned or started when any of these fails.
  for (const [cmd, args] of [['docker', ['info']], ['dotnet', ['--version']]]) {
    try {
      run(cmd, args)
    } catch {
      throw new Error(`"${cmd}" is required to provision the disposable test environment but is not usable`)
    }
  }
  // Two npm projects, two independent installs: e2e/ runs Playwright, frontend/ runs Vite. Neither resolves the other's packages.
  for (const project of [{ label: 'e2e', dir: E2E_DIR }, { label: 'frontend', dir: FRONTEND }]) {
    const deps = checkDependencies({ projectDir: project.dir })
    if (!deps.ok) throw new Error(formatDependencyFailure(deps.problems, { label: project.label, dir: project.dir, root: ROOT }))
    log(`dependency preflight (${project.label}): node_modules matches package-lock.json (${deps.checked} packages verified)`)
  }

  const apiDir = join(ROOT, 'backend', 'src', 'SCMS.Api')
  const userSecretsId = /<UserSecretsId>([^<]+)<\/UserSecretsId>/.exec(readFileSync(join(apiDir, 'SCMS.Api.csproj'), 'utf8'))?.[1]
  const scan = scanConfigurationSources({ apiDir, userSecretsId })
  assertConfigurationSourcesUnderstood(scan)
  log(`configuration sources inspected (key names only): ${scan.sources.map((x) => `${x.name} (${x.keys} keys)`).join(', ')}; external services are pinned by environment`)

  for (const port of [5012, 5173]) {
    if (!(await portIsFree(port))) {
      throw new Error(`Port ${port} is already in use. The runner never stops processes it did not start; free the port and retry.`)
    }
  }
  const stale = run('docker', ['ps', '-a', '--filter', 'label=scms-e2e.owner', '--format', '{{.Names}}']).split('\n').filter(Boolean)
  if (stale.length > 0) log(`NOTE: containers from other E2E runs exist (${stale.join(', ')}); they are not touched by this run.`)

  // The integration fixtures are anchored to today (Vietnam time): refuse to start outside the window instead of waiting for midnight.
  const budgetMinutes = parseBudgetMinutes(process.env.SCMS_E2E_RUN_BUDGET_MINUTES)
  if (!sharedOnly) {
    const window = assessRunWindow(new Date(), budgetMinutes)
    if (!window.ok) throw new Error(`${window.message} Nothing was provisioned.`)
  }
  const startDate = vnClock().date

  runDir = mkdtempSync(join(process.env.SCMS_E2E_RUN_ROOT || tmpdir(), `scms-e2e-run-${runId}-`))
  owned.dirs.push(runDir)
  const mailDir = join(runDir, 'mail')
  const uploadsDir = join(runDir, 'uploads')
  const keysDir = join(runDir, 'dp-keys')
  for (const dir of [mailDir, uploadsDir, keysDir]) mkdirSync(dir, { recursive: true })
  log(`run directory (logs, pickup mail, uploads, data-protection keys, manifest): ${runDir}`)

  // 2. The owned database and its identities.
  log(`run ${runId}: provisioning ${container} (database ${database})`)
  const pgPort = await provisionDatabase(container, database, runId, runId)
  let backendDbPort = pgPort
  let backendDbName = database
  if (simulate === 'backend-db-mismatch') {
    const decoyId = randomBytes(5).toString('hex')
    const decoyName = `scms-e2e-${decoyId}`
    const decoyDb = `scms_e2e_${decoyId}`
    log(`SIMULATION: the backend will use a DIFFERENT owned database (${decoyName})`)
    backendDbPort = await provisionDatabase(decoyName, decoyDb, decoyId, decoyId)
    backendDbName = decoyDb
  }
  const manifest = resolveFixtureManifest(container, database, runId)
  const manifestFile = join(runDir, 'fixture-manifest.json')
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2))
  log(`fixture identities resolved by business identity: class "${manifest.className}" #${manifest.classId}, coach ${manifest.coach.email} #${manifest.coach.id}, members #${manifest.an.id}/#${manifest.linh.id}, sessions ${manifest.sessionIds.join(',')}`)

  // 3. The backend: environment pinned and verified, then started.
  if (simulate !== 'no-backend') {
    const backendEnv = buildBackendEnv(process.env, {
      mailDir, uploadsDir, keysDir, port: backendDbPort, database: backendDbName, user: pgUser, password: pgPassword, aspnetUrls: 'http://localhost:5012',
    })
    assertBackendEnvIsolated(backendEnv, { expectedPort: backendDbPort, expectedDatabase: backendDbName, runDir, mailDir, uploadsDir, keysDir })
    log('backend environment verified: Email=Pickup, uploads and data-protection keys in the run directory, PayOs=Fake, no Gemini key, background jobs off, loopback database only')
    log('starting the test backend on :5012 against the owned database')
    const backend = startChild('dotnet', ['run', '--no-launch-profile'], { cwd: apiDir, env: backendEnv }, 'backend')
    await waitFor('http://localhost:5012/health/ready', 'backend', 180, backend)
    recorded.api = verifiedListeners(5012, 'backend')
  } else {
    log('SIMULATION: no backend is started')
  }
  if (simulate === 'dirty-state') {
    run('docker', ['exec', container, 'psql', '-U', pgUser, '-d', database, '-c',
      "UPDATE system_settings SET value = '20:00' WHERE key = 'training.attendance_cutoff_time'"])
    log('SIMULATION: the attendance cutoff was set to 20:00 (the integration fixtures would reset it to 23:59)')
  }
  log('starting Vite on :5173')
  const vite = startChild('npx', ['vite', '--config', VITE_CONFIG, '--port', '5173', '--strictPort'], { cwd: FRONTEND, env: buildFrontendEnv(process.env) }, 'vite')
  await waitFor('http://localhost:5173/', 'vite', 60, vite)
  recorded.web = verifiedListeners(5173, 'vite')
  if (!simulate) {
    // Playwright -> Vite -> API: the frontend that answers must have been built against the API verified above, with no redirect.
    await assertFrontendServesApi({ webBase: 'http://localhost:5173', apiBase: 'http://localhost:5012' })
    log('frontend verified: built against the owned API on :5012, loopback only, no redirects')
  }
  // What the write guard inside Playwright compares against, again and again, to notice that the stack was replaced.
  const stackFile = join(runDir, 'stack.json')
  recorded.runId = runId
  recorded.container = container
  recorded.containerId = run('docker', ['inspect', '-f', '{{.Id}}', container]).trim()
  writeFileSync(stackFile, JSON.stringify(recorded, null, 2))

  const projects = sharedOnly ? ['--project=chromium'] : ['--project=integration', ...(withShared ? ['--project=chromium'] : [])]
  const before = fixtureChecksum(container, database)
  log(`fixture-data checksum before Playwright:\n${before}`)
  log(`running Playwright (${projects.join(' ')}) ${passthrough.join(' ')}`)
  assertNotStopping()
  // A mandatory run must not be reported green because tests were skipped (the shared specs skip silently when no backend
  // answers): unless the caller chose its own reporter, a JSON report is written to a private temp dir and checked.
  const ownReporter = passthrough.some((a) => a === '--reporter' || a.startsWith('--reporter='))
  const reportDir = mkdtempSync(join(tmpdir(), 'scms-e2e-report-'))
  const reportFile = join(reportDir, 'report.json')
  const reporterArgs = ownReporter ? [] : ['--reporter=list,html,json']
  let code = await new Promise((resolve) => {
    // Its own process group and an owned child: a SIGINT/SIGTERM sent to the runner alone reaches Playwright, its
    // workers and the browsers they launched (see stopOwnedProcesses), and Ctrl+C in a terminal still stops them.
    const child = spawn('npx', ['playwright', 'test', '--config', PLAYWRIGHT_CONFIG, ...projects, ...reporterArgs, ...passthrough], {
      cwd: E2E_DIR,
      detached: true,
      stdio: 'inherit',
      // Inherited E2E_* / SCMS_* / VITE_* / PG* variables are dropped: they could aim the specs at another stack or database.
      env: buildPlaywrightEnv(process.env, {
        SCMS_E2E_OWNED: '1',
        SCMS_E2E_RUN_ID: runId,
        SCMS_E2E_PG_CONTAINER: container,
        SCMS_E2E_PG_DB: database,
        SCMS_E2E_PG_USER: pgUser,
        SCMS_E2E_FIXTURE_MANIFEST: manifestFile,
        SCMS_E2E_STACK_FILE: stackFile,
        SCMS_E2E_RUN_BUDGET_MINUTES: String(budgetMinutes),
        E2E_MAIL_PICKUP_DIR: mailDir,
        E2E_SKIP_WEBSERVER: 'true',
        PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile,
        PLAYWRIGHT_HTML_OPEN: 'never',
      }),
    })
    owned.children.push(child)
    child.on('error', () => resolve(1))
    child.on('exit', (c) => resolve(c ?? 1))
  })
  if (stopping) {
    rmSync(reportDir, { recursive: true, force: true })
    return 130 // interrupted: the containers are being removed, there is nothing left to compare
  }
  if (!sharedOnly && dayChanged(startDate)) {
    log(`RUN INVALID: the Vietnam date changed during the run (it started on ${startDate}). The fixtures are anchored to the day they were built on, so attendance results after midnight are not trustworthy. Run again.`)
    if (code === 0) code = 1
  }
  if (code === 0 && !ownReporter && !passthrough.includes('--list')) {
    try {
      const { stats } = JSON.parse(readFileSync(reportFile, 'utf8'))
      log(`Playwright result: ${stats.expected} passed, ${stats.unexpected} failed, ${stats.skipped} skipped, ${stats.flaky} flaky`)
      if (stats.skipped > 0 || stats.unexpected > 0 || stats.flaky > 0) {
        log(`FAILED: ${stats.skipped} skipped / ${stats.flaky} flaky test(s). The mandatory suites must run completely; a skip is a failure here.`)
        code = 1
      }
    } catch {
      log('FAILED: Playwright exited with 0 but wrote no readable report, so a skipped test could not be ruled out.')
      code = 1
    }
  } else if (ownReporter) {
    log('A custom --reporter was given: skipped tests cannot be detected by the runner.')
  }
  if (code !== 0 && !ownReporter) {
    try {
      const { stats } = JSON.parse(readFileSync(reportFile, 'utf8'))
      log(`Playwright result: ${stats.expected} passed, ${stats.unexpected} failed, ${stats.skipped} skipped, ${stats.flaky} flaky`)
    } catch {
      /* no report: Playwright did not start executing tests */
    }
  }
  // Diagnostics kept next to the other logs of the run (they are removed with the run directory after a green run).
  try {
    mkdirSync(join(runDir, 'logs'), { recursive: true })
    copyFileSync(reportFile, join(runDir, 'logs', 'playwright-report.json'))
  } catch {
    /* no report */
  }
  try {
    const pgLog = spawnSync('docker', ['logs', container], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
    writeFileSync(join(runDir, 'logs', 'postgres.log'), `${pgLog.stdout}${pgLog.stderr}`)
  } catch (error) {
    log(`could not save the PostgreSQL log: ${error.message}`)
  }
  rmSync(reportDir, { recursive: true, force: true })
  const after = fixtureChecksum(container, database)
  log(`fixture-data checksum after Playwright: ${after === before ? 'UNCHANGED' : 'CHANGED'}`)
  if (after !== before) log(`after:\n${after}`)
  return code
}

let exitCode = 1
try {
  exitCode = await main()
} catch (error) {
  console.error(`[e2e-runner] ${error.message}`)
  exitCode = 2
} finally {
  log('cleaning up resources created by this run')
  await cleanup()
  // The run directory holds logs and the pickup mailbox: kept after a failure (or SCMS_E2E_KEEP_RUN_DIR=1) for diagnosis.
  for (const dir of owned.dirs.splice(0)) {
    if (exitCode === 0 && process.env.SCMS_E2E_KEEP_RUN_DIR !== '1') rmSync(dir, { recursive: true, force: true })
    else log(`run directory kept: ${dir}`)
  }
}
process.exit(exitCode)
