import { expect, test } from '@playwright/test'
import {
  addDaysIso,
  formatDateTimeVn,
  formatDateVn,
  formatTimeVn,
  todayIso,
  VIETNAM_TIME_ZONE,
} from '../../../frontend/src/utils/date.ts'

/**
 * Pure tests of the shared Vietnam-business-date helpers (no browser, no backend). The process
 * time zone is switched per case to prove the results do not depend on where the browser runs.
 *
 * `todayIso()` is called WITHOUT arguments (the signature used by the other contributors' code); "now" is
 * controlled by replacing the global Date, so the test stays valid whatever optional parameters the helper has.
 */
const ZONES = ['Asia/Ho_Chi_Minh', 'UTC', 'Pacific/Auckland', 'America/Los_Angeles'] as const

function withNow<T>(iso: string, run: () => T): T {
  const RealDate = Date
  const fixed = new RealDate(iso).getTime()
  class FakeDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(fixed)
      else super(...(args as [string | number | Date]))
    }
    static override now() {
      return fixed
    }
  }
  globalThis.Date = FakeDate as unknown as DateConstructor
  try {
    return run()
  } finally {
    globalThis.Date = RealDate
  }
}

/** Independent oracle: Vietnam has no DST and is a fixed UTC+7, so shift the instant and read the UTC fields. */
function oracleDateTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}

for (const zone of ZONES) {
  test.describe(`Vietnam business dates with the process time zone set to ${zone}`, () => {
    let previous: string | undefined
    test.beforeEach(() => {
      previous = process.env.TZ
      process.env.TZ = zone
    })
    test.afterEach(() => {
      if (previous === undefined) delete process.env.TZ
      else process.env.TZ = previous
    })

    test('today follows the Vietnam calendar, including the cases where the local date differs', () => {
      expect(withNow('2026-12-07T13:00:00Z', () => todayIso())).toBe('2026-12-07') // 20:00 in Vietnam
      expect(withNow('2026-12-06T19:00:00Z', () => todayIso())).toBe('2026-12-07') // 02:00 on the 7th
      expect(withNow('2026-12-07T16:59:59Z', () => todayIso())).toBe('2026-12-07') // 23:59:59
      expect(withNow('2026-12-07T17:00:00Z', () => todayIso())).toBe('2026-12-08') // 00:00:00 next day
      if (zone === 'Pacific/Auckland') {
        // The old browser-local logic would have answered the 8th here.
        expect(new Date('2026-12-07T13:00:00Z').getDate()).toBe(8)
      }
      if (zone === 'UTC' || zone === 'America/Los_Angeles') {
        expect(new Date('2026-12-06T19:00:00Z').getDate()).toBe(6)
      }
    })

    test('display formats are Vietnamese, without seconds, and time-zone independent', () => {
      expect(VIETNAM_TIME_ZONE).toBe('Asia/Ho_Chi_Minh')
      expect(formatDateVn('2026-12-07')).toBe('07/12/2026') // calendar date: never shifted
      expect(formatDateVn('2026-12-07T20:00:00Z')).toBe('08/12/2026') // 03:00 on the 8th in Vietnam
      expect(formatDateTimeVn('2026-12-07T13:00:00Z')).toBe('07/12/2026 20:00')
      expect(formatDateTimeVn('2026-12-06T19:00:00Z')).toBe('07/12/2026 02:00')
      expect(formatDateTimeVn('2026-12-31T17:30:45Z')).toBe('01/01/2027 00:30')
      expect(formatTimeVn('2026-12-07T13:05:59Z')).toBe('20:05')
      for (const iso of ['2026-12-07T13:00:00Z', '2026-06-30T16:59:00Z', '2026-12-31T23:59:59Z', '2027-03-28T01:30:00Z']) {
        expect(formatDateTimeVn(iso)).toBe(oracleDateTime(iso))
      }
      expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01')
      expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28')
    })

    test('missing values render as an em dash instead of throwing or showing "Invalid Date"', () => {
      for (const empty of [null, undefined, '']) {
        expect(formatDateVn(empty)).toBe('—')
        expect(formatDateTimeVn(empty)).toBe('—')
        expect(formatTimeVn(empty)).toBe('—')
      }
    })
  })
}
