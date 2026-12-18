import { TimeField } from '@/components/ui/TimeField'
import { normalizeTimeInput } from '@/utils/date'
import { useCallback, useState, type ReactNode } from 'react'
import { CalendarClock, CheckCircle2, DoorOpen, UserRound, Users } from 'lucide-react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { ListRowsSkeleton } from '@/components/ui/Skeleton'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { ApiError } from '@/lib/http/httpClient'
import { useToast } from '@/hooks/useToast'
import { formatDateVn, formatTimeVn, todayIsoVn } from '@/utils/date'
import {
  cancelAffectedSession,
  getHolidayClosureAffectedSessions,
  getRoomClosureAffectedSessions,
  pushHolidaySessionToEnd,
  rescheduleAffectedSession,
  splitIsoToVnDateTime,
  vnDateTimeToIso,
} from '../api/closureApi'
import type { RoomListItemDto } from '../types/catalog.types'
import type { AffectedSessionDto } from '../types/closure.types'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'
import { Checkbox } from '@/components/ui/Checkbox'

type ResolutionMode = 'push' | 'reschedule' | 'cancel'

interface AffectedSessionsDialogProps {
  kind: 'room' | 'holiday'
  closureId: number
  title: string
  /** Short sentence under the title; used when there is no richer `summary`. */
  subtitle?: string
  /** Details of the closure itself, shown above the affected sessions. */
  summary?: ReactNode
  /** False shows only `summary`, for a closure that has no sessions left to resolve. */
  queue?: boolean
  closedRoomId?: number
  rooms: readonly RoomListItemDto[]
  onClose: () => void
  onResolved: () => void
}

