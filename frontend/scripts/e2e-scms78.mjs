#!/usr/bin/env node
/**
 * SCMS-78 integration test runner (`npm run test:e2e:scms78`).
 *
 * It PROVISIONS AND OWNS everything the destructive SCMS-78 fixtures touch, so no pre-existing database can ever be
 * modified:
 *   1. a new PostgreSQL 17 container (`scms78-e2e-<run id>`, label `scms78-e2e.owner=<run id>`) on a random loopback port;
 *   2. schema v1.5 + docs/db/seed-dev.sql, plus an ownership marker table inside that database;
 *   3. a test backend started by this script, connected ONLY to that database, on :5012;
 *   4. the Vite dev server on :5173 (the backend's CORS origin);
 *   5. Playwright with SCMS78_E2E=1 (the only way the SCMS-78 projects exist).
 * Ports 5012/5173 must be free: the script never stops processes it did not start. On exit (also on Ctrl+C) it removes
 * only the resources it created. Inside Playwright, e2e/scms78/preflight.setup.ts re-verifies ownership and proves that
 * the backend uses this database before any fixture statement runs.
 *
 *   npm run test:e2e:scms78                 SCMS-78 suite only
 *   npm run test:e2e:scms78 -- --with-shared  also the shared specs (smoke, sidebar, ...) on the same owned stack
 *   Extra arguments after `--` are passed to `playwright test` (the suite supports serial execution only).
 *   npm run test:e2e:scms78 -- --shared-only <files>  only shared specs (no SCMS-78 fixture preparation at all)
 *   npm run test:e2e:all                    = --with-shared: shared + SCMS-78 specs on ONE owned stack (see e2e/README.md)
 * A run in which any test is skipped (or flaky) exits non-zero: the mandatory suites must run completely.
 * Verification-only hooks: --simulate=no-backend | backend-db-mismatch | dirty-state
 */
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import net from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(FRONTEND, '..')
const argv = process.argv.slice(2)
const withShared = argv.includes('--with-shared')
const sharedOnly = argv.includes('--shared-only')
const simulate = (argv.find((a) => a.startsWith('--simulate=')) ?? '').split('=')[1]
const passthrough = argv.filter((a) => a !== '--with-shared' && a !== '--shared-only' && !a.startsWith('--simulate='))

const runId = randomBytes(5).toString('hex')
const container = `scms78-e2e-${runId}`
const database = `scms78_e2e_${runId}`
const pgUser = 'scms'
const pgPassword = randomBytes(12).toString('hex')
const owned = { containers: [], children: [] } // containers: { name, labelId }; children: processes THIS runner spawned
let stopping = false // set by the first SIGINT/SIGTERM/SIGHUP: nothing new may be started afterwards
const log = (m) => console.log(`[scms78-runner] ${m}`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts })
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(port, '127.0.0.1')
  })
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
        const label = run('docker', ['inspect', '-f', '{{index .Config.Labels "scms78-e2e.owner"}}', name]).trim()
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
    cleanup().finally(() => process.exit(130))
  })
}

function assertNotStopping() {
  if (stopping) throw new Error('interrupted: no new process or container is started')
}

async function provisionDatabase(name, dbName, id, labelId) {
  assertNotStopping()
  const port = await freePort()
  run('docker', [
    'run', '-d', '--name', name, '--label', `scms78-e2e.owner=${labelId}`, '--label', `scms78-e2e.runner-pid=${process.pid}`,
    '-e', `POSTGRES_DB=${dbName}`, '-e', `POSTGRES_USER=${pgUser}`, '-e', `POSTGRES_PASSWORD=${pgPassword}`,
    '-p', `127.0.0.1:${port}:5432`, 'postgres:17',
  ])
  owned.containers.push({ name, labelId })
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
  const psql = (file, extra = []) =>
    run('docker', ['exec', '-i', name, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', ...extra, '-U', pgUser, '-d', dbName], {
      input: readFileSync(file, 'utf8'),
    })
  psql(join(ROOT, 'docs', 'db', 'v1.5-2026-12-09', 'schema.sql'))
  psql(join(ROOT, 'docs', 'db', 'seed-dev.sql'))
  run('docker', [
    'exec', '-i', name, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-U', pgUser, '-d', dbName, '-c',
    `CREATE TABLE _scms78_e2e_owner (run_id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()); INSERT INTO _scms78_e2e_owner (run_id) VALUES ('${id}');`,
  ])
  // Brand-new database owned by this process: the Manager prerequisite can be applied here.
  psql(join(FRONTEND, 'e2e', 'scms78', 'fixtures', 'manager-prep.sql'), ['-v', 'disposable_test_db=1'])
  return port
}

async function waitFor(url, label, seconds) {
  for (let i = 0; i < seconds; i += 1) {
    assertNotStopping()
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

function startChild(cmd, args, options, logName) {
  assertNotStopping()
  const child = spawn(cmd, args, { ...options, detached: true, stdio: ['ignore', 'ignore', 'ignore'] })
  owned.children.push(child)
  child.on('error', (e) => log(`${logName} failed to start: ${e.message}`))
  return child
}

/** Checksum of every table the SCMS-78 fixtures can touch (logins and other tables are excluded on purpose). */
function fixtureChecksum(name, dbName) {
  const tables = ['system_settings', 'attendances', 'session_results', 'ai_recommendations', 'training_plans',
    'training_plan_versions', 'progress_notes', 'sessions', 'enrollments', 'classes']
  const sql = tables.map((t) => `SELECT '${t}' AS t, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM ${t} x`).join(' UNION ALL ')
  const users = `SELECT 'users.must_change_password', md5(string_agg(id::text || email || must_change_password::text, '|' ORDER BY id)) FROM users`
  const out = run('docker', ['exec', name, 'psql', '-U', pgUser, '-d', dbName, '-Atc', `${sql} UNION ALL ${users}`])
  return out.trim()
}

function vnSecondsOfDay() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map((x) => [x.type, Number(x.value)]),
  )
  return p.hour * 3600 + p.minute * 60 + p.second
}

