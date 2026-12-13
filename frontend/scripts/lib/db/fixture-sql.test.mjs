/**
 * Fixture SQL against a REAL disposable PostgreSQL (needs Docker): `npm run test:e2e:infra:db`.
 *
 * One throw-away container (name scms78-infra-test-<hex>, label scms78-infra-test.owner=<hex>, no published port) holds a
 * database seeded from docs/db (schema v1.5 + seed-dev.sql); every scenario works on its own copy made with
 * CREATE DATABASE ... TEMPLATE, so scenarios never see each other's changes. The container is removed at the end, and only
 * if it still carries the label this process gave it. Nothing here touches any other database.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { FIXTURE_SESSIONS_END_SECONDS } from '../day-boundary.mjs'
import { composeFixtureScript } from '../fixture-sql.mjs'

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const ROOT = join(FRONTEND, '..')
const FIXTURES = join(FRONTEND, 'e2e', 'scms78', 'fixtures')
const fixture = (name) => readFileSync(join(FIXTURES, name), 'utf8')
const id = randomBytes(5).toString('hex')
const container = `scms78-infra-test-${id}`
const RUN_ID = 'infratest01'
let counter = 0

const docker = (args, options = {}) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...options })

/** psql in the container; never throws: { status, stdout, stderr }. Does NOT add ON_ERROR_STOP (the scripts must set it themselves). */
function psql(db, sql, vars = {}) {
  const args = ['exec', '-i', container, 'psql', '-q', '-X', ...Object.entries(vars).flatMap(([k, v]) => ['-v', `${k}=${v}`]), '-U', 'scms', '-d', db]
  const r = spawnSync('docker', args, { input: sql, encoding: 'utf8' })
  return { status: r.status, stdout: r.stdout, stderr: r.stderr }
}
const scalar = (db, sql) => psql(db, `\\pset tuples_only on\n\\pset format unaligned\n${sql}`).stdout.trim()
const compose = (parts, over = {}) => composeFixtureScript(parts, over)
const apply = (db, parts, vars = { owner_run_id: RUN_ID }) => psql(db, compose(parts), vars)

/** A fresh copy of the seeded database. */
function freshDb() {
  counter += 1
  const name = `scenario_${counter}`
  const r = psql('postgres', `CREATE DATABASE ${name} TEMPLATE seeded;`)
  assert.equal(r.status, 0, r.stderr)
  return name
}

const checksum = (db) =>
  scalar(db, `SELECT md5(string_agg(t, '|' ORDER BY t)) FROM (
    SELECT 'e:' || e::text AS t FROM enrollments e UNION ALL SELECT 's:' || s::text FROM sessions s
    UNION ALL SELECT 'a:' || a::text FROM attendances a UNION ALL SELECT 'm:' || m::text FROM member_profiles m
    UNION ALL SELECT 'c:' || c::text FROM system_settings c UNION ALL SELECT 'p:' || p::text FROM training_plans p) x;`)

before(() => {
  docker(['run', '-d', '--name', container, '--label', `scms78-infra-test.owner=${id}`, '-e', 'POSTGRES_PASSWORD=infra', '-e', 'POSTGRES_USER=scms', '-e', 'POSTGRES_DB=postgres', 'postgres:17'])
  let good = 0
  for (let i = 0; i < 90 && good < 2; i += 1) {
    try {
      docker(['exec', container, 'psql', '-U', 'scms', '-d', 'postgres', '-Atc', 'select 1'])
      good += 1
    } catch {
      good = 0
    }
    spawnSync('sleep', ['1'])
  }
  assert.ok(good >= 2, 'PostgreSQL did not become ready')
  assert.equal(psql('postgres', 'CREATE DATABASE seeded;').status, 0)
  for (const file of [join(ROOT, 'docs', 'db', 'v1.5-2026-12-09', 'schema.sql'), join(ROOT, 'docs', 'db', 'seed-dev.sql')]) {
    const r = psql('seeded', `\\set ON_ERROR_STOP on\n${readFileSync(file, 'utf8')}`)
    assert.equal(r.status, 0, r.stderr)
  }
  const marker = psql('seeded', `CREATE TABLE _scms78_e2e_owner (run_id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()); INSERT INTO _scms78_e2e_owner (run_id) VALUES ('${RUN_ID}');`)
  assert.equal(marker.status, 0, marker.stderr)
})