export function AffectedSessionsDialog({
  kind,
  closureId,
  title,
  subtitle,
  summary,
  queue = true,
  closedRoomId,
  rooms,
  onClose,
  onResolved,
}: AffectedSessionsDialogProps) {
  const { showToast } = useToast()
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null)
  const [mode, setMode] = useState<ResolutionMode>(kind === 'holiday' ? 'push' : 'reschedule')

  // Form state for active session resolution
  const [newDate, setNewDate] = useState('')
  const [newStartTime, setNewStartTime] = useState('08:00')
  const [newEndTime, setNewEndTime] = useState('09:30')
  const [newRoomId, setNewRoomId] = useState('')
  const [isEmergency, setIsEmergency] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [actionError, setActionError] = useState('')

  const fetchQueue = useCallback(
    (signal: AbortSignal) => {
      if (!queue) return Promise.resolve({ affectedSessions: [] as AffectedSessionDto[] })
      return kind === 'room'
        ? getRoomClosureAffectedSessions(closureId, signal)
        : getHolidayClosureAffectedSessions(closureId, signal)
    },
    [closureId, kind, queue],
  )
  const queueQuery = useManagementQuery(fetchQueue, { auxiliary: true })
  const sessions: AffectedSessionDto[] =
    queueQuery.resource.status === 'ready' ? (queueQuery.resource.data.affectedSessions ?? []) : []
  const loading = queueQuery.resource.status === 'loading'
  const loadError = queueQuery.resource.status === 'error' ? queueQuery.resource.message : ''

  const activeRooms = rooms.filter((r) => r.status === 'ACTIVE')

  const openResolver = (session: AffectedSessionDto, nextMode: ResolutionMode) => {
    const startParts = splitIsoToVnDateTime(session.startsAt)
    const endParts = splitIsoToVnDateTime(session.endsAt)
    setActiveSessionId(session.sessionId)
    setMode(nextMode)
    setNewDate(startParts.date || todayIsoVn())
    setNewStartTime(startParts.time)
    setNewEndTime(endParts.time)
    const fallbackRoom =
      activeRooms.find((r) => r.id !== closedRoomId)?.id ?? session.roomId
    setNewRoomId(String(kind === 'room' && session.roomId === closedRoomId ? fallbackRoom : session.roomId))
    setIsEmergency(false)
    setReason('')
    setActionError('')
  }

  const handleConfirmAction = async (session: AffectedSessionDto) => {
    if (submitting) return
    setActionError('')
    const trimmedReason = reason.trim()

    const starts = normalizeTimeInput(newStartTime)
    const ends = normalizeTimeInput(newEndTime)
    if (mode === 'reschedule') {
      if (!newDate || !starts || !ends) {
        setActionError('Vui lòng chọn đầy đủ ngày, giờ bắt đầu và giờ kết thúc.')
        return
      }
      if (ends <= starts) {
        setActionError('Giờ kết thúc phải sau giờ bắt đầu.')
        return
      }
      if (!newRoomId) {
        setActionError('Vui lòng chọn phòng tập mới.')
        return
      }
      if (isEmergency && !trimmedReason) {
        setActionError('Vui lòng nhập lý do đổi lịch / đổi phòng.')
        return
      }
      if (trimmedReason && (trimmedReason.length < 5 || trimmedReason.length > 500)) {
        setActionError('Lý do phải từ 5 đến 500 ký tự.')
        return
      }
    } else if (mode === 'cancel') {
      if (!trimmedReason) {
        setActionError('Vui lòng nhập lý do hủy buổi học.')
        return
      }
      if (trimmedReason.length < 5 || trimmedReason.length > 500) {
        setActionError('Lý do phải từ 5 đến 500 ký tự.')
        return
      }
    } else if (mode === 'push') {
      if (isEmergency && !trimmedReason) {
        setActionError('Thay đổi sát giờ bắt buộc nhập lý do.')
        return
      }
      if (trimmedReason && (trimmedReason.length < 5 || trimmedReason.length > 500)) {
        setActionError('Lý do phải từ 5 đến 500 ký tự.')
        return
      }
    }

    setSubmitting(true)
    try {
      if (mode === 'push') {
        await pushHolidaySessionToEnd(closureId, session.sessionId, {
          isEmergency,
          reason: trimmedReason || null,
        })
        showToast({
          variant: 'success',
          title: `Đã dời buổi #${session.seqNo} xuống cuối khóa`,
        })
      } else if (mode === 'reschedule' && starts && ends) {
        await rescheduleAffectedSession(session.sessionId, {
          newStartsAt: vnDateTimeToIso(newDate, starts),
          newEndsAt: vnDateTimeToIso(newDate, ends),
          newRoomId: Number(newRoomId),
          isEmergency,
          reason: trimmedReason,
        })
        showToast({
          variant: 'success',
          title: `Đã cập nhật lịch buổi #${session.seqNo}`,
        })
      } else {
        await cancelAffectedSession(session.sessionId, {
          isEmergency,
          reason: trimmedReason,
        })
        showToast({
          variant: 'success',
          title: `Đã hủy buổi #${session.seqNo}`,
        })
      }
      setActiveSessionId(null)
      queueQuery.retry()
      onResolved()
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Không thể xử lý buổi học này. Vui lòng thử lại.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ManagementDialog size="wide" title={title} onClose={() => { if (!submitting) onClose() }}>
      <div className="flex flex-col gap-4">
        {summary ?? (subtitle && <p className="text-sm text-text-secondary">{subtitle}</p>)}

        {queue && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              Buổi học bị ảnh hưởng
              {!loading && !loadError && (
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${sessions.length ? 'bg-status-warning/15 text-status-warning' : 'bg-bg-elevated text-text-muted'}`}>
                  {sessions.length}
                </span>
              )}
            </h3>
            {sessions.length > 0 && (
              <p className="text-xs text-text-muted">
                {kind === 'room' ? 'Chuyển phòng, đổi giờ hoặc hủy từng buổi trùng lịch.' : 'Dời xuống cuối khóa, dời sang ngày khác hoặc hủy từng buổi trùng lịch.'}
              </p>
            )}
          </div>
        )}

        {loadError && (
          <InlineBanner
            variant="error"
            title="Không tải được hàng đợi buổi bị ảnh hưởng"
            description={loadError}
            actionLabel="Thử lại"
            onAction={queueQuery.retry}
          />
        )}

        {!queue ? null : loading ? (
          <ListRowsSkeleton rows={3} label="Đang tải danh sách buổi học bị ảnh hưởng…" />
        ) : sessions.length === 0 ? (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-status-success/40 bg-status-success/10 px-3 py-3 text-sm">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" aria-hidden="true" />
            <div>
              <p className="font-semibold text-text-primary">Không còn buổi học nào cần xử lý</p>
              <p className="mt-0.5 text-text-secondary">Không có buổi học nào trùng lịch với khoảng thời gian này, hoặc các buổi trùng đã được dời hoặc hủy xong.</p>
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {sessions.map((session) => {
              const isOpen = activeSessionId === session.sessionId
              return (
                <li
                  key={session.sessionId}
                  className="flex flex-col gap-3 rounded-[6px] border border-border-default bg-bg-elevated p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <p className="break-words font-semibold text-text-primary">
                        {session.className}
                        <span className="ml-2 rounded-full bg-bg-card px-2 py-0.5 align-middle text-xs font-medium text-text-secondary">Buổi #{session.seqNo}</span>
                      </p>
                      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
                        <li className="flex items-center gap-1.5 tabular-nums">
                          <CalendarClock className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                          {formatDateVn(session.startsAt)} · {formatTimeVn(session.startsAt)}–{formatTimeVn(session.endsAt)}
                        </li>
                        <li className="flex items-center gap-1.5">
                          <DoorOpen className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />{session.roomName}
                        </li>
                        <li className="flex items-center gap-1.5">
                          <UserRound className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />HLV {session.coachName}
                        </li>
                        <li className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />{session.enrolledCount} học viên
                        </li>
                      </ul>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {kind === 'holiday' && (
                        <Button
                          variant="primary"
                          disabled={submitting}
                          onClick={() => openResolver(session, 'push')}
                        >
                          Dời xuống cuối khóa
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        disabled={submitting}
                        onClick={() => openResolver(session, 'reschedule')}
                      >
                        {kind === 'room' ? 'Đổi phòng / đổi giờ' : 'Dời ngày / đổi phòng'}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={submitting}
                        onClick={() => openResolver(session, 'cancel')}
                      >
                        Hủy buổi
                      </Button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="flex flex-col gap-3 rounded-[4px] border border-border-strong bg-bg-surface p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-[0.4px] text-brand-orange">
                        {mode === 'push'
                          ? 'Dời buổi xuống cuối khóa học'
                          : mode === 'reschedule'
                            ? 'Chuyển phòng / dời lịch buổi học'
                            : 'Hủy buổi học bị ảnh hưởng'}
                      </p>

                      {mode === 'reschedule' && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <label className="flex flex-col gap-1 text-xs text-text-secondary">
                            <span>Ngày mới <span className="text-brand-orange">*</span></span>
                            <DatePicker
 
 value={newDate}
 min={todayIsoVn()}
 onChange={(e) => setNewDate(e.target.value)}
 className={managementControl}
 />
                          </label>
                          <label className="flex flex-col gap-1 text-xs text-text-secondary">
                            <span>Phòng tập <span className="text-brand-orange">*</span></span>
                            <Select
                              value={newRoomId}
                              onChange={(e) => setNewRoomId(e.target.value)}
                              className={managementControl}
                            >
                              <option value="">Chọn phòng</option>
                              {activeRooms.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name} (sức chứa {r.capacity})
                                </option>
                              ))}
                            </Select>
                          </label>
                          <TimeField label="Giờ bắt đầu" required value={newStartTime} onValueChange={setNewStartTime} />
                          <TimeField label="Giờ kết thúc" required value={newEndTime} onValueChange={setNewEndTime} />
                        </div>
                      )}

                      <label className="flex items-center gap-2 text-xs text-text-secondary">
                        <Checkbox
 
 checked={isEmergency}
 onChange={(e) => setIsEmergency(e.target.checked)}
 className="size-4 accent-brand-orange"
 />
                        <span>Cho phép thay đổi sát giờ</span>
                      </label>

                      <label className="flex flex-col gap-1 text-xs text-text-secondary">
                        <span>
                          Lý do{' '}
                          {mode === 'cancel' || isEmergency ? (
                            <span className="text-brand-orange">*</span>
                          ) : (
                            '(tùy chọn)'
                          )}
                        </span>
                        <input
                          type="text"
                          value={reason}
                          maxLength={500}
                          placeholder="Ví dụ: Phòng bảo trì điều hòa, dời lịch theo ngày nghỉ lễ…"
                          onChange={(e) => setReason(e.target.value)}
                          className={managementControl}
                        />
                      </label>

                      {actionError && (
                        <p role="alert" className="text-xs text-status-danger">
                          {actionError}
                        </p>
                      )}

                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="ghost"
                          disabled={submitting}
                          onClick={() => setActiveSessionId(null)}
                        >
                          Đóng
                        </Button>
                        <Button
                          variant="primary"
                          isLoading={submitting}
                          loadingText="Đang xử lý…"
                          onClick={() => void handleConfirmAction(session)}
                        >
                          Xác nhận xử lý
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <div className="flex justify-end border-t border-border-default pt-3">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </ManagementDialog>
  )
}
