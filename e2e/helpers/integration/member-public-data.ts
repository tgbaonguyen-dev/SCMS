import type { APIRequestContext } from '@playwright/test'
import { E2E_API_BASE_URL, E2E_DEMO_PASSWORD, getApiToken } from '../auth.ts'
import { execOwnedSql } from './db.ts'

/** Member Linh: owner of every cancelled-class notice created below. */
export const LINH = { email: 'member.linh@kinetra.local', password: E2E_DEMO_PASSWORD, homePath: '/member' } as const
export const AN = { email: 'member.an@kinetra.local', password: E2E_DEMO_PASSWORD, homePath: '/member' } as const

/** Sport of the multi-page catalog fixture. The "AAA" prefix keeps it inside the first sports the landing page lists. */
export const CATALOG_SPORT = 'AAA E2E Lọc Lớp'
export const CATALOG_BASIC_COURSE = 'E2E Khóa Lọc Cơ Bản'
export const CATALOG_ADVANCED_COURSE = 'E2E Khóa Lọc Nâng Cao'
/** 11 classes of the basic course start in January 2027; this one (advanced course) starts last, far from any first page. */
export const NEEDLE_CLASS = 'E2E Lớp Kim Cương'
export const CANCELLED_SPORT = 'E2E Môn Lớp Hủy'
export const SAME_SPORT_TARGET = 'E2E Lớp Cùng Môn'
export const CHEAP_TARGET_A = 'E2E Đích Rẻ A'
export const CHEAP_TARGET_B = 'E2E Đích Rẻ B'
export const PRICEY_TARGET = 'E2E Đích Đắt'

export const PRICEY_PRICE = 1_500_000
export const CHEAP_PRICE = 300_000
/** Price of notice n (no payment is recorded, so the API reports the class price as the amount paid). */
export const noticePrice = (n: number): number => 650_000 + n * 50_000
export const noticeClassName = (n: number): string => `E2E Lớp Hủy 0${n}`

