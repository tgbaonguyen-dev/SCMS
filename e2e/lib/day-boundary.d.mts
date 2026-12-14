export const FIXTURE_SESSIONS_END_SECONDS: number
export const EARLIEST_START_SECONDS: number
export const ATTENDANCE_CUTOFF_SECONDS: number
export const DEFAULT_BUDGET_MINUTES: number
export function vnClock(instant?: Date): { date: string; secondsOfDay: number }
export function parseBudgetMinutes(value: string | undefined): number
export function assessRunWindow(instant: Date, budgetMinutes?: number): { ok: true; remainingSeconds: number } | { ok: false; reason: 'too-early' | 'too-late'; message: string }
export function dayChanged(startDate: string, instant?: Date): boolean
