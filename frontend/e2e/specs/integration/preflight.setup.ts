import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { assertOwned, prepareFixtures, resolveFixtureIdentities } from '../../helpers/integration/db.ts'
import { ensureOwnedStack } from '../../helpers/stack-guard.ts'
import { assessRunWindow, parseBudgetMinutes } from '../../lib/day-boundary.mjs'
import { FX } from '../../helpers/integration/fixtures.ts'
import { E2E_API_BASE_URL, E2E_DEMO_PASSWORD, SEEDED_ACCOUNTS } from '../../helpers/auth.ts'

/**
 * Mandatory environment check for the E2E integration specs. It belongs to the `integration-preflight`
 * project, which only exists when the runner (`npm run test:e2e:integration`) enabled the integration suite, and
 * the `integration` project depends on it: if anything below fails, the specs do not run and the run exits
 * non-zero. Selecting any other spec (smoke, sidebar, ...) never reaches this file.
 *
 *   - the suite must run serially (one worker, no fully-parallel mode);
 *   - the database must be owned by this run (container label + in-database marker, see support/db.ts);
 *   - the backend must answer /health/ready AND be proven to use that database BEFORE any fixture runs;
 *   - the fixture identities of the runner's manifest equal what the database resolves by business identity now;
 *   - fixtures are rebuilt deterministically; every fixture is then verified through the real API;
 *   - the mandatory specs must not contain skip calls.
 */
const SPEC_DIR = dirname(fileURLToPath(import.meta.url))
const OLD_NOTE = 'E2E nhan xet cu (qua 24 gio)'
const FIX_HINT = 'The runner rebuilds all fixtures on every run (e2e/runner.mjs); see frontend/e2e/README.md.'

interface Attendance {
  isEditable: boolean
  items: Array<{ memberId: number; status: string | null }>
}