const FIXTURE_SQL = `
CREATE OR REPLACE FUNCTION pg_temp.e2e_course(p_sport text, p_course text, p_level text) RETURNS int LANGUAGE plpgsql AS $f$
DECLARE v_sport int; v_course int;
BEGIN
  SELECT id INTO v_sport FROM sports WHERE name = p_sport AND deleted_at IS NULL;
  IF v_sport IS NULL THEN
    INSERT INTO sports (name, description, status) VALUES (p_sport, 'Môn học dùng cho kiểm thử E2E', 'ACTIVE') RETURNING id INTO v_sport;
  END IF;
  INSERT INTO courses (sport_id, name, level, standard_sessions, min_capacity, learning_outcome, syllabus, suggested_price, status)
  VALUES (v_sport, p_course, p_level, 4, 1, 'Mục tiêu E2E', 'Giai đoạn 1: nội dung E2E', 500000, 'ACTIVE') RETURNING id INTO v_course;
  RETURN v_course;
END $f$;

CREATE OR REPLACE FUNCTION pg_temp.e2e_class(p_course int, p_name text, p_price bigint, p_start date, p_status text, p_reason text, p_sessions int) RETURNS int LANGUAGE plpgsql AS $f$
DECLARE v_cls int; v_mgr int; v_coach int; v_room int; k int;
BEGIN
  SELECT id INTO v_mgr FROM users WHERE lower(btrim(email)) = 'manager@kinetra.local';
  SELECT id INTO v_coach FROM users WHERE email = 'coach.minh@kinetra.local';
  SELECT id INTO v_room FROM rooms ORDER BY id LIMIT 1;
  INSERT INTO classes (course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time,
                       status, cancel_reason, cancelled_at, created_by)
  VALUES (p_course, p_name, v_coach, v_room, 20, p_price, p_start, p_start + 28, ARRAY[2]::smallint[], TIME '06:00', TIME '07:00',
          p_status, p_reason, CASE WHEN p_status = 'CANCELLED' THEN now() ELSE NULL END, v_mgr)
  RETURNING id INTO v_cls;
  FOR k IN 1..p_sessions LOOP
    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
    VALUES (v_cls, k, ((p_start + 7 * (k - 1)) + TIME '06:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
            ((p_start + 7 * (k - 1)) + TIME '07:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room, v_coach, 'SCHEDULED');
  END LOOP;
  RETURN v_cls;
END $f$;

DO $do$
DECLARE
  v_basic int; v_adv int; v_cancel_course int; v_ta int; v_tb int; v_tc int; v_cls int; v_linh int; n int;
BEGIN
  PERFORM pg_advisory_xact_lock(900090);
  IF EXISTS (SELECT 1 FROM sports WHERE name = '${CATALOG_SPORT}') THEN RETURN; END IF;

  -- P02: 12 OPEN classes of one sport over two courses, so the unfiltered list has more than one page.
  v_basic := pg_temp.e2e_course('${CATALOG_SPORT}', '${CATALOG_BASIC_COURSE}', 'BASIC');
  v_adv := pg_temp.e2e_course('${CATALOG_SPORT}', '${CATALOG_ADVANCED_COURSE}', 'ADVANCED');
  FOR n IN 1..11 LOOP
    v_cls := pg_temp.e2e_class(v_basic, 'E2E Lớp Lọc ' || lpad(n::text, 2, '0'), 500000, DATE '2027-01-04' + n, 'OPEN', NULL, 0);
  END LOOP;
  v_cls := pg_temp.e2e_class(v_adv, '${NEEDLE_CLASS}', 800000, DATE '2027-11-02', 'OPEN', NULL, 0);

  -- M10: nine cancelled classes, each with one AWAITING_CHOICE enrolment of member Linh (notice 8 is past its deadline).
  v_cancel_course := pg_temp.e2e_course('${CANCELLED_SPORT}', 'E2E Khóa Lớp Hủy', 'BASIC');
  SELECT id INTO v_linh FROM users WHERE email = 'member.linh@kinetra.local';
  FOR n IN 1..9 LOOP
    v_cls := pg_temp.e2e_class(v_cancel_course, 'E2E Lớp Hủy 0' || n, 650000 + n * 50000, DATE '2026-12-20', 'CANCELLED',
                               'Lý do hủy E2E số ' || n, 0);
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, choice_deadline, created_by)
    VALUES (v_cls, v_linh, 'AWAITING_CHOICE', now() - INTERVAL '10 days',
            CASE WHEN n = 8 THEN now() - INTERVAL '1 day' ELSE now() + INTERVAL '5 days' END, v_linh);
  END LOOP;

  -- Transfer targets with future sessions. Each target sits in its own sport (BR-9: one active class per sport and member).
  v_cls := pg_temp.e2e_class(v_cancel_course, '${SAME_SPORT_TARGET}', 400000, DATE '2027-03-16', 'OPEN', NULL, 2);
  v_ta := pg_temp.e2e_course('E2E Môn Đích A', 'E2E Khóa Đích A', 'BASIC');
  v_cls := pg_temp.e2e_class(v_ta, '${CHEAP_TARGET_A}', ${CHEAP_PRICE}, DATE '2027-04-06', 'OPEN', NULL, 2);
  v_tb := pg_temp.e2e_course('E2E Môn Đích B', 'E2E Khóa Đích B', 'BASIC');
  v_cls := pg_temp.e2e_class(v_tb, '${CHEAP_TARGET_B}', ${CHEAP_PRICE}, DATE '2027-05-04', 'OPEN', NULL, 2);
  v_tc := pg_temp.e2e_course('E2E Môn Đích C', 'E2E Khóa Đích C', 'BASIC');
  v_cls := pg_temp.e2e_class(v_tc, '${PRICEY_TARGET}', ${PRICEY_PRICE}, DATE '2027-06-01', 'OPEN', NULL, 2);
END $do$;
`

let prepared = false

