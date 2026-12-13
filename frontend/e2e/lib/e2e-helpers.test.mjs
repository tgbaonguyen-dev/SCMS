import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const E2E = join(FRONTEND, 'e2e')
const HELPERS = join(E2E, 'helpers')
const read = (file) => readFileSync(file, 'utf8')
const { displayDate, gridIndex, parseIso } = await import(join(HELPERS, 'date-math.ts'))
const { listMessages, lookupOtp, parseMessage, resolvePickupDir, snapshotMailbox } = await import(join(HELPERS, 'mail-pickup.ts'))
const { addDays, vnDateOf } = await import(join(HELPERS, 'vn-date.ts'))

/** Source of a helper without comments and string-free noise, so that a rule is not tripped by prose explaining it. */
function code(file) {
  return read(file)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

describe('Base UI Select / DatePicker helpers: forbidden techniques', () => {
  // The helpers act only through the real UI. These patterns would turn them into a way of hiding a broken control.
  const FORBIDDEN = [
    [/\{\s*force\s*:\s*true\s*\}/, 'force click'],
    [/\.evaluate(All)?\s*\(/, 'script injection into the page'],
    [/\.dispatchEvent\s*\(/, 'synthetic events'],
    [/waitForTimeout\s*\(/, 'fixed sleep'],
    [/setTimeout\s*\(/, 'fixed sleep'],
    [/\.(first|last|nth)\s*\(/, 'positional locator (allowed only where annotated "grid-index:")'],
    [/selectOption\s*\(/, 'native selectOption on a Base UI control'],
    [/\.fill\s*\(/, 'fill() on a date picker'],
    [/\.press\s*\(\s*['"](Enter|ArrowDown|ArrowUp)['"]/, 'keyboard selection instead of the visible option'],
  ]
  for (const file of ['base-ui-select.ts', 'date-picker.ts']) {
    it(`${file} uses none of them`, () => {
      const lines = code(join(HELPERS, file)).split('\n')
      const hits = []
      for (const [pattern, why] of FORBIDDEN) {
        lines.forEach((line, index) => {
          if (pattern.test(line) && !(why.startsWith('positional') && /grid-index:/.test(line))) hits.push(`${file}:${index + 1} ${why}: ${line.trim()}`)
        })
      }
      assert.deepEqual(hits, [])
    })
  }

  it('the Select helper never falls back to another option when the wanted one is missing or disabled', () => {
    const source = read(join(HELPERS, 'base-ui-select.ts'))
    assert.match(source, /Select has no option named/)
    assert.match(source, /is disabled and cannot be chosen/)
    assert.match(source, /is ambiguous/)
    // Verifies the outcome of the click instead of trusting it.
    assert.match(source, /toContainText\(chosenText/)
  })

  it('the DatePicker helper refuses a disabled day and verifies the displayed value', () => {
    const source = read(join(HELPERS, 'date-picker.ts'))
    assert.match(source, /is disabled in the date picker/)
    assert.match(source, /toContainText\(displayDate\(iso\)/)
    assert.doesNotMatch(source, /new Date\s*\(/, 'the helper must not depend on the browser clock')
  })
})

describe('date picker calendar arithmetic', () => {
  it('parses only real calendar dates', () => {
    assert.deepEqual(parseIso('2026-12-13'), { year: 2026, month: 12, day: 13 })
    for (const bad of ['2026-02-30', '2026-13-01', '2026-1-1', '13/12/2026', '', '2026-12-13T00:00']) {
      assert.throws(() => parseIso(bad), undefined, bad)
    }
    assert.deepEqual(parseIso('2028-02-29'), { year: 2028, month: 2, day: 29 })
    assert.throws(() => parseIso('2027-02-29'))
  })

  it('shows dd/mm/yyyy', () => {
    assert.equal(displayDate('2026-03-05'), '05/03/2026')
    assert.equal(displayDate('2031-12-31'), '31/12/2031')
  })

  it('places a day in the Monday-first 42-cell grid of its own month', () => {
    // 01/12/2026 is a Tuesday: one leading day (Monday 30/11), so the 1st sits at index 1.
    assert.equal(gridIndex('2026-12-01'), 1)
    assert.equal(gridIndex('2026-12-13'), 13)
    // 01/02/2027 is a Monday: no leading days.
    assert.equal(gridIndex('2027-02-01'), 0)
    // 01/05/2027 is a Saturday: five leading days.
    assert.equal(gridIndex('2027-05-01'), 5)
    // 01/08/2026 is a Saturday and August has 31 days: the 31st is at 5 + 30 = 35, inside the grid.
    assert.equal(gridIndex('2026-08-31'), 35)
    for (let month = 1; month <= 12; month += 1) {
      const last = new Date(Date.UTC(2026, month, 0)).getUTCDate()
      const index = gridIndex(`2026-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`)
      assert.ok(index >= 0 && index < 42, `month ${month} last day at ${index}`)
    }
  })
})

describe('Vietnam business date helpers', () => {
  it('uses Asia/Ho_Chi_Minh, not the machine time zone', () => {
    // 20:00 UTC on 12/12 is already 03:00 on 13/12 in Vietnam; 16:59 UTC is still 23:59 on 12/12.
    assert.equal(vnDateOf(new Date('2026-12-12T20:00:00Z')), '2026-12-13')
    assert.equal(vnDateOf(new Date('2026-12-12T16:59:00Z')), '2026-12-12')
  })

  it('adds days across month and year ends', () => {
    assert.equal(addDays('2026-12-31', 1), '2027-01-01')
    assert.equal(addDays('2027-03-01', -1), '2027-02-28')
    assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  })
})

describe('Email Pickup: which mailbox may be read (current run only)', () => {
  const RUN = 'a1b2c3d4e5'
  const withRoot = (fn) => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'scms-mailbox-')))
    try {
      return fn(root)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
  /** A run directory as the runner lays it out: scms-e2e-run-<runId>-<random>/{mail,stack.json}. Decoys are only directories. */
  const makeRun = (parent, runId = RUN, suffix = 'Xy12Zq') => {
    const runDir = join(parent, `scms-e2e-run-${runId}-${suffix}`)
    const mailDir = join(runDir, 'mail')
    mkdirSync(mailDir, { recursive: true })
    const stackFile = join(runDir, 'stack.json')
    writeFileSync(stackFile, JSON.stringify({ runId }))
    return { runDir, mailDir, stackFile, env: { E2E_MAIL_PICKUP_DIR: mailDir, SCMS_E2E_RUN_ID: runId, SCMS_E2E_STACK_FILE: stackFile } }
  }
  const backendOf = (root) => {
    const backend = join(root, 'backend')
    mkdirSync(join(backend, 'src', 'SCMS.Api', 'obj', 'auth-mail'), { recursive: true }) // decoy of the development mailbox: never read
    return backend
  }

  it('accepts exactly <run directory>/mail of the run named by SCMS_E2E_RUN_ID', () =>
    withRoot((root) => {
      const run = makeRun(join(root, 'runs'))
      assert.equal(resolvePickupDir(run.env, backendOf(root)), run.mailDir)
    }))

  it('refuses a missing, relative or unproven configuration', () =>
    withRoot((root) => {
      const backend = backendOf(root)
      const run = makeRun(join(root, 'runs'))
      assert.throws(() => resolvePickupDir({}, backend), /not set/)
      assert.throws(() => resolvePickupDir({ ...run.env, E2E_MAIL_PICKUP_DIR: '   ' }, backend), /not set/)
      assert.throws(() => resolvePickupDir({ ...run.env, E2E_MAIL_PICKUP_DIR: 'relative/mail' }, backend), /absolute/)
      assert.throws(() => resolvePickupDir({ ...run.env, SCMS_E2E_RUN_ID: undefined }, backend), /cannot be tied to a run/)
      assert.throws(() => resolvePickupDir({ ...run.env, SCMS_E2E_STACK_FILE: undefined }, backend), /cannot be tied to a run/)
      assert.throws(() => resolvePickupDir({ ...run.env, SCMS_E2E_STACK_FILE: join(run.runDir, 'missing.json') }, backend), /cannot be read/)
      writeFileSync(run.stackFile, 'not json')
      assert.throws(() => resolvePickupDir(run.env, backend), /cannot be read/)
    }))

  it('refuses a mailbox that does not belong to the current run, even one outside the backend', () =>
    withRoot((root) => {
      const backend = backendOf(root)
      const current = makeRun(join(root, 'runs'))
      const other = makeRun(join(root, 'runs'), 'ffeeddccbb', 'Ab34Cd')
      // The mailbox of ANOTHER run (a stale run directory kept from an earlier run).
      assert.throws(() => resolvePickupDir({ ...current.env, E2E_MAIL_PICKUP_DIR: other.mailDir }, backend), /not the mailbox of this run/)
      // The record of another run than the one exported.
      assert.throws(() => resolvePickupDir({ ...current.env, SCMS_E2E_STACK_FILE: other.stackFile }, backend), /another run/)
      // A harmless-looking directory that merely exists, next to or far from the run directory.
      const elsewhere = join(root, 'elsewhere', 'mail')
      mkdirSync(elsewhere, { recursive: true })
      assert.throws(() => resolvePickupDir({ ...current.env, E2E_MAIL_PICKUP_DIR: elsewhere }, backend), /not the mailbox of this run/)
      const sibling = join(current.runDir, 'uploads')
      mkdirSync(sibling)
      assert.throws(() => resolvePickupDir({ ...current.env, E2E_MAIL_PICKUP_DIR: sibling }, backend), /not the mailbox of this run/)
      // A run directory that is not named after the run.
      const misnamed = join(root, 'runs', 'some-other-folder')
      mkdirSync(join(misnamed, 'mail'), { recursive: true })
      writeFileSync(join(misnamed, 'stack.json'), JSON.stringify({ runId: RUN }))
      assert.throws(
        () => resolvePickupDir({ ...current.env, SCMS_E2E_STACK_FILE: join(misnamed, 'stack.json'), E2E_MAIL_PICKUP_DIR: join(misnamed, 'mail') }, backend),
        /not named after this run/,
      )
    }))

  it('refuses the development mailbox location and a run directory placed in the backend tree', () =>
    withRoot((root) => {
      const backend = backendOf(root)
      const current = makeRun(join(root, 'runs'))
      const dev = join(backend, 'src', 'SCMS.Api', 'obj', 'auth-mail')
      assert.throws(() => resolvePickupDir({ ...current.env, E2E_MAIL_PICKUP_DIR: dev }, backend), /not the mailbox of this run/)
      const inside = makeRun(join(backend, 'src', 'SCMS.Api', 'obj'), 'abcdef0123', 'Qq99Ww')
      assert.throws(() => resolvePickupDir(inside.env, backend), /development mailbox/)
    }))

  it('refuses symbolic links: the mailbox, the run directory and a path that reaches the mailbox through a link', () =>
    withRoot((root) => {
      const backend = backendOf(root)
      const run = makeRun(join(root, 'runs'))
      const outside = join(root, 'outside')
      mkdirSync(outside)
      // mail -> a directory outside the run directory
      rmSync(run.mailDir, { recursive: true })
      symlinkSync(outside, run.mailDir)
      assert.throws(() => resolvePickupDir(run.env, backend), /symbolic link/)
      // mail -> the development mailbox decoy
      rmSync(run.mailDir)
      symlinkSync(join(backend, 'src', 'SCMS.Api', 'obj', 'auth-mail'), run.mailDir)
      assert.throws(() => resolvePickupDir(run.env, backend), /symbolic link/)
      // the run directory itself reached through a link
      rmSync(run.mailDir)
      mkdirSync(run.mailDir)
      const linked = join(root, 'linked-run')
      symlinkSync(run.runDir, linked)
      assert.throws(
        () => resolvePickupDir({ ...run.env, SCMS_E2E_STACK_FILE: join(linked, 'stack.json'), E2E_MAIL_PICKUP_DIR: join(linked, 'mail') }, backend),
        /symbolic link/,
      )
      // sanity: the repaired layout is accepted again
      assert.equal(resolvePickupDir(run.env, backend), run.mailDir)
    }))

  it('refuses a mailbox that is not a directory', () =>
    withRoot((root) => {
      const backend = backendOf(root)
      const run = makeRun(join(root, 'runs'))
      rmSync(run.mailDir, { recursive: true })
      writeFileSync(run.mailDir, 'x')
      assert.throws(() => resolvePickupDir(run.env, backend), /not a directory/)
    }))

  it('the readers decide on paths and the run record only (no listing of a candidate before it is accepted)', () => {
    const source = code(join(HELPERS, 'mail-pickup.ts'))
    const resolver = source.slice(source.indexOf('export function resolvePickupDir'), source.indexOf('function unfold'))
    assert.doesNotMatch(resolver, /readdirSync|\.eml/, 'resolvePickupDir must not open the candidate mailbox')
  })
})

describe('Email Pickup: the OTP mail of ONE operation (snapshot before, never a clock)', () => {
  const sample = (to, otp, extra = '') =>
    [
      'From: no-reply@kinetra.local',
      `To: ${to}`,
      'Subject: =?utf-8?B?TcOjIHjDoWMgdGjhu7FjIE9UUA==?=',
      'MIME-Version: 1.0',
      'Content-Type: multipart/alternative; boundary="b1"',
      '',
      '--b1',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: 7bit',
      '',
      `Xin chao.${extra}`,
      `OTP: ${otp}`,
      '--b1',
      'Content-Type: text/html; charset=utf-8',
      '',
      `<p>OTP: 000000</p>`,
      '--b1--',
      '',
    ].join('\r\n')
  const put = (dir, name, raw, when = new Date()) => {
    const file = join(dir, name)
    writeFileSync(file, raw)
    utimesSync(file, when, when)
  }
  const withDir = (fn) => {
    const dir = mkdtempSync(join(tmpdir(), 'scms-pickup-'))
    try {
      return fn(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it('parses recipients, the decoded subject and the plain-text part only', () => {
    const parsed = parseMessage(sample('Member One <Member.One@Example.test>', '123456'))
    assert.deepEqual(parsed.to, ['member.one@example.test'])
    assert.equal(parsed.subject, 'Mã xác thực OTP')
    assert.match(parsed.text, /OTP: 123456/)
    assert.doesNotMatch(parsed.text, /000000/)
  })

  it('an OLD OTP of the same address is never returned, however recent its timestamp, until the new mail arrives', () =>
    withDir((dir) => {
      put(dir, 'old.eml', sample('a@x.test', '111111')) // written "just now": a clock window would accept it
      const snapshot = snapshotMailbox(dir)
      assert.deepEqual(lookupOtp(snapshot, 'a@x.test'), { kind: 'none' })
      put(dir, 'new.eml', sample('a@x.test', '222222'), new Date(Date.now() - 3_600_000)) // an old timestamp must not matter either
      assert.deepEqual(lookupOtp(snapshot, 'A@x.test'), { kind: 'one', code: '222222' })
    }))

  it('two requests in a row: each snapshot yields only its own mail', () =>
    withDir((dir) => {
      const first = snapshotMailbox(dir)
      assert.deepEqual(lookupOtp(first, 'a@x.test'), { kind: 'none' })
      put(dir, '1.eml', sample('a@x.test', '111111'))
      assert.deepEqual(lookupOtp(first, 'a@x.test'), { kind: 'one', code: '111111' })
      const second = snapshotMailbox(dir) // taken after the first mail was consumed
      assert.deepEqual(lookupOtp(second, 'a@x.test'), { kind: 'none' }, 'the first code is not the answer to the second request')
      put(dir, '2.eml', sample('a@x.test', '222222'))
      assert.deepEqual(lookupOtp(second, 'a@x.test'), { kind: 'one', code: '222222' })
    }))

  it('two new mails for the address (same timestamp, any file order) are reported as ambiguous, never guessed', () =>
    withDir((dir) => {
      const snapshot = snapshotMailbox(dir)
      const when = new Date()
      put(dir, 'zzz.eml', sample('a@x.test', '111111'), when)
      put(dir, 'aaa.eml', sample('a@x.test', '999999'), when)
      assert.deepEqual(lookupOtp(snapshot, 'a@x.test'), { kind: 'many', count: 2 })
      assert.deepEqual(listMessages(dir).map((m) => m.name), ['aaa.eml', 'zzz.eml'])
    }))

  it('ignores mail for another recipient, for several recipients, and mail without an OTP', () =>
    withDir((dir) => {
      const snapshot = snapshotMailbox(dir)
      put(dir, '1.eml', sample('other@x.test', '222222'))
      put(dir, '2.eml', sample('a@x.test, b@x.test', '333333'))
      put(dir, '3.eml', sample('a@x.test', '444444').replace('OTP: ', 'Code: '))
      assert.deepEqual(lookupOtp(snapshot, 'a@x.test'), { kind: 'none' })
      assert.deepEqual(lookupOtp(snapshot, 'other@x.test'), { kind: 'one', code: '222222' })
    }))

  it('a mail that has not appeared yet is "none", and a file that was already there stays out after a rename-free refresh', () =>
    withDir((dir) => {
      put(dir, 'before.eml', sample('a@x.test', '111111'))
      const snapshot = snapshotMailbox(dir)
      put(dir, 'before.eml', sample('a@x.test', '111111'), new Date(Date.now() + 5_000)) // touched, not new
      assert.deepEqual(lookupOtp(snapshot, 'a@x.test'), { kind: 'none' })
    }))

  it('refuses a message file that is a symbolic link pointing outside the mailbox', () =>
    withDir((dir) => {
      const outside = mkdtempSync(join(tmpdir(), 'scms-outside-'))
      try {
        const decoy = join(outside, 'dev.eml') // stands for a mail of the development mailbox: it must never be read
        writeFileSync(decoy, sample('a@x.test', '777777'))
        const snapshot = snapshotMailbox(dir)
        symlinkSync(decoy, join(dir, 'link.eml'))
        assert.throws(() => lookupOtp(snapshot, 'a@x.test'), /not a regular file/)
        assert.throws(() => snapshotMailbox(dir), /not a regular file/)
        assert.throws(() => listMessages(dir), /not a regular file/)
      } finally {
        rmSync(outside, { recursive: true, force: true })
      }
    }))

  it('the identity spec ties each OTP to a snapshot, reads no mailbox itself and never prints a code', () => {
    const spec = read(join(E2E, 'specs', 'identity-staff-member-email.spec.ts'))
    assert.match(spec, /snapshotRunMailbox\(/)
    assert.match(spec, /waitForOtp\(\w+, \w*[mM]ailbox\)/)
    assert.doesNotMatch(spec, /waitForOtp\([^)]*(Date\.now|since|Started)/)
    assert.doesNotMatch(spec, /auth-mail|obj\/auth|readLatestOtpFromPickup|PICKUP_DIR\s*=|readdirSync|readFileSync/)
    assert.doesNotMatch(spec, /console\.(log|info|debug|warn|error)/)
    const helper = code(join(HELPERS, 'mail-otp.ts'))
    const reader = helper + code(join(HELPERS, 'mail-pickup.ts'))
    assert.doesNotMatch(reader, /console\.|smtp|nodemailer|createTransport/i)
    assert.doesNotMatch(helper, /\$\{[^}]*\.code[^}]*\}/, 'a code must not be interpolated into a message')
    // The same ownership proof as the write guard comes before any read of the mailbox.
    assert.match(helper, /ensureOwnedStack\(\)/)
  })
})

describe('feature specs use the helpers instead of native selectOption on Base UI controls', () => {
  // The few real native <select> elements of the application. Everything else is a Base UI Select.
  const NATIVE_SELECT_ALLOWLIST = new Set(['coach-member-profile.spec.ts:memberRosterSelect'])

  function walk(dir) {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      if (name === 'node_modules' || name === 'helpers') return []
      return statSync(path).isDirectory() ? walk(path) : name.endsWith('.spec.ts') ? [path] : []
    })
  }

  it('integration specs call selectOption only on the documented native select', () => {
    const offenders = []
    for (const file of walk(join(E2E, 'specs', 'integration'))) {
      read(file).split('\n').forEach((line, index) => {
        if (/\.selectOption\(/.test(line) && !/memberRosterSelect\(/.test(line)) offenders.push(`${file}:${index + 1}`)
      })
    }
    assert.deepEqual(offenders, [])
    assert.ok(NATIVE_SELECT_ALLOWLIST.size === 1)
  })
})
