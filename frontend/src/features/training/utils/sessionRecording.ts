import type { BackendSessionResultMetricDto } from '@/features/training/api/trainingApi'

/**
 * Pure rules for the C03 / R09 workspace. Limits mirror the backend validators
 * (SaveSessionResultsRequestValidator, TrainingCoreService) so errors surface before the request.
 */
export const RESULT_NOTES_MAX = 2000
export const METRIC_NAME_MAX = 150
export const METRIC_UNIT_MAX = 20
export const METRICS_PER_MEMBER_MAX = 10
export const COMPLETION_LEVEL_MIN = 1
export const COMPLETION_LEVEL_MAX = 5
const METRIC_VALUE_PATTERN = /^\d+(\.\d{1,2})?$/

export type SessionLockReason =
  | 'CANCELLED'
  | 'NOT_SCHEDULED'
  | 'NOT_STARTED'
  | 'NOT_OWNED'
  | 'DEADLINE_PASSED'

export interface SessionLockInput {
  status: string
  startsAt: string
  /** `isEditable` returned by the attendance/results GET; null while it has not loaded. */
  isEditable: boolean | null
  /** False when a Coach views a session that another coach teaches. */
  ownedByViewer: boolean
}

/**
 * Why a session cannot be edited right now. Order matters: a cancelled or future session is
 * reported as such even though the backend also reports `isEditable = false` for them.
 */
export function getSessionLockReason(
  input: SessionLockInput,
  nowMs: number = Date.now(),
): SessionLockReason | null {
  const status = input.status.toUpperCase()
  if (status === 'CANCELLED') return 'CANCELLED'
  if (status === 'DRAFT') return 'NOT_SCHEDULED'
  const startsAtMs = new Date(input.startsAt).getTime()
  if (!Number.isNaN(startsAtMs) && startsAtMs > nowMs) return 'NOT_STARTED'
  if (!input.ownedByViewer) return 'NOT_OWNED'
  if (input.isEditable === false) return 'DEADLINE_PASSED'
  return null
}

export function describeSessionLock(reason: SessionLockReason, isManager: boolean): string {
  switch (reason) {
    case 'CANCELLED':
      return 'Buổi học đã bị hủy nên không thể điểm danh hoặc ghi kết quả.'
    case 'NOT_SCHEDULED':
      return 'Buổi học chưa được lên lịch chính thức nên chưa thể điểm danh.'
    case 'NOT_STARTED':
      return 'Chưa đến giờ học. Điểm danh và ghi kết quả được mở từ lúc buổi học bắt đầu.'
    case 'NOT_OWNED':
      return 'Buổi học này do huấn luyện viên khác phụ trách nên bạn chỉ có thể xem.'
    case 'DEADLINE_PASSED':
      return isManager
        ? 'Đã quá hạn chốt điểm danh và kết quả của buổi học. Quản lý cần nhập lý do để chỉnh sửa.'
        : 'Đã quá hạn chốt điểm danh và kết quả của buổi học. Chỉ Quản lý mới được chỉnh sửa bổ sung.'
  }
}

export interface SessionPickItem {
  id: number
  status: string
  startsAt: string
  coachId: number
}

/**
 * Default session to open: the latest session that already started, otherwise the next upcoming
 * one. Sessions taught by other coaches and cancelled sessions are skipped when possible.
 */
export function pickDefaultSessionId<T extends SessionPickItem>(
  sessions: readonly T[],
  viewerCoachId: number | undefined,
  nowMs: number = Date.now(),
): number | null {
  const usable = sessions.filter(
    (s) =>
      s.status.toUpperCase() !== 'CANCELLED' &&
      (viewerCoachId === undefined || s.coachId === viewerCoachId),
  )
  const pool = usable.length > 0 ? usable : sessions
  if (pool.length === 0) return null
  const byStart = [...pool].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const started = byStart.filter((s) => new Date(s.startsAt).getTime() <= nowMs)
  if (started.length > 0) return started[started.length - 1].id
  return byStart[0].id
}

export interface ResultDraftValidationInput {
  completionLevel: number | null
  notes: string
  metrics: BackendSessionResultMetricDto[]
}

export interface ResultDraftValidation {
  rowErrors: string[]
  /** Error message by index in the ORIGINAL metrics array. */
  metricErrors: Record<number, string>
}

function isBlankMetric(metric: BackendSessionResultMetricDto): boolean {
  return !metric.name.trim() && !metric.value.trim() && !(metric.unit ?? '').trim()
}

/** Metrics that have at least one field filled in; fully blank rows are dropped silently. */
export function sanitizeMetrics(
  metrics: BackendSessionResultMetricDto[],
): BackendSessionResultMetricDto[] {
  return metrics
    .filter((m) => !isBlankMetric(m))
    .map((m) => ({ name: m.name.trim(), value: m.value.trim(), unit: (m.unit ?? '').trim() }))
}

export function validateResultDraft(input: ResultDraftValidationInput): ResultDraftValidation {
  const rowErrors: string[] = []
  const metricErrors: Record<number, string> = {}

  if (
    input.completionLevel === null ||
    input.completionLevel < COMPLETION_LEVEL_MIN ||
    input.completionLevel > COMPLETION_LEVEL_MAX
  ) {
    rowErrors.push('Chọn mức hoàn thành từ 1 đến 5.')
  }
  if (input.notes.trim().length > RESULT_NOTES_MAX) {
    rowErrors.push(`Nhận xét tối đa ${RESULT_NOTES_MAX} ký tự.`)
  }

  const filled = input.metrics.filter((m) => !isBlankMetric(m))
  if (filled.length > METRICS_PER_MEMBER_MAX) {
    rowErrors.push(`Mỗi học viên tối đa ${METRICS_PER_MEMBER_MAX} chỉ số trong một buổi.`)
  }

  input.metrics.forEach((metric, index) => {
    if (isBlankMetric(metric)) return
    const name = metric.name.trim()
    const value = metric.value.trim()
    const unit = (metric.unit ?? '').trim()
    if (!name) metricErrors[index] = 'Nhập tên chỉ số.'
    else if (name.length > METRIC_NAME_MAX)
      metricErrors[index] = `Tên chỉ số tối đa ${METRIC_NAME_MAX} ký tự.`
    else if (!METRIC_VALUE_PATTERN.test(value))
      metricErrors[index] = 'Giá trị phải là số không âm, tối đa 2 chữ số thập phân.'
    else if (!unit) metricErrors[index] = 'Nhập đơn vị cho chỉ số.'
    else if (unit.length > METRIC_UNIT_MAX)
      metricErrors[index] = `Đơn vị tối đa ${METRIC_UNIT_MAX} ký tự.`
  })

  return { rowErrors, metricErrors }
}

export function hasResultDraftErrors(validation: ResultDraftValidation): boolean {
  return validation.rowErrors.length > 0 || Object.keys(validation.metricErrors).length > 0
}
