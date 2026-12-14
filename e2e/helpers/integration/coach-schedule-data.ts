import { expect, type APIRequestContext } from '@playwright/test'
import { execOwnedSql } from './db.ts'
import { E2E_API_BASE_URL, getApiToken, SEEDED_ACCOUNTS } from '../auth.ts'

/**
 * Data for the Coach schedule (C01) and class detail (C02) specs, in the run's own database only.
 * Everything is prefixed "E2E84" and removed again, so the other specs see the seed as before.
 * Calendar sessions sit in March 2032, a year no other spec schedules anything in (the shared G10 spec creates classes from March 2027 for the same Coach).
 */
export const OWN_CLASS = 'E2E84 Lớp Phụ Trách'
export const SUB_TODAY_CLASS = 'E2E84 Dạy Thay Hôm Nay'
export const SUB_LATER_CLASS = 'E2E84 Dạy Thay Sau'
export const FLAGGED_MEMBER = 'E2E84 Học Viên Có Cờ'
export const PLAIN_MEMBER = 'E2E84 Học Viên Không Cờ'
export const PENDING_MEMBER = 'E2E84 Học Viên Chờ Tiền'
export const GOAL = 'Muc tieu E2E84 tang suc ben'
export const INJURY = 'Chan thuong E2E84 dau goi trai'

export interface CoachScheduleIds {
  ownClass: number
  subTodayClass: number
  subLaterClass: number
  flaggedMember: number
  ownFirstSession: number
  subTodaySession: number
}

const REMOVE = `
CREATE TEMP TABLE e84_classes AS SELECT id FROM classes WHERE name LIKE 'E2E84 %';
CREATE TEMP TABLE e84_users AS SELECT id FROM users WHERE email LIKE 'e2e84.%';
DELETE FROM class_reviews WHERE class_id IN (SELECT id FROM e84_classes);
DELETE FROM coach_messages WHERE class_id IN (SELECT id FROM e84_classes);
DELETE FROM attendances WHERE session_id IN (SELECT id FROM sessions WHERE class_id IN (SELECT id FROM e84_classes));
DELETE FROM enrollments WHERE class_id IN (SELECT id FROM e84_classes);
DELETE FROM sessions WHERE class_id IN (SELECT id FROM e84_classes);
DELETE FROM classes WHERE id IN (SELECT id FROM e84_classes);
DELETE FROM notifications WHERE user_id IN (SELECT id FROM e84_users);
DELETE FROM member_profiles WHERE user_id IN (SELECT id FROM e84_users);
DELETE FROM users WHERE id IN (SELECT id FROM e84_users);
DROP TABLE e84_classes, e84_users;
`

const vn = (local: string) => `(TIMESTAMP '${local}' AT TIME ZONE 'Asia/Ho_Chi_Minh')`
const vnToday = (time: string) =>
  `((date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '${time}') AT TIME ZONE 'Asia/Ho_Chi_Minh')`

export function removeCoachScheduleData(): void {
  execOwnedSql(REMOVE)
}

