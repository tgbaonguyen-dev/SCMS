import type { AffectedSessionDto, SessionAction } from '../types/closure.types'
import { splitIsoToVnDateTime } from '../api/closureApi'
import { NO_CHECKS, openingHoursError, type PlanChecks } from './closureChecks'

export type ClosureKind = 'room' | 'holiday'

export function planErrors(
  sessions: AffectedSessionDto[],
  actions: SessionAction[],
  kind: ClosureKind,
  checks: PlanChecks = NO_CHECKS,
): string[] {
  const now = Date.now()
  const rows = sessions.map(session => actions.find(row => row.sessionId === session.sessionId))
  return sessions.map((session, index) => {
    const row = rows[index]
    if (Date.parse(session.startsAt) <= now) return 'Buổi học đã bắt đầu. Hãy kiểm tra lại lịch.'
    if (!row?.action) return 'Chọn phương án xử lý.'
    const { minHours } = checks.policy
    if (Date.parse(session.startsAt) < now + minHours * 3_600_000 && !row.isEmergency) {
      return `Buổi bắt đầu sau chưa đầy ${minHours} giờ. Hãy bật "Cho phép thay đổi sát giờ" và nhập lý do.`
    }
    const reason = row.reason.trim()
    if (!reason && (row.action === 'CANCEL' || row.isEmergency)) return 'Cần nhập lý do.'
    if (reason && (reason.length < 5 || reason.length > 500)) return 'Lý do cần từ 5 đến 500 ký tự.'
    if (row.action === 'PUSH_TO_END') return checks.pushIssues[session.sessionId] ?? ''
    if (row.action !== 'RESCHEDULE') return ''

    const start = Date.parse(row.newStartsAt)
    const end = Date.parse(row.newEndsAt)
    const minutes = (end - start) / 60000
    if (!Number.isFinite(minutes) || minutes < 30 || minutes > 240) return 'Thời lượng phải từ 30 đến 240 phút.'
    const original = (Date.parse(session.endsAt) - Date.parse(session.startsAt)) / 60000
    if (kind === 'holiday' && minutes !== original) return `Cần giữ thời lượng ban đầu là ${original} phút.`
    if (start <= now) return 'Chọn thời điểm trong tương lai.'
    if (!row.newRoomId) return 'Chọn một ô trống trên lịch để xác nhận phòng và ngày mới.'
    const from = splitIsoToVnDateTime(row.newStartsAt)
    const to = splitIsoToVnDateTime(row.newEndsAt)
    const outside = openingHoursError(checks.policy.openingHours, from.date, from.time, to.time)
    if (outside) return outside

    for (const [i, other] of rows.entries()) {
      if (index === i || other?.action !== 'RESCHEDULE' || !other.newRoomId) continue
      if (Date.parse(other.newStartsAt) >= end || Date.parse(other.newEndsAt) <= start) continue
      const target = sessions[i]
      const label = `${target.className} · Buổi ${target.seqNo}`
      if (target.classId === session.classId) return 'Trùng lịch lớp với ' + label
      if (target.coachId === session.coachId) return 'Trùng huấn luyện viên với ' + label
      if (other.newRoomId === row.newRoomId) return 'Trùng phòng với ' + label
    }
    return ''
  })
}

export function planComplete(
  sessions: AffectedSessionDto[] | null,
  actions: SessionAction[],
  kind: ClosureKind,
  checks: PlanChecks = NO_CHECKS,
): boolean {
  return sessions !== null && planErrors(sessions, actions, kind, checks).every(error => !error)
}