after(() => {
  try {
    const label = docker(['inspect', '-f', '{{index .Config.Labels "scms78-infra-test.owner"}}', container]).trim()
    if (label === id) docker(['rm', '-f', '-v', container])
  } catch {
    /* already gone */
  }
})

describe('identity resolution by business identity', () => {
  const manifest = (db) => {
    const r = apply(db, [fixture('_identity.sql'), fixture('_manifest.sql')])
    return { r, json: r.status === 0 ? JSON.parse(r.stdout.trim()) : undefined }
  }

  it('resolves the fixture entities of seed v1.5 and the ids equal a direct lookup', () => {
    const db = freshDb()
    const { r, json } = manifest(db)
    assert.equal(r.status, 0, r.stderr)
    assert.equal(json.className, 'Bơi Ếch Cơ Bản K01')
    assert.equal(json.classId, Number(scalar(db, "SELECT id FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01'")))
    assert.equal(json.coach.email, 'coach.minh@kinetra.local')
    assert.equal(json.sessionIds.length, 4)
  })

  it('ignores decoys that share a name but not the whole business identity', () => {
    const db = freshDb()
    const before = manifest(db).json
    const decoys = `
      INSERT INTO classes (course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
        SELECT (SELECT id FROM courses WHERE name <> 'Bơi Ếch Cơ Bản' ORDER BY id LIMIT 1), 'Bơi Ếch Cơ Bản K01',
               (SELECT id FROM users WHERE email = 'coach.hoa@kinetra.local'), room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, 'DRAFT', created_by
        FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01';
      INSERT INTO classes (course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
        SELECT course_id, name, (SELECT id FROM users WHERE email = 'coach.minh@kinetra.local'), room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by
        FROM classes WHERE name = 'Yoga Thư Giãn & Phục Hồi K00';
      INSERT INTO classes (course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, finished_at, created_by)
        SELECT course_id, name, (SELECT id FROM users WHERE email = 'coach.hoa@kinetra.local'), room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, 'FINISHED', now(), created_by
        FROM classes WHERE name = 'Cầu Lông Cơ Bản K00';`
    assert.equal(psql(db, `\\set ON_ERROR_STOP on\n${decoys}`).status, 0)
    assert.equal(Number(scalar(db, "SELECT count(*) FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01'")), 2, 'the decoy shares the fixture class name')
    const after = manifest(db)
    assert.equal(after.r.status, 0, after.r.stderr)
    assert.deepEqual(after.json, before)
  })

  it('names an ambiguous identity (two classes with the SAME course, sport and coach)', () => {
    const db = freshDb()
    const dup = `INSERT INTO classes (course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
      SELECT course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, 'DRAFT', created_by FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01';`
    assert.equal(psql(db, `\\set ON_ERROR_STOP on\n${dup}`).status, 0)
    const { r } = manifest(db)
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, /Fixture identity ambiguous: class "Bơi Ếch Cơ Bản K01"/)
  })

  it('names a missing identity (class removed) and a wrong role', () => {
    const db = freshDb()
    assert.equal(psql(db, "UPDATE classes SET deleted_at = now() WHERE name = 'Bơi Ếch Cơ Bản K01';").status, 0)
    assert.match(manifest(db).r.stderr, /Fixture identity missing: class "Bơi Ếch Cơ Bản K01"/)
    const db2 = freshDb()
    assert.equal(psql(db2, "UPDATE users SET role_id = (SELECT id FROM roles WHERE code = 'MEMBER') WHERE email = 'coach.hoa@kinetra.local';").status, 0)
    assert.match(manifest(db2).r.stderr, /Fixture identity missing: ACTIVE COACH coach\.hoa/)
  })
})

