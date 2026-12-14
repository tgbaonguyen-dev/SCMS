/**
 * The integration fixtures are anchored to the Vietnam calendar day: sessions #1-#3 are lessons of TODAY between 00:00 and
 * 03:00 (so they have started), and attendance can be recorded only until the 23:59 cutoff of that day. A run is
 * therefore valid only when it starts after the last of those lessons has begun and finishes before the cutoff.
 *
 * Instead of waiting for midnight (an unbounded sleep that also makes a suite wait idle), the runner refuses to start
 * outside the window with the time to retry, and marks a run INVALID when the Vietnam date changed while it was running.
 */
export const FIXTURE_SESSIONS_END_SECONDS = 3 * 3600 // session #3 ends at 03:00; its start (02:00) is what must have passed
export const READY_MARGIN_SECONDS = 5 * 60
export const EARLIEST_START_SECONDS = FIXTURE_SESSIONS_END_SECONDS + READY_MARGIN_SECONDS // 03:05
export const ATTENDANCE_CUTOFF_SECONDS = 23 * 3600 + 59 * 60 // default cutoff 23:59
export const DEFAULT_BUDGET_MINUTES = 60 // the whole suite took about 36 minutes
const MIN_BUDGET_MINUTES = 10
const MAX_BUDGET_MINUTES = 240

/** Vietnam wall clock of an instant: { date: 'YYYY-MM-DD', secondsOfDay }. Vietnam has no daylight saving time. */
export function vnClock(instant = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(instant).map((p) => [p.type, p.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    secondsOfDay: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second),
  }
}

const hhmm = (seconds) => `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}`

/** Reads SCMS_E2E_RUN_BUDGET_MINUTES; anything outside 10..240 or not a whole number is an error, never silently ignored. */
export function parseBudgetMinutes(value) {
  if (value === undefined || value === '') return DEFAULT_BUDGET_MINUTES
  const minutes = Number(value)
  if (!Number.isInteger(minutes) || minutes < MIN_BUDGET_MINUTES || minutes > MAX_BUDGET_MINUTES) {
    throw new Error(`SCMS_E2E_RUN_BUDGET_MINUTES must be a whole number from ${MIN_BUDGET_MINUTES} to ${MAX_BUDGET_MINUTES} (got "${value}").`)
  }
  return minutes
}

/**
 * May a run that needs `budgetMinutes` start now?
 * @returns {{ ok: true, remainingSeconds: number } | { ok: false, reason: 'too-early' | 'too-late', message: string }}
 */
export function assessRunWindow(instant, budgetMinutes = DEFAULT_BUDGET_MINUTES) {
  const { secondsOfDay: now } = vnClock(instant)
  if (now < EARLIEST_START_SECONDS) {
    return {
      ok: false,
      reason: 'too-early',
      message: `It is ${hhmm(now)} in Vietnam. The fixture sessions of today run from 00:00 to 03:00, so the suite can start only from ${hhmm(EARLIEST_START_SECONDS)}. Start it later.`,
    }
  }
  const remainingSeconds = ATTENDANCE_CUTOFF_SECONDS - now
  if (remainingSeconds < budgetMinutes * 60) {
    return {
      ok: false,
      reason: 'too-late',
      message:
        `It is ${hhmm(now)} in Vietnam: ${Math.max(0, Math.floor(remainingSeconds / 60))} minutes remain before the 23:59 attendance cutoff, ` +
        `fewer than the ${budgetMinutes} minutes this run is budgeted for (SCMS_E2E_RUN_BUDGET_MINUTES). Start it after ${hhmm(EARLIEST_START_SECONDS)} tomorrow (Vietnam time).`,
    }
  }
  return { ok: true, remainingSeconds }
}

/** True when the Vietnam date is no longer the one the run started on: attendance fixtures no longer describe "today". */
export function dayChanged(startDate, instant = new Date()) {
  return vnClock(instant).date !== startDate
}