export function seedCoachScheduleData(): CoachScheduleIds {
  const member = (index: number, name: string, goal: string, injury: string, flag: boolean) => `
INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password)
SELECT 'e2e84.${index}@kinetra.local', password_hash, '${name}', role_id, status, false
FROM users WHERE email = 'member.an@kinetra.local';
INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender, training_goal, injury_note,
  has_health_flag, health_declared_at, ai_consent)
SELECT id, 'E84000${index}', DATE '2000-01-01', 'FEMALE', ${goal}, ${injury}, ${flag}, now(), false
FROM users WHERE email = 'e2e84.${index}@kinetra.local';`

  const klass = (name: string, owner: string) => `
INSERT INTO classes (course_id, name, coach_id, room_id, capacity, price, start_date, end_date,
  days_of_week, start_time, end_time, status, created_by)
SELECT c.course_id, '${name}', u.id, c.room_id, 10, 0, DATE '2032-03-01', DATE '2032-04-30',
  ARRAY[1]::smallint[], TIME '07:00', TIME '08:00', 'ONGOING', (SELECT id FROM users WHERE lower(btrim(email)) = 'manager@kinetra.local')
FROM classes c, users u WHERE c.name = 'Yoga Căn Bản K01' AND u.email = '${owner}';`

  const session = (name: string, seq: number, starts: string, ends: string, coach: string,
    substitute: boolean, status = 'SCHEDULED') => `
INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, is_substitute, status, cancel_reason)
SELECT c.id, ${seq}, ${starts}, ${ends}, c.room_id, u.id, ${substitute}, '${status}',
  ${status === 'CANCELLED' ? "'E2E84 huy buoi'" : 'NULL'}
FROM classes c, users u WHERE c.name = '${name}' AND u.email = '${coach}';`

  const minh = 'coach.minh@kinetra.local'
  const hoa = 'coach.hoa@kinetra.local'
  const enroll = (name: string, index: number, status: string) => `
INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
SELECT c.id, u.id, '${status}', now(), (SELECT id FROM users WHERE lower(btrim(email)) = 'manager@kinetra.local') FROM classes c, users u
WHERE c.name = '${name}' AND u.email = 'e2e84.${index}@kinetra.local';`
  const review = (index: number, classRating: number, coachRating: number) => `
INSERT INTO class_reviews (class_id, member_id, coach_id, class_rating, coach_rating, comment)
SELECT c.id, u.id, c.coach_id, ${classRating}, ${coachRating}, 'Nhan xet E2E84 ${index}'
FROM classes c, users u WHERE c.name = '${OWN_CLASS}' AND u.email = 'e2e84.${index}@kinetra.local';`

  execOwnedSql([
    REMOVE,
    member(1, FLAGGED_MEMBER, `'${GOAL}'`, `'${INJURY}'`, true),
    member(2, PLAIN_MEMBER, 'NULL', 'NULL', false),
    member(3, PENDING_MEMBER, 'NULL', 'NULL', false),
    klass(OWN_CLASS, minh),
    klass(SUB_TODAY_CLASS, hoa),
    klass(SUB_LATER_CLASS, hoa),
    // 00:30 Vietnam time is still the previous day in UTC.
    session(OWN_CLASS, 1, vn('2032-03-08 00:30'), vn('2032-03-08 01:30'), minh, false),
    // Someone else teaches this one, so it is not part of the owner's teaching schedule.
    session(OWN_CLASS, 2, vn('2032-03-10 07:00'), vn('2032-03-10 08:00'), hoa, true),
    session(OWN_CLASS, 3, vn('2032-03-12 07:00'), vn('2032-03-12 08:00'), minh, false, 'CANCELLED'),
    session(OWN_CLASS, 4, vn('2032-04-01 07:00'), vn('2032-04-01 08:00'), minh, false),
    session(SUB_LATER_CLASS, 1, vn('2032-03-09 09:00'), vn('2032-03-09 10:00'), minh, true),
    session(SUB_TODAY_CLASS, 1, vnToday('5 hours'), vnToday('5 hours 30 minutes'), minh, true),
    ...[OWN_CLASS, SUB_TODAY_CLASS, SUB_LATER_CLASS].flatMap((name) => [
      enroll(name, 1, 'ENROLLED'),
      enroll(name, 2, 'ENROLLED'),
      enroll(name, 3, 'PENDING_PAYMENT'),
    ]),
    // Coach average 4.3 and class average 4.7: values no seeded review produces.
    review(1, 5, 5),
    review(2, 5, 4),
    review(3, 4, 4),
  ].join('\n'))

  const raw = execOwnedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT json_build_object(
  'ownClass', (SELECT id FROM classes WHERE name = '${OWN_CLASS}'),
  'subTodayClass', (SELECT id FROM classes WHERE name = '${SUB_TODAY_CLASS}'),
  'subLaterClass', (SELECT id FROM classes WHERE name = '${SUB_LATER_CLASS}'),
  'flaggedMember', (SELECT id FROM users WHERE email = 'e2e84.1@kinetra.local'),
  'ownFirstSession', (SELECT s.id FROM sessions s JOIN classes c ON c.id = s.class_id WHERE c.name = '${OWN_CLASS}' AND s.seq_no = 1),
  'subTodaySession', (SELECT s.id FROM sessions s JOIN classes c ON c.id = s.class_id WHERE c.name = '${SUB_TODAY_CLASS}' AND s.seq_no = 1)
);
`)
  return JSON.parse(raw.trim()) as CoachScheduleIds
}

interface MatrixRow {
  id: number
  code: string
  parentId: number | null
  roles: Record<string, { enabled: boolean } | undefined>
}

/** Turns Coach permissions (and their dependants) off through the Manager API, then restores them. */
export async function withoutCoachPermissions(
  request: APIRequestContext,
  codes: string[],
  run: () => Promise<void>,
): Promise<void> {
  const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
  const headers = { Authorization: `Bearer ${token}` }
  const matrix = (await (await request.get(`${E2E_API_BASE_URL}/api/permissions/matrix`, { headers })).json()) as MatrixRow[]
  const original = matrix.filter((row) => row.roles.COACH?.enabled).map((row) => row.code)
  const off = new Set(codes)
  for (let pass = 0; pass < 3; pass += 1) {
    for (const row of matrix) {
      const parent = matrix.find((candidate) => candidate.id === row.parentId)
      if (parent && off.has(parent.code)) off.add(row.code)
    }
  }
  const save = async (enabledPermissionCodes: string[]) => {
    const response = await request.put(`${E2E_API_BASE_URL}/api/permissions/roles/COACH`, {
      headers,
      data: { enabledPermissionCodes },
    })
    expect(response.ok(), `permission update failed with HTTP ${response.status()}`).toBeTruthy()
  }
  await save(original.filter((code) => !off.has(code)))
  try {
    await run()
  } finally {
    await save(original)
  }
}