test('E2E integration environment is ready', async ({ request }) => {
  test.setTimeout(180_000)
  const problems: string[] = []

  // 0. Serial execution only: the specs share one database and consume fixtures.
  const config = test.info().config
  expect(
    config.workers === 1 && !config.fullyParallel,
    `The E2E integration suite supports serial execution only (found workers=${config.workers}, fullyParallel=${config.fullyParallel}). ` +
      'Run it with: npm run test:e2e:integration (do not pass --workers or --fully-parallel).',
  ).toBe(true)

  // 0b. Mandatory specs must not contain skip calls (checked before anything is touched).
  const skipProblems: string[] = []
  for (const file of readdirSync(SPEC_DIR).filter((f) => /^coach-.*\.spec\.ts$/.test(f))) {
    const source = readFileSync(join(SPEC_DIR, file), 'utf8')
    if (/\btest\.(skip|fixme)\s*\(|\.skip\s*\(|\btest\.describe\.skip/.test(source)) {
      skipProblems.push(`${file} contains a skip/fixme call; mandatory specs must fail loudly instead.`)
    }
  }
  expect(skipProblems, `integration specs must not skip:\n- ${skipProblems.join('\n- ')}`).toEqual([])

  // 1. Ownership of the database (fail closed).
  assertOwned()

  // 1. Backend (checked before anything else so that a dead backend is reported as such).
  let ready = false
  for (let attempt = 0; attempt < 3 && !ready; attempt += 1) {
    try {
      ready = (await request.get(`${E2E_API_BASE_URL}/health/ready`, { timeout: 4_000 })).ok()
    } catch {
      ready = false
    }
  }
  expect(
    ready,
    `Backend ${E2E_API_BASE_URL}/health/ready is not reachable. The E2E integration suite cannot run without the real backend (not skipped on purpose).`,
  ).toBe(true)

  // 2. The whole stack (Vite -> API -> database) must be the owned one before anything is modified; then deterministic fixtures.
  await ensureOwnedStack()
  const resolved = resolveFixtureIdentities()
  expect(resolved, 'The runner manifest (SCMS_E2E_FIXTURE_MANIFEST) differs from the identities the database resolves now.').toEqual(FX)
  prepareFixtures()

  // 3. Time of day: the fixture sessions are lessons of TODAY (00:00-03:00 Vietnam time) and attendance locks at the 23:59
  //    cutoff, so the suite needs the Vietnam clock to be inside the window the runner enforces (same rule, same budget).
  const window = assessRunWindow(new Date(), parseBudgetMinutes(process.env.SCMS_E2E_RUN_BUDGET_MINUTES))
  if (!window.ok) problems.push(window.message)

  // 4. Accounts: every role must work without the temporary-password gate.
  const tokens: Record<string, string> = {}
  for (const [name, email] of [
    ['manager', SEEDED_ACCOUNTS.manager.email],
    ['coach', SEEDED_ACCOUNTS.coach.email],
    ['hoa', 'coach.hoa@kinetra.local'],
    ['reception', SEEDED_ACCOUNTS.receptionist.email],
  ] as const) {
    const res = await request.post(`${E2E_API_BASE_URL}/api/auth/login`, { data: { email, password: E2E_DEMO_PASSWORD } })
    if (!res.ok()) {
      problems.push(`Login for ${name} (${email}) failed with HTTP ${res.status()}. Seed docs/db/seed-dev.sql must be loaded.`)
      continue
    }
    tokens[name] = ((await res.json()) as { accessToken: string }).accessToken
    const probe = await request.get(`${E2E_API_BASE_URL}/api/classes?pageSize=1`, {
      headers: { Authorization: `Bearer ${tokens[name]}` },
    })
    if (probe.status() === 403 && (await probe.text()).includes('PASSWORD_CHANGE_REQUIRED')) {
      problems.push(`${name} still has must_change_password = true. ${FIX_HINT}`)
    }
  }

  // 5. Fixtures through the API.
  if (tokens.coach) {
    const auth = { Authorization: `Bearer ${tokens.coach}` }
    const cls = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}`, { headers: auth })
    if (!cls.ok()) problems.push(`GET /api/classes/${FX.classId} returned ${cls.status()}: the fixture class "${FX.className}" is missing or not owned by ${SEEDED_ACCOUNTS.coach.email}.`)
    else {
      const roster = ((await cls.json()) as { roster: Array<{ memberId: number; status: string }> }).roster
      const enrolled = roster.filter((r) => r.status === 'ENROLLED').map((r) => r.memberId).sort((a, b) => a - b)
      const expected = [FX.an.id, FX.linh.id].sort((a, b) => a - b)
      if (enrolled.join(',') !== expected.join(',')) {
        problems.push(`The fixture class must have exactly ${FX.an.name} (#${FX.an.id}) and ${FX.linh.name} (#${FX.linh.id}) enrolled (found ${enrolled.join(',') || 'none'}). ${FIX_HINT}`)
      }
    }
    for (const sessionId of FX.sessionIds.slice(0, 3)) {
      const res = await request.get(`${E2E_API_BASE_URL}/api/sessions/${sessionId}/attendances`, { headers: auth })
      if (!res.ok()) { problems.push(`Session #${sessionId}: GET attendances returned ${res.status()}.`); continue }
      const att = (await res.json()) as Attendance
      if (!att.isEditable) problems.push(`Session #${sessionId} is not editable right now (fixture missing, or the attendance cutoff was changed). ${FIX_HINT}`)
      if (att.items.some((i) => i.status !== null)) problems.push(`Session #${sessionId} already has attendance (fixture consumed by an earlier run). ${FIX_HINT}`)
    }
    const quota = await request.get(`${E2E_API_BASE_URL}/api/ai/recommendations/quota`, { headers: auth })
    if (quota.ok()) {
      const q = (await quota.json()) as { remaining: number }
      if (q.remaining < 10) problems.push(`coach.minh has only ${q.remaining} AI requests left today; the C05 specs need about 8. ${FIX_HINT}`)
    }
    const plans = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/training-plans`, { headers: auth })
    const planScopes = plans.ok() ? ((await plans.json()) as Array<{ scope: string }>).map((p) => p.scope).sort().join(',') : `HTTP ${plans.status()}`
    if (planScopes !== 'CLASS,MEMBER') problems.push(`The fixture class must start with exactly one CLASS and one MEMBER plan (found: ${planScopes}). ${FIX_HINT}`)
    const s4 = await request.get(`${E2E_API_BASE_URL}/api/sessions/${FX.sessionIds[3]}/attendances`, { headers: auth })
    if (s4.ok() && ((await s4.json()) as Attendance).isEditable) problems.push('Session #4 must stay in the future (it is editable now).')
    const notes = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/progress-notes?memberId=${FX.an.id}&pageSize=50`, { headers: auth })
    if (!notes.ok() || !((await notes.json()) as { items: Array<{ content: string }> }).items.some((n) => n.content === OLD_NOTE)) {
      problems.push(`The 25-hour-old progress note "${OLD_NOTE}" is missing. ${FIX_HINT}`)
    }
  }

  expect(problems, `E2E environment problems:\n- ${problems.join('\n- ')}`).toEqual([])
})