describe('fixture SQL fails closed', () => {
  const FILES = ['_identity.sql', 'manager-prep.sql', 'c03-session-prep.sql', 'c04-plans-prep.sql', 'c05-ai-prep.sql', 'c06-note-prep.sql']

  for (const file of FILES) {
    it(`${file} run on its own is an ERROR and changes nothing (also without ON_ERROR_STOP)`, () => {
      const db = freshDb()
      const before = checksum(db)
      const r = psql(db, fixture(file), { disposable_test_db: '1', fx_class_id: '3' }) // the OLD flag and a forged id do not help
      assert.notEqual(r.status, 0, 'a refused script must not end with success')
      assert.match(r.stderr, /REFUSING TO RUN/)
      assert.equal(checksum(db), before)
    })
  }

  it('a database without this run\'s ownership marker refuses before any change (wrong run id, and no marker table)', () => {
    const db = freshDb()
    const before = checksum(db)
    const wrong = psql(db, compose([fixture('_identity.sql'), fixture('c03-session-prep.sql')]), { owner_run_id: 'someone-else' })
    assert.notEqual(wrong.status, 0)
    assert.match(wrong.stderr, /division by zero/)
    assert.equal(checksum(db), before)
    assert.equal(psql(db, 'DROP TABLE _scms78_e2e_owner;').status, 0)
    const none = psql(db, compose([fixture('_identity.sql'), fixture('c03-session-prep.sql')]), { owner_run_id: RUN_ID })
    assert.notEqual(none.status, 0)
    assert.match(none.stderr, /_scms78_e2e_owner/)
    assert.equal(checksum(db), before)
  })

  it('a failure in the middle of a fixture rolls the whole fixture back (no partial application)', () => {
    const db = freshDb()
    // A SCHEDULED session of the SAME coach (another class) that occupies 01:00-02:00 today: moving session #2 there violates the EXCLUDE constraint.
    const blocker = `INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
      SELECT c.id, 90, ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + time '01:15') AT TIME ZONE 'Asia/Ho_Chi_Minh',
             ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + time '01:45') AT TIME ZONE 'Asia/Ho_Chi_Minh',
             (SELECT id FROM rooms WHERE id <> c.room_id ORDER BY id LIMIT 1), c.coach_id, 'SCHEDULED'
      FROM classes c WHERE c.name = 'Cầu Lông Cơ Bản K00';`
    assert.equal(psql(db, `\\set ON_ERROR_STOP on\n${blocker}`).status, 0)
    const before = checksum(db)
    const r = apply(db, [fixture('_identity.sql'), fixture('c03-session-prep.sql')])
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, /ex_sessions_no_coach_overlap|conflicting key value violates exclusion constraint/)
    assert.equal(checksum(db), before, 'enrolments, attendances, settings and sessions are exactly as before the failed fixture')
  })
})