/** Idempotent (guarded by a marker sport) and applied only to the runner's disposable database (execOwnedSql asserts ownership). */
export function ensureMemberPublicFixtures(): void {
  if (prepared) return
  execOwnedSql(FIXTURE_SQL)
  prepared = true
}

interface DashboardTodo {
  type: string
  referenceId: number
  className?: string | null
  sportName?: string | null
  paidAmountVnd?: number | null
  cancelledReason?: string | null
  deadline?: string | null
}

/** The real GET /api/members/me/dashboard of member Linh: the contract the cancelled-choice page must map. */
export async function linhNotices(request: APIRequestContext): Promise<DashboardTodo[]> {
  const token = await getApiToken(request, LINH.email, LINH.password)
  const res = await request.get(`${E2E_API_BASE_URL}/api/members/me/dashboard`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok()) throw new Error(`dashboard failed: HTTP ${res.status()}`)
  const body = (await res.json()) as { todoItems: DashboardTodo[] }
  return body.todoItems.filter((t) => t.type === 'CANCELLED_CLASS_CHOICE')
}

/** Enrolment id of the notice for "E2E Lớp Hủy 0n" (the id used by the notice route and by the choice endpoint). */
export async function noticeId(request: APIRequestContext, n: number): Promise<number> {
  const found = (await linhNotices(request)).find((t) => t.className === noticeClassName(n))
  if (!found) throw new Error(`Notice ${noticeClassName(n)} is not awaiting a choice (already handled in this run?)`)
  return found.referenceId
}

/** POST the choice straight to the API, to prove what the backend does with a duplicate. */
export async function postChoice(
  request: APIRequestContext,
  enrollmentId: number,
  body: { choice: 'REFUND' | 'TRANSFER'; targetClassId?: number },
) {
  const token = await getApiToken(request, LINH.email, LINH.password)
  return request.post(`${E2E_API_BASE_URL}/api/enrollments/${enrollmentId}/cancelled-class-choice`, {
    headers: { Authorization: `Bearer ${token}` },
    data: body,
  })
}

/** Class id by exact name, read from the owned database (the public API lists classes only by page). */
export function classIdByName(name: string): number {
  if (!/^[0-9A-Za-zÀ-ỹ ]+$/.test(name)) throw new Error(`Refusing unusual class name ${name}`)
  const raw = execOwnedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT id FROM classes WHERE name = '${name}' AND deleted_at IS NULL;
`).trim()
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) throw new Error(`Class ${name} not found (got "${raw}")`)
  return id
}

/** Course id by exact name (option values of the Base UI Select are not exposed in the DOM). */
export function courseIdByName(name: string): number {
  if (!/^[0-9A-Za-zÀ-ỹ ]+$/.test(name)) throw new Error(`Refusing unusual course name ${name}`)
  const raw = execOwnedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT id FROM courses WHERE name = '${name}' AND deleted_at IS NULL;
`).trim()
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) throw new Error(`Course ${name} not found (got "${raw}")`)
  return id
}

interface DashboardOrder {
  orderId: number
  orderCode: string
  orderType: string
}

/** Pending orders in the real dashboard of member Linh. */
export async function linhPendingOrders(request: APIRequestContext): Promise<DashboardOrder[]> {
  const token = await getApiToken(request, LINH.email, LINH.password)
  const res = await request.get(`${E2E_API_BASE_URL}/api/members/me/dashboard`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok()) throw new Error(`dashboard failed: HTTP ${res.status()}`)
  return ((await res.json()) as { pendingOrders: DashboardOrder[] }).pendingOrders ?? []
}

/** Cancels a pending order of Linh through the real API (hygiene: a pending difference order locks her other notices). */
export async function cancelLinhOrder(request: APIRequestContext, orderId: number): Promise<void> {
  const token = await getApiToken(request, LINH.email, LINH.password)
  await request.post(`${E2E_API_BASE_URL}/api/orders/${orderId}/cancel`, { headers: { Authorization: `Bearer ${token}` } })
}
