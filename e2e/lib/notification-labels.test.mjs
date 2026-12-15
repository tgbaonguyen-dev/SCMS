/**
 * Every notification EventType the backend writes has a Vietnamese label, and the lookup keeps its fallbacks.
 * Runs without a browser, a database or a backend: `npm run test:infra`.
 *
 * The frontend file is imported as-is (it has no imports, so Node strips the types). The backend is only read as text:
 * - NOTIFICATION_EVENT_TYPES is the inventory of every EventType value written by a producer in backend/src
 *   (direct `EventType = "X"` literals plus the literals passed to the session and closure notification helpers);
 * - the scan below fails when a new direct `EventType = "X"` literal appears that is not in that list, so the list
 *   (and the label map) cannot silently fall behind the backend.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { formatNotificationEventTypeVn } from '../../frontend/src/utils/enumLabels.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const NOTIFICATION_EVENT_TYPES = [
  'AI_RECOMMENDATION_DONE',
  'AI_RECOMMENDATION_FAILED',
  'CLASS_CANCELLED',
  'CLASS_COACH_CHANGED',
  'COACH_HOMEWORK',
  'COACH_MESSAGE',
  'FREE_CLASS_ENROLLED',
  'MEMBERSHIP_DAYS_ADJUSTED',
  'PAYMENT_REVIEW',
  'PAYMENT_SUCCESS',
  'PROGRESS_NOTE_CREATED',
  'SESSION_CANCELLED',
  'SESSION_RESCHEDULED',
  'SESSION_SUBSTITUTE_COACH',
  'TICKET_CREATED',
  'TICKET_REPLIED',
  'TICKET_UPDATED',
  'TRAINING_PLAN_CREATED',
  'TRAINING_PLAN_UPDATED',
]

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (['bin', 'obj', 'Migrations', 'node_modules'].includes(name)) return []
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

describe('notification EventType labels', () => {
  it('labels every EventType the backend writes in Vietnamese (no fallback)', () => {
    const fallback = formatNotificationEventTypeVn('NOT_A_REAL_EVENT')
    for (const code of NOTIFICATION_EVENT_TYPES) {
      const label = formatNotificationEventTypeVn(code)
      assert.notEqual(label, fallback, `${code} has no label`)
      assert.match(label, /\p{L}/u, `${code} label is empty`)
      assert.ok(!/[A-Z]{3,}_[A-Z]{2,}/.test(label), `${code} label shows a database code: ${label}`)
    }
  })

  it('keeps the unknown-value fallback and is case and space tolerant', () => {
    assert.equal(formatNotificationEventTypeVn('SOMETHING_NEW'), 'Thông báo')
    assert.equal(formatNotificationEventTypeVn(undefined), 'Thông báo')
    assert.equal(formatNotificationEventTypeVn(null), 'Thông báo')
    assert.equal(formatNotificationEventTypeVn('  payment_success '), 'Thanh toán thành công')
  })

  it('keeps the labels that existed before', () => {
    const kept = {
      PAYMENT_SUCCESS: 'Thanh toán thành công',
      CLASS_CANCELLED: 'Lớp bị hủy',
      SESSION_CANCELLED: 'Buổi học bị hủy',
      COACH_MESSAGE: 'Tin nhắn từ HLV',
      TICKET_CREATED: 'Phiếu hỗ trợ mới',
      TICKET_REPLIED: 'Phản hồi hỗ trợ',
      SUBSTITUTE_COACH: 'Đổi HLV dạy thay',
      HOMEWORK_ASSIGNED: 'Bài tập về nhà',
      SYSTEM: 'Hệ thống',
    }
    for (const [code, label] of Object.entries(kept)) assert.equal(formatNotificationEventTypeVn(code), label)
  })

  it('SCAN: every direct EventType literal in backend/src is in the inventory', () => {
    const found = new Set()
    for (const file of walk(join(ROOT, 'backend', 'src')).filter((f) => f.endsWith('.cs'))) {
      for (const match of readFileSync(file, 'utf8').matchAll(/EventType\s*=\s*"([A-Z][A-Z0-9_]+)"/g)) found.add(match[1])
    }
    assert.ok(found.size >= 10, 'the scan found too few producers; the pattern is stale')
    const missing = [...found].filter((code) => !NOTIFICATION_EVENT_TYPES.includes(code))
    assert.deepEqual(missing, [], `new backend EventType values need a label and an entry in NOTIFICATION_EVENT_TYPES: ${missing.join(', ')}`)
  })
})