describe('session fixture (c03): valid, realistic, deterministic', () => {
  const vn = (column) => `to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI')`

  it('three consecutive 60-minute lessons of today between 00:00 and 03:00, a future 60-minute lesson #4, constraints still on', () => {
    const db = freshDb()
    const r = apply(db, [fixture('_identity.sql'), fixture('c03-session-prep.sql')])
    assert.equal(r.status, 0, r.stderr)
    const today = scalar(db, "SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')")
    const rows = scalar(db, `SELECT seq_no || '|' || ${vn('starts_at')} || '|' || ${vn('ends_at')} || '|' || round(extract(epoch FROM ends_at - starts_at)/60)::int || '|' || status
      FROM sessions WHERE class_id = (SELECT id FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01') AND seq_no <= 4 ORDER BY seq_no;`).split('\n')
    assert.deepEqual(rows.slice(0, 3), [`1|${today} 00:00|${today} 01:00|60|SCHEDULED`, `2|${today} 01:00|${today} 02:00|60|SCHEDULED`, `3|${today} 02:00|${today} 03:00|60|SCHEDULED`])
    const [seq, start, end, minutes, status] = rows[3].split('|')
    assert.equal(seq, '4')
    assert.ok(start > `${today} 23:59` && start.endsWith('10:00') && end.endsWith('11:00'), rows[3])
    assert.equal(minutes, '60')
    assert.equal(status, 'SCHEDULED')
    // the last lesson of today ends where the runner's day window starts counting
    assert.equal(FIXTURE_SESSIONS_END_SECONDS, 3 * 3600)
    // The constraints are intact and enforced.
    assert.equal(Number(scalar(db, "SELECT count(*) FROM pg_constraint WHERE conrelid = 'sessions'::regclass AND contype = 'x'")), 2)
    const clash = psql(db, `INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
      SELECT class_id, 77, starts_at + interval '10 minutes', ends_at, room_id, coach_id, 'SCHEDULED' FROM sessions WHERE seq_no = 1 AND class_id = (SELECT id FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01');`)
    assert.match(clash.stderr, /exclusion constraint/)
  })

  it('exactly An and Linh are enrolled; the roster of the seed is restored by cancelling the others', () => {
    const db = freshDb()
    assert.equal(apply(db, [fixture('_identity.sql'), fixture('c03-session-prep.sql')]).status, 0)
    const roster = scalar(db, `SELECT string_agg(u.email, ',' ORDER BY u.email) FROM enrollments e JOIN users u ON u.id = e.member_id
      WHERE e.class_id = (SELECT id FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01') AND e.status = 'ENROLLED'`)
    assert.equal(roster, 'member.an@kinetra.local,member.linh@kinetra.local')
  })

  it('is idempotent: a second application gives the same sessions', () => {
    const db = freshDb()
    const sig = () => scalar(db, "SELECT string_agg(seq_no || starts_at::text || ends_at::text || status, '|' ORDER BY seq_no) FROM sessions WHERE class_id = (SELECT id FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01') AND seq_no <= 4")
    assert.equal(apply(db, [fixture('_identity.sql'), fixture('c03-session-prep.sql')]).status, 0)
    const first = sig()
    assert.equal(apply(db, [fixture('_identity.sql'), fixture('c03-session-prep.sql')]).status, 0)
    assert.equal(sig(), first)
  })

  it('session #4 moves to the next free day when the coach is busy at 10:00-11:00 tomorrow', () => {
    const db = freshDb()
    const busy = `INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
      SELECT c.id, 91, (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1) + time '10:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
             (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1) + time '11:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
             (SELECT id FROM rooms WHERE id <> c.room_id ORDER BY id LIMIT 1), c.coach_id, 'SCHEDULED'
      FROM classes c WHERE c.name = 'Cầu Lông Cơ Bản K00';`
    assert.equal(psql(db, `\\set ON_ERROR_STOP on\n${busy}`).status, 0)
    assert.equal(apply(db, [fixture('_identity.sql'), fixture('c03-session-prep.sql')]).status, 0)
    const gap = scalar(db, `SELECT (starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date FROM sessions
      WHERE class_id = (SELECT id FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01') AND seq_no = 4`)
    assert.ok(Number(gap) >= 2, `session #4 is ${gap} day(s) ahead, expected at least 2`)
  })
})

describe('the other fixtures apply atomically and idempotently', () => {
  it('manager-prep, c05, c04, c06 apply, and a second pass changes nothing', () => {
    const db = freshDb()
    const files = ['manager-prep.sql', 'c05-ai-prep.sql', 'c04-plans-prep.sql', 'c03-session-prep.sql', 'c06-note-prep.sql']
    for (const file of files) {
      const r = apply(db, [fixture('_identity.sql'), fixture(file)])
      assert.equal(r.status, 0, `${file}: ${r.stderr}`)
    }
    // Rows that are recreated (plans, notes) get new ids and timestamps, so the comparison is of the BUSINESS content.
    const signature = () =>
      scalar(db, `SELECT md5(concat_ws('#',
        (SELECT string_agg(member_id || status, ',' ORDER BY member_id, status) FROM enrollments WHERE class_id = (SELECT id FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01')),
        (SELECT string_agg(seq_no || starts_at::text || ends_at::text || status, ',' ORDER BY seq_no) FROM sessions WHERE class_id = (SELECT id FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01') AND seq_no <= 4),
        (SELECT string_agg(user_id || ai_consent::text, ',' ORDER BY user_id) FROM member_profiles),
        (SELECT value FROM system_settings WHERE key = 'training.attendance_cutoff_time'),
        (SELECT string_agg(v.title || v.content, ',' ORDER BY v.title) FROM training_plan_versions v),
        (SELECT count(*) FROM ai_recommendations), (SELECT count(*) FROM progress_notes WHERE content = 'E2E nhan xet cu (qua 24 gio)')))`)
    const first = signature()
    for (const file of files) assert.equal(apply(db, [fixture('_identity.sql'), fixture(file)]).status, 0, file)
    assert.equal(signature(), first)
  })
})