async function main() {
  for (const [cmd, args] of [['docker', ['info']], ['dotnet', ['--version']]]) {
    try {
      run(cmd, args)
    } catch {
      throw new Error(`"${cmd}" is required to provision the disposable test environment but is not usable`)
    }
  }
  for (const port of [5012, 5173]) {
    if (!(await portIsFree(port))) {
      throw new Error(`Port ${port} is already in use. The runner never stops processes it did not start; free the port and retry.`)
    }
  }

  // Sessions edited by the specs lock at 23:59 Vietnam time: wait for the next day instead of failing randomly.
  const remaining = 24 * 3600 - vnSecondsOfDay()
  if (remaining < 12 * 60 + 60 && remaining > 0 && vnSecondsOfDay() > 23 * 3600 + 47 * 60) {
    log(`Fewer than 12 minutes of the Vietnam day remain; waiting ${remaining + 10}s for midnight.`)
    await sleep((remaining + 10) * 1000)
  }

  log(`run ${runId}: provisioning ${container} (database ${database})`)
  const pgPort = await provisionDatabase(container, database, runId, runId)
  let backendDbPort = pgPort
  let backendDbName = database
  if (simulate === 'backend-db-mismatch') {
    const decoyId = randomBytes(5).toString('hex')
    const decoyName = `scms78-e2e-${decoyId}`
    const decoyDb = `scms78_e2e_${decoyId}`
    log(`SIMULATION: the backend will use a DIFFERENT owned database (${decoyName})`)
    backendDbPort = await provisionDatabase(decoyName, decoyDb, decoyId, decoyId)
    backendDbName = decoyDb
  }

  if (simulate !== 'no-backend') {
    log('starting the test backend on :5012 against the owned database')
    startChild('dotnet', ['run', '--no-launch-profile'], {
      cwd: join(ROOT, 'backend', 'src', 'SCMS.Api'),
      env: {
        ...process.env,
        ASPNETCORE_ENVIRONMENT: 'Development',
        ASPNETCORE_URLS: 'http://localhost:5012',
        ConnectionStrings__Default: `Host=127.0.0.1;Port=${backendDbPort};Database=${backendDbName};Username=${pgUser};Password=${pgPassword}`,
      },
    }, 'backend')
    await waitFor('http://localhost:5012/health/ready', 'backend', 180)
  } else {
    log('SIMULATION: no backend is started')
  }
  if (simulate === 'dirty-state') {
    run('docker', ['exec', container, 'psql', '-U', pgUser, '-d', database, '-c',
      "UPDATE system_settings SET value = '20:00' WHERE key = 'training.attendance_cutoff_time'"])
    log('SIMULATION: the attendance cutoff was set to 20:00 (the SCMS-78 fixtures would reset it to 23:59)')
  }
  log('starting Vite on :5173')
  startChild('npx', ['vite', '--port', '5173', '--strictPort'], {
    cwd: FRONTEND,
    env: { ...process.env, VITE_API_BASE_URL: 'http://localhost:5012' },
  }, 'vite')
  await waitFor('http://localhost:5173/', 'vite', 60)

  const projects = sharedOnly ? ['--project=chromium'] : ['--project=scms78', ...(withShared ? ['--project=chromium'] : [])]
  const before = fixtureChecksum(container, database)
  log(`fixture-data checksum before Playwright:\n${before}`)
  log(`running Playwright (${projects.join(' ')}) ${passthrough.join(' ')}`)
  assertNotStopping()
  // A mandatory run must not be reported green because tests were skipped (the shared specs skip silently when no backend
  // answers): unless the caller chose its own reporter, a JSON report is written to a private temp dir and checked.
  const ownReporter = passthrough.some((a) => a === '--reporter' || a.startsWith('--reporter='))
  const reportDir = mkdtempSync(join(tmpdir(), 'scms78-report-'))
  const reportFile = join(reportDir, 'report.json')
  const reporterArgs = ownReporter ? [] : ['--reporter=list,html,json']
  let code = await new Promise((resolve) => {
    // Its own process group and an owned child: a SIGINT/SIGTERM sent to the runner alone reaches Playwright, its
    // workers and the browsers they launched (see stopOwnedProcesses), and Ctrl+C in a terminal still stops them.
    const child = spawn('npx', ['playwright', 'test', ...projects, ...reporterArgs, ...passthrough], {
      cwd: FRONTEND,
      detached: true,
      stdio: 'inherit',
      env: {
        ...process.env,
        SCMS78_E2E: '1',
        SCMS78_RUN_ID: runId,
        SCMS78_PG_CONTAINER: container,
        SCMS78_PG_DB: database,
        SCMS78_PG_USER: pgUser,
        E2E_SKIP_WEBSERVER: 'true',
        PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile,
        PLAYWRIGHT_HTML_OPEN: 'never',
      },
    })
    owned.children.push(child)
    child.on('error', () => resolve(1))
    child.on('exit', (c) => resolve(c ?? 1))
  })
  if (stopping) {
    rmSync(reportDir, { recursive: true, force: true })
    return 130 // interrupted: the containers are being removed, there is nothing left to compare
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
  console.error(`[scms78-runner] ${error.message}`)
  exitCode = 2
} finally {
  log('cleaning up resources created by this run')
  await cleanup()
}
process.exit(exitCode)
