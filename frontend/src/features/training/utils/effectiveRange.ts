import { formatDateVn } from '@/utils/date'

export interface EffectiveRangeInput {
  effectiveFrom: string | null | undefined
  effectiveTo: string | null | undefined
  /** Class start/end (ISO dates). Both bounds are enforced by the backend when the class dates are known. */
  classStart?: string | null
  classEnd?: string | null
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
/** DateOnly default the backend returns when a plan has no usable version. */
const BACKEND_EMPTY_DATE = '0001-01-01'

export function normalizeIsoDate(value: string | null | undefined): string {
  return (value ?? '').trim().slice(0, 10)
}

/**
 * Mirrors the backend rules of create / update / apply-AI (UC44): both dates are required, the end is not before the
 * start, and the whole range lies inside the class. Returns a Vietnamese message, or null when the range is valid.
 */
export function validateEffectiveRange(input: EffectiveRangeInput): string | null {
  const from = normalizeIsoDate(input.effectiveFrom)
  const to = normalizeIsoDate(input.effectiveTo)
  if (!ISO_DATE_RE.test(from) || from === BACKEND_EMPTY_DATE) return 'Vui lòng chọn ngày bắt đầu hiệu lực.'
  if (!ISO_DATE_RE.test(to) || to === BACKEND_EMPTY_DATE) return 'Vui lòng nhập ngày kết thúc hiệu lực của kế hoạch tập.'
  if (to < from) return 'Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.'
  const start = normalizeIsoDate(input.classStart)
  const end = normalizeIsoDate(input.classEnd)
  if ((start && from < start) || (end && to > end)) {
    const range = start && end ? ` (${formatDateVn(start)} – ${formatDateVn(end)})` : ''
    return `Ngày hiệu lực phải nằm trong thời gian của lớp${range}.`
  }
  return null
}
