import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assessRunWindow, dayChanged, DEFAULT_BUDGET_MINUTES, parseBudgetMinutes, vnClock } from './day-boundary.mjs'

// Vietnam is UTC+7 without daylight saving: 2026-12-13T10:00:00Z is 17:00 on the 13th, 17:00Z is 00:00 on the 14th.
const at = (vn) => new Date(`2026-12-13T${vn}+07:00`)

describe('Vietnam day window', () => {
  it('reads the Vietnam clock across the UTC midnight and the Vietnam midnight', () => {
    assert.deepEqual(vnClock(new Date('2026-12-13T16:59:59Z')), { date: '2026-12-13', secondsOfDay: 86399 })
    assert.deepEqual(vnClock(new Date('2026-12-13T17:00:00Z')), { date: '2026-12-14', secondsOfDay: 0 })
    assert.deepEqual(vnClock(new Date('2026-12-13T00:00:00Z')), { date: '2026-12-13', secondsOfDay: 7 * 3600 })
  })

  it('accepts the middle of the day', () => {
    const r = assessRunWindow(at('10:00:00'))
    assert.equal(r.ok, true)
  })

  it('refuses before the fixture lessons have started (03:05), and accepts from that second', () => {
    for (const t of ['00:00:00', '00:00:01', '02:59:59', '03:04:59']) {
      const r = assessRunWindow(at(t))
      assert.equal(r.ok, false, t)
      assert.equal(r.reason, 'too-early')
      assert.match(r.message, /from 03:05/)
    }
    assert.equal(assessRunWindow(at('03:05:00')).ok, true)
  })

  it('refuses when fewer minutes than the budget remain before the 23:59 cutoff', () => {
    assert.equal(assessRunWindow(at('22:59:00')).ok, true) // 60 minutes remain: exactly the budget
    const late = assessRunWindow(at('22:59:01'))
    assert.equal(late.ok, false)
    assert.equal(late.reason, 'too-late')
    assert.match(late.message, /59 minutes remain.*fewer than the 60 minutes/)
    for (const t of ['23:30:00', '23:47:00', '23:58:59', '23:59:00', '23:59:59']) assert.equal(assessRunWindow(at(t)).ok, false, t)
  })

  it('a longer budget moves the closing time earlier', () => {
    assert.equal(assessRunWindow(at('21:59:00'), 120).ok, true)
    assert.equal(assessRunWindow(at('22:00:00'), 120).ok, false)
  })

  it('the default budget covers the 36 minutes the whole suite took', () => {
    assert.ok(DEFAULT_BUDGET_MINUTES >= 36)
  })

  it('parses the budget strictly', () => {
    assert.equal(parseBudgetMinutes(undefined), DEFAULT_BUDGET_MINUTES)
    assert.equal(parseBudgetMinutes('90'), 90)
    for (const bad of ['0', '9', '241', '12.5', 'abc', '-30']) assert.throws(() => parseBudgetMinutes(bad), /SCMS_E2E_RUN_BUDGET_MINUTES/, bad)
  })
})

describe('the date changing while a run is in progress', () => {
  it('detects the Vietnam midnight, not the UTC midnight', () => {
    const start = vnClock(at('22:30:00')).date
    assert.equal(dayChanged(start, new Date('2026-12-13T16:59:59Z')), false) // 23:59:59 in Vietnam
    assert.equal(dayChanged(start, new Date('2026-12-13T17:00:00Z')), true) // 00:00:00 on the 14th
    assert.equal(dayChanged(start, new Date('2026-12-13T00:00:00Z')), false) // UTC midnight is 07:00 in Vietnam: same day
  })
})
