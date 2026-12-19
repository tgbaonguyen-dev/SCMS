import type { StatusDotTone } from '@/components/domain/StatusDot'
import { statusTone } from '@/features/scheduling/utils/classSchedule'
import { SESSION_STATUS_META } from '@/utils/enumLabels'

const TONE_COLOR: Record<StatusDotTone, string> = {
  success: 'var(--color-status-success)',
  info: 'var(--color-status-info)',
  warning: 'var(--color-status-warning)',
  danger: 'var(--color-status-danger)',
  orange: 'var(--color-brand-orange)',
  muted: 'var(--color-text-muted)',
}

/** Colour of a status tone: the same value the status label uses, so a card and its label always match. */
export const toneColor = (tone: StatusDotTone): string => TONE_COLOR[tone]

/** The one colour of a session on every calendar: it follows the session status and nothing else (not the sport). */
export function sessionColor(rawStatus?: string | null): string {
  const meta = SESSION_STATUS_META[(rawStatus ?? '').toUpperCase()]
  return TONE_COLOR[meta ? statusTone(meta) : 'muted']
}

/** Colour of a read-only block that takes a room out of use (a room closure). */
export const BLOCKED_COLOR = TONE_COLOR.danger
