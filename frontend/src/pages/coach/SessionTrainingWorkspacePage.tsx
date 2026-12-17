import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, ListFilter, MapPin } from 'lucide-react'
import { motion } from 'motion/react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { DetailPanelSkeleton, TableCardSkeleton } from '@/components/ui/Skeleton'
import { ROUTES } from '@/config/routes'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import { WeekCalendar, type CalendarEntry } from '@/features/scheduling/components/WeekCalendar'
import { BLOCKED_THEME } from '@/features/scheduling/utils/calendarEntries'
import { getSportTheme } from '@/features/scheduling/utils/sportTheme'
import {
  getClassMessagesApi,
  getCoachReviewSummaryApi,
  getSessionAttendancesApi,
  getSessionResultsApi,
  listStaffClassesWithDetailsApi,
  saveSessionAttendancesApi,
  saveSessionResultsApi,
  type CoachReviewSummaryDto,
  type StaffClassDetailDto,
} from '@/features/training/api/staffTrainingApi'
import type {
  BackendCoachMessageDto,
  BackendSessionResultMetricDto,
} from '@/features/training/api/trainingApi'
import { SendClassMessageModal } from '@/features/training/components/SendClassMessageModal'
import {
  formatRatingVi,
  isCoachRatingAuthorized,
  RATING_UNAVAILABLE_TEXT,
} from '@/features/training/utils/coachRating'
import {
  COMPLETION_LEVEL_MAX,
  COMPLETION_LEVEL_MIN,
  describeSessionLock,
  getSessionLockReason,
  hasResultDraftErrors,
  METRIC_NAME_MAX,
  METRIC_UNIT_MAX,
  METRICS_PER_MEMBER_MAX,
  pickDefaultSessionId,
  RESULT_NOTES_MAX,
  sanitizeMetrics,
  validateResultDraft,
} from '@/features/training/utils/sessionRecording'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { resolveUploadedImageUrl } from '@/lib/uploads/imageUpload'
import {
  addDaysIso,
  formatDateTimeVn,
  formatDateVn,
  formatTimeVn,
  startOfWeekIso,
  todayIsoVn,
} from '@/utils/date'

export interface SessionTrainingWorkspacePageProps {
  initialClassId?: string
  /** Session to open first, when it belongs to the initial class. */
  initialSessionId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type SessionStepTab = 'attendance' | 'results' | 'messages'
type PickerViewMode = 'calendar' | 'quick'
type AttendanceStatusValue = 'PRESENT' | 'LATE' | 'ABSENT'

function toVnDateIso(isoInstant?: string | null): string | null {
  if (!isoInstant) return null
  const ms = Date.parse(isoInstant)
  if (Number.isNaN(ms)) return null
  return todayIsoVn(new Date(ms))
}

function toVnMinutes(dateIso: string, isoInstant?: string | null): number | null {
  if (!isoInstant) return null
  const ms = Date.parse(isoInstant)
  const dayStartMs = Date.parse(`${dateIso}T00:00:00+07:00`)
  if (Number.isNaN(ms) || Number.isNaN(dayStartMs)) return null
  return Math.min(1440, Math.max(0, (ms - dayStartMs) / 60_000))
}

interface AttendanceDraftRow {
  memberId: number
  memberName: string
  memberCode: string
  avatarUrl?: string | null
  /** null = not marked yet (the backend has no record for this member). */
  status: AttendanceStatusValue | null
}

function getMemberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'HV'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

function AttendanceMemberAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const resolved = avatarUrl?.trim() ? (resolveUploadedImageUrl(avatarUrl.trim()) ?? '') : ''
  const showImage = Boolean(resolved) && failedUrl !== resolved

  if (showImage) {
    return (
      <img
        src={resolved}
        alt=""
        onError={() => setFailedUrl(resolved)}
        className="h-9 w-9 shrink-0 rounded-full border border-white/[0.1] object-cover"
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] font-display text-[12px] font-bold tracking-wide text-text-secondary"
    >
      {getMemberInitials(name)}
    </span>
  )
}

interface ResultDraftRow {
  memberId: number
  memberName: string
  /** null = not graded yet; such rows are not sent to the backend. */
  completionLevel: number | null
  notes: string
  metrics: BackendSessionResultMetricDto[]
}

/** Results are only recorded for members who attended (PRESENT or LATE). */
function isAttended(status: AttendanceStatusValue | null): boolean {
  return status === 'PRESENT' || status === 'LATE'
}

/**
 * Rebuild result rows for attended members only, keeping unsaved drafts that the coach already
 * typed (matched by member) and falling back to what the backend stored.
 */
function buildResultRows(
  attendance: AttendanceDraftRow[],
  stored: Array<{
    memberId: number
    completionLevel?: number | null
    notes?: string | null
    metrics?: BackendSessionResultMetricDto[] | null
  }>,
  previousDrafts: ResultDraftRow[],
): ResultDraftRow[] {
  const safeAttendance = Array.isArray(attendance) ? attendance : []
  const safeStored = Array.isArray(stored) ? stored : []
  const safeDrafts = Array.isArray(previousDrafts) ? previousDrafts : []
  const storedById = new Map(safeStored.map((r) => [r.memberId, r]))
  const draftById = new Map(safeDrafts.map((r) => [r.memberId, r]))
  return safeAttendance
    .filter((a) => isAttended(a.status))
    .map((a) => {
      const draft = draftById.get(a.memberId)
      if (draft) return { ...draft, memberName: a.memberName, metrics: Array.isArray(draft.metrics) ? draft.metrics : [] }
      const saved = storedById.get(a.memberId)
      return {
        memberId: a.memberId,
        memberName: a.memberName,
        completionLevel: saved?.completionLevel ?? null,
        notes: saved?.notes ?? '',
        metrics: Array.isArray(saved?.metrics) ? saved.metrics : [],
      }
    })
}

/**
 * Screen: C03 (Coach/Manager)
 * UC42, UC43, UC46 — Seamless 1-screen session workflow:
 * Attendance -> Session Results (1-5 + dynamic metrics) -> Send Homework/Message (C07 modal).
 */
/**
 * The backend refuses to change a member who already has a session result to Absent ("Học viên mã N đã có kết quả buổi học,
 * không thể đổi điểm danh sang Vắng."). Say it with the member's name instead of an internal number, and what to do next.
 * Any other error keeps the backend's own message.
 */
function describeAttendanceSaveError(err: unknown, rows: ReadonlyArray<{ memberId: number; memberName: string }>): string {
  const message = err instanceof Error ? err.message : 'Lưu điểm danh thất bại.'
  const match = /^Học viên mã (\d+) đã có kết quả buổi học, không thể đổi điểm danh sang Vắng\./.exec(message)
  if (!match) return message
  const name = rows.find((row) => String(row.memberId) === match[1])?.memberName
  return `${name ?? 'Học viên này'} đã có kết quả buổi học nên không thể đổi điểm danh sang Vắng. Điểm danh chưa được lưu; hãy chọn lại Có mặt hoặc Đi trễ cho học viên này rồi lưu.`
}

export function SessionTrainingWorkspacePage({
  initialClassId,
  initialSessionId,
  onNavigate,
  onLoggedOut,
}: SessionTrainingWorkspacePageProps) {
  const { session } = useAuth()
  const { showToast, dismissToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()

  const role = session?.user.role ?? USER_ROLE.Coach
  const isManager = role === USER_ROLE.Manager
  const canSendMessage = role === USER_ROLE.Coach && hasPermission('message.send')
  const canViewOwnReview = role === USER_ROLE.Coach && hasPermission('review.view_own')
  const viewerCoachId =
    role === USER_ROLE.Coach && session ? Number(session.user.id) : undefined

  const [classes, setClasses] = useState<StaffClassDetailDto[]>([])
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId ?? '')
  const [selectedSessionId, setSelectedSessionId] = useState<string>('')
  const [activeStep, setActiveStep] = useState<SessionStepTab>('attendance')

  // Default to class-first quick picker so /coach/sessions doesn't duplicate the weekly calendar on /coach/schedule.
  const todayIso = useMemo(() => todayIsoVn(), [])
  const [pickerView, setPickerView] = useState<PickerViewMode>('quick')
  const [sessionModalOpen, setSessionModalOpen] = useState(false)
  const [weekStart, setWeekStart] = useState<string>(() => startOfWeekIso(todayIsoVn()))
  const [calendarClassFilter, setCalendarClassFilter] = useState<string>(initialClassId ?? '')
  const weekEnd = useMemo(() => addDaysIso(weekStart, 6), [weekStart])

  // Step 1: Attendance state
  const [attendanceEditable, setAttendanceEditable] = useState(true)
  const [dirtyAttendance, setDirtyAttendance] = useState(false)
  const discardAttendance = useCallback(() => {
    if (dirtyAttendance && !window.confirm('Điểm danh chưa lưu. Bỏ thay đổi và chuyển buổi?')) return false
    setDirtyAttendance(false)
    return true
  }, [dirtyAttendance])
  const [attendanceRows, setAttendanceRows] = useState<AttendanceDraftRow[]>([])
  const [attendanceOverrideReason, setAttendanceOverrideReason] = useState('')
  /** Session whose attendance save is in flight (null = none). Scoped per session so it never blocks or labels another one. */
  const [savingAttendanceFor, setSavingAttendanceFor] = useState<string | null>(null)
  const [confirmIncomplete, setConfirmIncomplete] = useState(false)
  /**
   * Identity of the dataset held in `attendanceRows`/`resultRows`/`*Editable` ('' = nothing usable is loaded).
   * Invariant: it is cleared SYNCHRONOUSLY, together with those rows, the moment another session is selected, and it is
   * only set again when a complete dataset of exactly that session has been committed. Every mutation requires
   * `loadedSessionId === selectedSessionId`.
   */
  const [loadedSessionId, setLoadedSessionId] = useState<string>('')
  /** Session whose last load failed (so the UI can say so instead of showing an empty list). */
  const [loadFailedSessionId, setLoadFailedSessionId] = useState<string>('')
  const [metricErrors, setMetricErrors] = useState<Record<number, Record<number, string>>>({})
  const [resultErrors, setResultErrors] = useState<string[]>([])
  const latestSessionRef = useRef('')
  const attendanceRowsRef = useRef<AttendanceDraftRow[]>([])
  const resultRowsRef = useRef<ResultDraftRow[]>([])
  const loadedSessionIdRef = useRef('')
  /** Incremented by every load and every selection change: a response is applied only when its token is still the latest. */
  const loadSeqRef = useRef(0)

  // Step 2: Results state
  const [resultsEditable, setResultsEditable] = useState(true)
  const [resultRows, setResultRows] = useState<ResultDraftRow[]>([])
  const [resultsOverrideReason, setResultsOverrideReason] = useState('')
  const [savingResultsFor, setSavingResultsFor] = useState<string | null>(null)

  // Step 3: Messages & Homework (C07)
  const [messages, setMessages] = useState<BackendCoachMessageDto[]>([])
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false)

  // Coach anonymous review summary
  const [reviewSummary, setReviewSummary] = useState<CoachReviewSummaryDto | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  /**
   * The ONLY way the selected session changes. It points the selection at `nextSessionId` and, in the same synchronous
   * batch, throws away everything that belonged to the previously loaded session (rows, editability, override reasons,
   * errors, validation) and invalidates every response still in flight. From this render on no mutation can be built
   * from the old rows because they no longer exist and `loadedSessionId` no longer matches the selection.
   */
  const commitSelection = useCallback((nextSessionId: string) => {
    if (latestSessionRef.current === nextSessionId) return
    latestSessionRef.current = nextSessionId
    loadSeqRef.current += 1
    loadedSessionIdRef.current = ''
    attendanceRowsRef.current = []
    resultRowsRef.current = []
    setSelectedSessionId(nextSessionId)
    setLoadedSessionId('')
    setLoadFailedSessionId('')
    setAttendanceRows([])
    setResultRows([])
    setAttendanceEditable(false)
    setResultsEditable(false)
    setAttendanceOverrideReason('')
    setResultsOverrideReason('')
    setErrorMsg(null)
    setMetricErrors({})
    setResultErrors([])
    setConfirmIncomplete(false)
  }, [])

  // Load classes once
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsLoading(true)
      const coachId = role === USER_ROLE.Coach ? session?.user.id : undefined
      void listStaffClassesWithDetailsApi(coachId, controller.signal)
        .then((rawList) => {
          if (!controller.signal.aborted) {
            const list = (Array.isArray(rawList) ? rawList : []).map((cls) => ({
              ...cls,
              sessions: Array.isArray(cls?.sessions) ? cls.sessions : [],
              roster: Array.isArray(cls?.roster) ? cls.roster : [],
            }))
            setClasses(list)
            const firstClass =
              (initialClassId ? list.find((c) => String(c.id) === initialClassId) : undefined) ??
              list[0]
            if (firstClass) {
              setSelectedClassId(String(firstClass.id))
              const requested = firstClass.sessions.find((s) => String(s.id) === initialSessionId)
              const picked = requested?.id ?? pickDefaultSessionId(firstClass.sessions, viewerCoachId)
              if (picked !== null) {
                commitSelection(String(picked))
                const pickedSession = firstClass.sessions.find((s) => s.id === picked)
                const pickedDateIso = toVnDateIso(pickedSession?.startsAt)
                if (pickedDateIso) setWeekStart(startOfWeekIso(pickedDateIso))
              }
            }
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách lớp học.')
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoading(false)
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [commitSelection, initialClassId, initialSessionId, role, session, viewerCoachId])

  useEffect(() => {
    attendanceRowsRef.current = attendanceRows
  }, [attendanceRows])
  useEffect(() => {
    resultRowsRef.current = resultRows
  }, [resultRows])

  const selectSession = commitSelection

  const selectedClass = useMemo(
    () => classes.find((c) => String(c.id) === selectedClassId) ?? null,
    [classes, selectedClassId],
  )
  const selectedClassSessions = useMemo(
    () => (Array.isArray(selectedClass?.sessions) ? selectedClass.sessions : []),
    [selectedClass],
  )
  const selectedClassRoster = useMemo(
    () => (Array.isArray(selectedClass?.roster) ? selectedClass.roster : []),
    [selectedClass],
  )

  const loadSessionData = useCallback(
    async (signal?: AbortSignal) => {
      if (!selectedSessionId || !selectedClassId) return
      const requestedSessionId = selectedSessionId
      // Every load takes a token; a response is applied only while its token is the latest and the selection is unchanged.
      const token = ++loadSeqRef.current
      const isCurrent = () =>
        !signal?.aborted &&
        loadSeqRef.current === token &&
        latestSessionRef.current === requestedSessionId
      setErrorMsg(null)
      setLoadFailedSessionId('')
      try {
        const attRes = await getSessionAttendancesApi(requestedSessionId, signal)
        if (!isCurrent()) return
        const rawAttItems = Array.isArray(attRes?.items) ? attRes.items : []
        const attendance: AttendanceDraftRow[] = rawAttItems.map((item) => ({
          memberId: item.memberId,
          memberName: item.memberName ?? `Học viên #${item.memberId}`,
          memberCode: item.memberCode ?? `HV-${item.memberId}`,
          avatarUrl: item.avatarUrl ?? null,
          status:
            item.status === 'PRESENT' || item.status === 'LATE' || item.status === 'ABSENT'
              ? item.status
              : null,
        }))

        const [results, messagesPage] = await Promise.all([
          getSessionResultsApi(requestedSessionId, signal),
          getClassMessagesApi(selectedClassId, { page: 1, pageSize: 20 }, signal),
        ])
        if (!isCurrent()) return

        // COMMIT: attendance, results, editability and the owning session id are applied together, only once the
        // complete dataset of THIS session is available. A partial/failed load never leaves rows behind.
        // A different session must never inherit drafts from the previous one. Decide NOW: React may run the updater
        // below later, after `loadedSessionIdRef` was already updated.
        const inheritDrafts = loadedSessionIdRef.current === requestedSessionId
        setAttendanceEditable(Boolean(attRes?.isEditable))
        setAttendanceRows(attendance)
        attendanceRowsRef.current = attendance
        setConfirmIncomplete(false)
        setResultsEditable(Boolean(results.isEditable))
        const stored = Array.isArray(results.items) ? results.items : []
        setResultRows((prev) => buildResultRows(attendance, stored, inheritDrafts ? prev : []))
        setMessages(Array.isArray(messagesPage.items) ? messagesPage.items : [])

        if (role === USER_ROLE.Coach) {
          void getCoachReviewSummaryApi(selectedClassId, signal)
            .then((summary) => {
              if (!signal?.aborted) setReviewSummary(summary ?? null)
            })
            .catch(() => {
              // ignore if no reviews yet
            })
        }
        loadedSessionIdRef.current = requestedSessionId
        setLoadedSessionId(requestedSessionId)
      } catch (err) {
        if (isCurrent()) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu buổi học.')
          // A reload of the dataset that is already shown keeps it (same session); otherwise nothing is usable.
          if (loadedSessionIdRef.current !== requestedSessionId) setLoadFailedSessionId(requestedSessionId)
        }
      }
    },
    [role, selectedClassId, selectedSessionId],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadSessionData(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadSessionData])

  const handleClassSelect = (nextClassId: string) => {
    if (nextClassId === selectedClassId || !discardAttendance()) return
    setSelectedClassId(nextClassId)
    const cls = classes.find((c) => String(c.id) === nextClassId)
    const clsSessions = Array.isArray(cls?.sessions) ? cls.sessions : []
    const picked = cls ? pickDefaultSessionId(clsSessions, viewerCoachId) : null
    selectSession(picked !== null ? String(picked) : '')
    if (picked !== null) {
      const pickedSession = clsSessions.find((s) => s.id === picked)
      const dateIso = toVnDateIso(pickedSession?.startsAt)
      if (dateIso) setWeekStart(startOfWeekIso(dateIso))
    }
  }

  const handleSessionDropdownChange = (nextSessionId: string) => {
    if (nextSessionId === selectedSessionId || !discardAttendance()) return
    selectSession(nextSessionId)
    const ses = selectedClassSessions.find((s) => String(s.id) === nextSessionId)
    const dateIso = toVnDateIso(ses?.startsAt)
    if (dateIso) setWeekStart(startOfWeekIso(dateIso))
  }

  const handleCalendarSessionSelect = useCallback(
    (classId: number, sessionId: number) => {
      if (latestSessionRef.current !== String(sessionId) && !discardAttendance()) return
      setSelectedClassId(String(classId))
      commitSelection(String(sessionId))
      setSessionModalOpen(true)
    },
    [commitSelection, discardAttendance],
  )

  const calendarSessionItems = useMemo(() => {
    const items: Array<{ classId: number; sessionId: number; entry: Omit<CalendarEntry, 'onSelect'> }> = []
    for (const cls of classes) {
      if (calendarClassFilter && String(cls.id) !== calendarClassFilter) continue
      const sessions = Array.isArray(cls.sessions) ? cls.sessions : []
      for (const ses of sessions) {
        const dateIso = toVnDateIso(ses?.startsAt)
        if (!dateIso || dateIso < weekStart || dateIso > weekEnd) continue
        const startMinutes = toVnMinutes(dateIso, ses.startsAt)
        if (startMinutes === null) continue
        const parsedEnd = toVnMinutes(dateIso, ses.endsAt)
        const endMinutes = parsedEnd !== null && parsedEnd > startMinutes ? parsedEnd : startMinutes + 60
        const statusUpper = (ses.status ?? '').toUpperCase()
        const cancelled = statusUpper === 'CANCELLED'
        const isOtherCoach = viewerCoachId !== undefined && ses.coachId !== viewerCoachId
        const note = cancelled
          ? 'Đã hủy'
          : isOtherCoach
            ? `${ses.coachName || 'HLV khác'} phụ trách`
            : undefined
        const timeRange = `${formatTimeVn(ses.startsAt)}–${formatTimeVn(ses.endsAt)}`
        const roomLabel = ses.roomName || 'Chưa xếp phòng'
        items.push({
          classId: cls.id,
          sessionId: ses.id,
          entry: {
            key: `coach-session-${cls.id}-${ses.id}`,
            dateIso,
            startMinutes,
            endMinutes,
            title: `${cls.name} · Buổi #${ses.seqNo}`,
            meta: `${timeRange} · ${roomLabel}`,
            note,
            theme: cancelled ? BLOCKED_THEME : getSportTheme(cls.sportName ?? ''),
            cancelled,
            selected: String(ses.id) === selectedSessionId,
            label: `${cls.name} Buổi #${ses.seqNo} · ${timeRange} · ${roomLabel}${note ? ` · ${note}` : ''}`,
          },
        })
      }
    }
    return items
  }, [classes, calendarClassFilter, weekStart, weekEnd, viewerCoachId, selectedSessionId])

  const calendarEntries: CalendarEntry[] = calendarSessionItems.map(({ classId, sessionId, entry }) => ({
    ...entry,
    onSelect: () => handleCalendarSessionSelect(classId, sessionId),
  }))

  /**
   * True only while the rows on screen are the complete, committed dataset of the CURRENTLY selected session.
   * Handlers additionally call `datasetIsCurrent()`, so a stale closure cannot pass either.
   */
  const datasetReady = loadedSessionId !== '' && loadedSessionId === selectedSessionId
  /** Same check against the refs (read only inside handlers, never while rendering). */
  const datasetIsCurrent = () =>
    datasetReady &&
    loadedSessionIdRef.current === loadedSessionId &&
    latestSessionRef.current === loadedSessionId
  const isSavingAttendance = savingAttendanceFor !== null && savingAttendanceFor === selectedSessionId
  const isSavingResults = savingResultsFor !== null && savingResultsFor === selectedSessionId
  const unmarkedCount = attendanceRows.filter((r) => r.status === null).length
  const markedRows = attendanceRows.filter((r) => r.status !== null)

  const selectedSessionInfo = useMemo(
    () => selectedClassSessions.find((x) => String(x.id) === selectedSessionId) ?? null,
    [selectedClassSessions, selectedSessionId],
  )
  const ownedByViewer =
    !selectedSessionInfo || viewerCoachId === undefined
      ? true
      : selectedSessionInfo.coachId === viewerCoachId ||
        selectedClass?.coachId === viewerCoachId
  const lockReason = selectedSessionInfo
    ? getSessionLockReason({
        status: selectedSessionInfo.status ?? '',
        startsAt: selectedSessionInfo.startsAt ?? '',
        isEditable: loadedSessionId === selectedSessionId ? attendanceEditable : null,
        ownedByViewer,
      })
    : null
  const lockMessage = lockReason ? describeSessionLock(lockReason, isManager) : null

  /** Independent of the buttons: a non-Coach role can never open the C07 modal. */
  const openMessageModal = () => {
    if (!canSendMessage) return
    setIsMessageModalOpen(true)
  }

  const persistAttendance = async () => {
    // Independent of the button state: refuse unless the rows belong to the selected session.
    if (!datasetIsCurrent() || !canSaveAttendance || isSavingAttendance) return
    // Immutable operation context: session id, rows and flags captured from the SAME dataset at submit time.
    const sessionIdAtSubmit = loadedSessionId
    const rowsAtSubmit = markedRows
    const overrideAtSubmit = !attendanceEditable ? attendanceOverrideReason.trim() : undefined
    const sessionLabel = selectedSessionInfo ? `buổi #${selectedSessionInfo.seqNo}` : 'buổi học'
    const toastId = `attendance-${sessionIdAtSubmit}`
    dismissToast(toastId)
    setSavingAttendanceFor(sessionIdAtSubmit)
    setErrorMsg(null)
    setConfirmIncomplete(false)
    try {
      await saveSessionAttendancesApi(sessionIdAtSubmit, {
        items: rowsAtSubmit.map((r) => ({ memberId: r.memberId, status: r.status! })),
        overrideReason: overrideAtSubmit,
      })
      showToast({
        variant: 'success',
        id: toastId,
        title: 'Đã lưu điểm danh buổi học',
        description: `Đã ghi nhận điểm danh cho ${rowsAtSubmit.length} học viên (${sessionLabel}).`,
      })
      // Re-read the authoritative state; ignore it if the coach already switched sessions.
      if (latestSessionRef.current === sessionIdAtSubmit) {
        setDirtyAttendance(false)
        await loadSessionData()
      }
    } catch (err) {
      // Draft rows stay as they are so the coach can retry without re-entering anything.
      if (latestSessionRef.current === sessionIdAtSubmit) {
        setErrorMsg(describeAttendanceSaveError(err, rowsAtSubmit))
      }
    } finally {
      setSavingAttendanceFor((cur) => (cur === sessionIdAtSubmit ? null : cur))
    }
  }

  const handleSaveAttendance = () => {
    if (!datasetIsCurrent() || !canSaveAttendance || isSavingAttendance) return
    if (markedRows.length === 0) {
      setErrorMsg('Hãy đánh dấu ít nhất một học viên trước khi lưu điểm danh.')
      return
    }
    if (!attendanceEditable && isManager && attendanceOverrideReason.trim().length < 5) {
      setErrorMsg('Quá hạn chốt: Quản lý cần nhập lý do sửa điểm danh (tối thiểu 5 ký tự).')
      return
    }
    if (unmarkedCount > 0) {
      setConfirmIncomplete(true)
      return
    }
    void persistAttendance()
  }

  /** Only fills rows that are still unmarked; Absent/Late (or Present) choices already made are kept. */
  const handleMarkAllPresent = () => {
    if (!datasetIsCurrent() || !canSaveAttendance) return
    setDirtyAttendance(true)
    setAttendanceRows((prev) =>
      prev.map((r) => (r.status === null ? { ...r, status: 'PRESENT' as const } : r)),
    )
    setConfirmIncomplete(false)
  }

  const handleSaveResults = async () => {
    // Independent of the button state: refuse unless the rows belong to the selected session.
    if (!datasetIsCurrent() || !canSaveResults || isSavingResults) return
    if (!resultsEditable && isManager && resultsOverrideReason.trim().length < 5) {
      setErrorMsg('Quá hạn chốt: Quản lý cần nhập lý do sửa kết quả (tối thiểu 5 ký tự).')
      return
    }
    // Only graded rows of attended members are sent; others (absent or not graded) are untouched.
    const attendedIds = new Set(
      attendanceRows.filter((r) => isAttended(r.status)).map((r) => r.memberId),
    )
    const candidates = resultRows.filter(
      (r) => attendedIds.has(r.memberId) && r.completionLevel !== null,
    )
    if (candidates.length === 0) {
      setErrorMsg('Chấm mức hoàn thành cho ít nhất một học viên có mặt trước khi lưu.')
      return
    }

    const nextMetricErrors: Record<number, Record<number, string>> = {}
    const nextRowErrors: string[] = []
    for (const row of candidates) {
      const validation = validateResultDraft(row)
      if (hasResultDraftErrors(validation)) {
        nextMetricErrors[row.memberId] = validation.metricErrors
        for (const msg of validation.rowErrors) nextRowErrors.push(`${row.memberName}: ${msg}`)
        if (Object.keys(validation.metricErrors).length > 0) {
          nextRowErrors.push(`${row.memberName}: kiểm tra lại các chỉ số được đánh dấu đỏ.`)
        }
      }
    }
    setMetricErrors(nextMetricErrors)
    setResultErrors(nextRowErrors)
    if (nextRowErrors.length > 0) return

    // Immutable operation context (same dataset as `candidates`).
    const sessionIdAtSubmit = loadedSessionId
    const resultRowsAtSubmit = resultRows
    const overrideAtSubmit = !resultsEditable ? resultsOverrideReason.trim() : undefined
    const sessionLabel = selectedSessionInfo ? `buổi #${selectedSessionInfo.seqNo}` : 'buổi học'
    setSavingResultsFor(sessionIdAtSubmit)
    setErrorMsg(null)
    try {
      await saveSessionResultsApi(sessionIdAtSubmit, {
        items: candidates.map((r) => ({
          memberId: r.memberId,
          completionLevel: r.completionLevel as number,
          notes: r.notes.trim() || undefined,
          metrics: sanitizeMetrics(r.metrics),
        })),
        overrideReason: overrideAtSubmit,
      })
      showToast({
        variant: 'success',
        title: 'Đã lưu kết quả buổi học',
        description: `Đã ghi nhận kết quả cho ${candidates.length} học viên có mặt (${sessionLabel}).${
          resultRowsAtSubmit.some(
            (r) => !candidates.some((c) => c.memberId === r.memberId) && (r.notes.trim() || sanitizeMetrics(r.metrics).length > 0),
          )
            ? ' Còn học viên chưa chấm mức hoàn thành: ghi chú/chỉ số của họ chưa được lưu và vẫn được giữ lại.'
            : ''
        }`,
      })
      // Re-read ONLY the results: reloading attendance here would discard unsaved attendance choices.
      if (latestSessionRef.current === sessionIdAtSubmit) {
        const fresh = await getSessionResultsApi(sessionIdAtSubmit)
        if (latestSessionRef.current === sessionIdAtSubmit && loadedSessionIdRef.current === sessionIdAtSubmit) {
          setResultsEditable(Boolean(fresh?.isEditable))
          // Rows that were NOT part of this save (e.g. a note typed for a member who has no score yet) stay as drafts.
          const savedIds = new Set(candidates.map((r) => r.memberId))
          const keptDrafts = resultRowsRef.current.filter((r) => !savedIds.has(r.memberId))
          setResultRows(buildResultRows(attendanceRowsRef.current, Array.isArray(fresh?.items) ? fresh.items : [], keptDrafts))
        }
      }
    } catch (err) {
      if (latestSessionRef.current === sessionIdAtSubmit) {
        setErrorMsg(err instanceof Error ? err.message : 'Lưu kết quả buổi học thất bại.')
      }
    } finally {
      setSavingResultsFor((cur) => (cur === sessionIdAtSubmit ? null : cur))
    }
  }

  // Cancelled / future / foreign sessions are locked for everyone, including the Manager.
  const hardLocked =
    lockReason === 'CANCELLED' ||
    lockReason === 'NOT_SCHEDULED' ||
    lockReason === 'NOT_STARTED' ||
    lockReason === 'NOT_OWNED'
  // Backend rule: Coach edit before the cutoff, Manager only after it (with a reason).
  /** Present members with a note/metrics but no score: they cannot be saved (the backend requires 1–5) and stay as drafts. */
  const unsavedDraftNames = resultRows
    .filter((r) => r.completionLevel === null && (r.notes.trim() || sanitizeMetrics(r.metrics).length > 0))
    .map((r) => r.memberName)

  const canSaveAttendance = datasetReady && !hardLocked && (isManager ? !attendanceEditable : attendanceEditable)
  const canSaveResults = datasetReady && !hardLocked && (isManager ? !resultsEditable : resultsEditable)
  const loadFailed = loadFailedSessionId !== '' && loadFailedSessionId === selectedSessionId && !datasetReady

  const selectedSessionWeekIso = toVnDateIso(selectedSessionInfo?.startsAt)
  const selectedSessionInOtherWeek =
    selectedSessionWeekIso !== null &&
    (selectedSessionWeekIso < weekStart || selectedSessionWeekIso > weekEnd)

  const showInlineWorkspace = pickerView === 'quick'
  const sessionDialogTitle =
    selectedClass && selectedSessionInfo
      ? `${selectedClass.name} · Buổi #${selectedSessionInfo.seqNo}`
      : 'Chi tiết buổi học'

  const stepTabsNode: ReactNode = (
    <div
      className="inline-flex flex-wrap items-center gap-1 rounded-[6px] border border-white/[0.08] bg-[#0b0d12] p-1"
      role="tablist"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeStep === 'attendance'}
        onClick={() => setActiveStep('attendance')}
        className={`cursor-pointer whitespace-nowrap rounded-[4px] px-3.5 py-2 font-sans text-[12px] font-semibold tabular-nums transition-colors ${
          activeStep === 'attendance'
            ? 'bg-brand-orange text-text-inverse'
            : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary'
        }`}
      >
        1. Điểm danh ({markedRows.length}/{attendanceRows.length})
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeStep === 'results'}
        data-testid="attendance-results-tab" disabled={dirtyAttendance}
              onClick={() => setActiveStep('results')}
        className={`cursor-pointer whitespace-nowrap rounded-[4px] px-3.5 py-2 font-sans text-[12px] font-semibold tabular-nums transition-colors ${
          activeStep === 'results'
            ? 'bg-brand-orange text-text-inverse'
            : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary'
        }`}
      >
        2. Kết quả buổi ({resultRows.filter((r) => r.completionLevel !== null).length}/{resultRows.length})
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeStep === 'messages'}
        onClick={() => setActiveStep('messages')}
        className={`cursor-pointer whitespace-nowrap rounded-[4px] px-3.5 py-2 font-sans text-[12px] font-semibold tabular-nums transition-colors ${
          activeStep === 'messages'
            ? 'bg-brand-orange text-text-inverse'
            : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary'
        }`}
      >
        3. Tin &amp; BTVN ({messages.length})
      </button>
    </div>
  )

  const stepPanelsNode: ReactNode = (
    <>

      {/* STEP 1: ATTENDANCE (C03) */}
      {activeStep === 'attendance' && (
        <motion.section
          key="attendance"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
                Điểm danh buổi học
              </h2>
              <p
                className={`mt-0.5 font-sans text-[12px] ${lockMessage ? 'text-status-warning' : 'text-text-muted'}`}
                role={lockMessage ? 'status' : undefined}
                data-testid="session-lock-reason"
              >
                {!selectedSessionInfo ? 'Chọn buổi học để điểm danh.' : lockMessage ??
                  (isManager
                    ? 'Quản lý chỉ được chỉnh sửa sau hạn chốt điểm danh và kết quả.'
                    : 'Đang trong thời gian điểm danh hợp lệ.')}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={dirtyAttendance}
              onClick={() => { setActiveStep('results') }}
            >
              {dirtyAttendance ? 'Chưa thể ghi kết quả · Điểm danh chưa lưu' : 'Tiếp sang Bước 2: Ghi kết quả →'}
            </Button>
          </div>

          {isLoading || (selectedSessionId !== '' && !datasetReady && !loadFailed) ? (
            <div data-testid="session-loading">
              <TableCardSkeleton columns={5} rows={5} label="Đang tải danh sách điểm danh..." />
            </div>
          ) : loadFailed ? (
            <div className="flex flex-col items-center gap-[10px] py-[20px]" data-testid="session-load-failed">
              <p className="text-center font-sans text-[14px] text-text-muted">
                Không tải được dữ liệu buổi học này nên chưa thể ghi điểm danh hay kết quả.
              </p>
              <Button type="button" variant="secondary" onClick={() => void loadSessionData()}>
                THỬ LẠI
              </Button>
            </div>
          ) : attendanceRows.length === 0 ? (
            <p className="py-[20px] text-center font-sans text-[14px] text-text-muted">
              Chưa có học viên đã thanh toán trong buổi học này.
            </p>
          ) : (
            <div className="flex flex-col gap-[10px]">
              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                <p className="font-sans text-[12px] tabular-nums text-text-muted" data-testid="attendance-progress">
                  Đã đánh dấu {markedRows.length}/{attendanceRows.length} học viên
                  {unmarkedCount > 0 ? ` · ${unmarkedCount} học viên chưa điểm danh` : ''}
                </p>
                {canSaveAttendance && unmarkedCount > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    data-testid="mark-all-present" onClick={handleMarkAllPresent}
                  >
                    {markedRows.length === 0 ? 'Tất cả có mặt' : `Số còn lại có mặt (${unmarkedCount})`}
                  </Button>
                )}
              </div>
              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0b0d12]/90">
                <PaginatedRows key={selectedSessionId} rows={attendanceRows}>
                  {(pageRows) => (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left font-sans text-[13px]">
                        <thead className="border-b border-white/[0.07] bg-[#121318]/90 text-[12px] font-medium text-text-secondary">
                          <tr>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Học viên</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái điểm danh</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Hồ sơ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {pageRows.map((row) => (
                            <tr key={row.memberId} className="transition-colors hover:bg-white/[0.025]">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <AttendanceMemberAvatar name={row.memberName} avatarUrl={row.avatarUrl} />
                                  <div className="min-w-0">
                                    <p className="whitespace-nowrap font-medium text-text-primary">{row.memberName}</p>
                                    <p className="whitespace-nowrap font-mono text-[11px] text-text-muted">{row.memberCode}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  {canSaveAttendance ? (
                                    <div className="inline-flex shrink-0 flex-nowrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#121318] p-1">
                                      {(
                                        [
                                          { id: 'PRESENT', label: 'Có mặt', activeCls: 'bg-emerald-600 text-white border-emerald-500' },
                                          { id: 'LATE', label: 'Đi trễ', activeCls: 'bg-amber-600 text-white border-amber-500' },
                                          { id: 'ABSENT', label: 'Vắng', activeCls: 'bg-rose-600 text-white border-rose-500' },
                                        ] as const
                                      ).map((opt) => (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          aria-pressed={row.status === opt.id}
                                          onClick={() => {
                                            setDirtyAttendance(true)
                                            setAttendanceRows((prev) =>
                                              prev.map((r) => (r.memberId === row.memberId ? { ...r, status: opt.id } : r)),
                                            )
                                          }}
                                          className={`min-h-[32px] cursor-pointer whitespace-nowrap rounded-md border px-2.5 py-1 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                                            row.status === opt.id
                                              ? opt.activeCls
                                              : 'border-transparent bg-transparent text-text-secondary hover:bg-white/[0.05] hover:text-text-primary'
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      ))}
                                    </div>
                                  ) : (
                                    <span>{row.status ? { PRESENT: 'Có mặt', LATE: 'Đi trễ', ABSENT: 'Vắng' }[row.status] : 'Chưa điểm danh'}</span>
                                  )}
                                  {row.status === null && (
                                    <span className="whitespace-nowrap font-sans text-[12px] text-text-muted">
                                      Chưa điểm danh
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  onClick={() =>
                                    onNavigate(ROUTES.COACH.MEMBER_PROFILE, {
                                      classId: selectedClassId,
                                      memberId: String(row.memberId),
                                    })
                                  }
                                >
                                  Hồ sơ HV
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </PaginatedRows>
              </div>
            </div>
          )}

          {!attendanceEditable && isManager && (
            <label className="flex flex-col gap-1.5">
              <span className="font-sans text-[12px] font-semibold text-amber-400">
                Lý do Quản lý sửa sau hạn chốt (bắt buộc) *
              </span>
              <input
                type="text"
                value={attendanceOverrideReason}
                onChange={(e) => setAttendanceOverrideReason(e.target.value)}
                placeholder="Nhập lý do điều chỉnh điểm danh sau hạn chốt..."
                className="h-[40px] rounded-lg border border-amber-500/40 bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-amber-400 focus:outline-none"
              />
            </label>
          )}

          {confirmIncomplete && (
            <div
              role="alertdialog"
              aria-label="Xác nhận lưu điểm danh chưa đầy đủ"
              className="flex flex-col gap-2.5 rounded-lg border border-status-warning/50 bg-[#121318]/90 p-3.5"
            >
              <p className="font-sans text-[13px] text-text-primary">
                Còn {unmarkedCount} học viên chưa được điểm danh. Chỉ {markedRows.length} học viên
                đã đánh dấu sẽ được lưu; các học viên còn lại giữ nguyên trạng thái chưa điểm danh.
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setConfirmIncomplete(false)}>
                  Quay lại điểm danh
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={isSavingAttendance}
                  loadingText="ĐANG LƯU..."
                  onClick={() => {
                    void persistAttendance()
                  }}
                >
                  Lưu {markedRows.length} học viên
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
            <Button
              type="button"
              variant="primary"
              disabled={!canSaveAttendance || attendanceRows.length === 0}
              isLoading={isSavingAttendance && !confirmIncomplete}
              loadingText="ĐANG LƯU ĐIỂM DANH..."
              onClick={handleSaveAttendance}
            >
              LƯU ĐIỂM DANH
            </Button>
          </div>
        </motion.section>
      )}

      {/* STEP 2: SESSION RESULTS (C03 — Completion 1-5 + Dynamic Metrics) */}
      {activeStep === 'results' && (
        <motion.section
          key="results"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
                Ghi kết quả từng học viên
              </h2>
              <p className="mt-0.5 font-sans text-[12px] text-text-muted">
                Chấm mức hoàn thành (1–5) và nhập chỉ số buổi tập cho học viên có mặt hoặc đi trễ.
              </p>
              {lockMessage && (
                <p className="mt-0.5 font-sans text-[12px] text-status-warning" role="status">
                  {lockMessage}
                </p>
              )}
            </div>
            {canSendMessage && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => openMessageModal()}
                  disabled={!selectedClass}
                >
                  Gửi BTVN / Thông báo
                </Button>
              </div>
            )}
          </div>

          {selectedSessionId !== '' && !datasetReady ? (
            loadFailed ? (
              <p
                role="status"
                className="py-5 text-center font-sans text-[14px] text-text-muted"
                data-testid="session-results-unavailable"
              >
                Không tải được dữ liệu buổi học này nên chưa thể ghi kết quả. Quay lại Bước 1 để thử tải lại.
              </p>
            ) : (
              <div data-testid="session-results-unavailable">
                <DetailPanelSkeleton sections={2} label="Đang tải dữ liệu buổi học..." />
              </div>
            )
          ) : resultRows.length === 0 ? (
            <p className="py-5 text-center font-sans text-[14px] text-text-muted">
              Chưa có học viên có mặt hoặc đi trễ trong buổi này. Hãy lưu điểm danh ở Bước 1 trước.
            </p>
          ) : (
            <PaginatedRows key={selectedSessionId} rows={resultRows}>
              {(pageRows) => (
                <div className="flex flex-col gap-3.5">
                  {pageRows.map((row) => (
                    <div
                      key={row.memberId}
                      className="flex flex-col gap-3 rounded-lg border border-white/[0.07] bg-[#121318]/90 p-4 transition-colors hover:border-white/[0.12]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <strong className="font-sans text-[15px] text-text-primary">
                            {row.memberName}
                          </strong>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() =>
                              onNavigate(ROUTES.COACH.MEMBER_PROFILE, {
                                classId: selectedClassId,
                                memberId: String(row.memberId),
                              })
                            }
                          >
                            Xem hồ sơ học viên
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="whitespace-nowrap font-sans text-[12px] text-text-muted">
                            Mức hoàn thành:
                          </span>
                          {Array.from(
                            { length: COMPLETION_LEVEL_MAX - COMPLETION_LEVEL_MIN + 1 },
                            (_, i) => COMPLETION_LEVEL_MIN + i,
                          ).map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              aria-pressed={row.completionLevel === lvl}
                              aria-label={`Mức hoàn thành ${lvl} cho ${row.memberName}`}
                              disabled={!canSaveResults}
                              onClick={() =>
                                setResultRows((prev) =>
                                  prev.map((r) =>
                                    r.memberId === row.memberId ? { ...r, completionLevel: lvl } : r,
                                  ),
                                )
                              }
                              className={`h-[32px] w-[32px] shrink-0 cursor-pointer rounded-md border font-mono text-[13px] font-bold tabular-nums transition-colors disabled:opacity-50 ${
                                row.completionLevel === lvl
                                  ? 'border-brand-orange bg-brand-orange text-text-inverse'
                                  : 'border-white/[0.09] bg-[#0b0d12] text-text-secondary hover:border-white/[0.18] hover:text-text-primary'
                              }`}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>
                      </div>

                      <input
                        type="text"
                        value={row.notes}
                        disabled={!canSaveResults}
                        placeholder="Nhận xét nhanh về buổi tập của học viên..."
                        maxLength={RESULT_NOTES_MAX}
                        onChange={(e) => {
                          const val = e.target.value
                          setResultRows((prev) =>
                            prev.map((r) => (r.memberId === row.memberId ? { ...r, notes: val } : r)),
                          )
                        }}
                        className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none disabled:opacity-50"
                      />

                      {/* Dynamic metrics */}
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                            Chỉ số buổi tập ({row.metrics.length})
                          </span>
                          {canSaveResults && <button
                            type="button"
                            disabled={row.metrics.length >= METRICS_PER_MEMBER_MAX}
                            onClick={() =>
                              setResultRows((prev) =>
                                prev.map((r) =>
                                  r.memberId === row.memberId
                                    ? {
                                        ...r,
                                        metrics: [...r.metrics, { name: '', value: '', unit: '' }],
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="cursor-pointer font-sans text-[12px] font-semibold text-[#ff7a00] hover:underline disabled:opacity-50"
                          >
                            + Thêm chỉ số
                          </button>}
                        </div>

                        {row.metrics.map((metric, mIdx) => (
                          <div key={mIdx} className="grid grid-cols-12 gap-2">
                            <input
                              type="text"
                              placeholder="Tên chỉ số (VD: Plank)"
                              maxLength={METRIC_NAME_MAX}
                              aria-invalid={Boolean(metricErrors[row.memberId]?.[mIdx])}
                              value={metric.name}
                              disabled={!canSaveResults}
                              onChange={(e) => {
                                const val = e.target.value
                                setResultRows((prev) =>
                                  prev.map((r) =>
                                    r.memberId === row.memberId
                                      ? {
                                          ...r,
                                          metrics: r.metrics.map((m, j) =>
                                            j === mIdx ? { ...m, name: val } : m,
                                          ),
                                        }
                                      : r,
                                  ),
                                )
                              }}
                              className="col-span-5 h-[34px] rounded-md border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[12px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                            />
                            <input
                              type="text"
                              placeholder="Giá trị (VD: 90)"
                              inputMode="decimal"
                              aria-invalid={Boolean(metricErrors[row.memberId]?.[mIdx])}
                              value={metric.value}
                              disabled={!canSaveResults}
                              onChange={(e) => {
                                const val = e.target.value
                                setResultRows((prev) =>
                                  prev.map((r) =>
                                    r.memberId === row.memberId
                                      ? {
                                          ...r,
                                          metrics: r.metrics.map((m, j) =>
                                            j === mIdx ? { ...m, value: val } : m,
                                          ),
                                        }
                                      : r,
                                  ),
                                )
                              }}
                              className="col-span-3 h-[34px] rounded-md border border-white/[0.09] bg-[#0b0d12] px-2.5 font-mono text-[12px] tabular-nums text-text-primary focus:border-[#ff7a00] focus:outline-none"
                            />
                            <input
                              type="text"
                              placeholder="Đơn vị (VD: giây)"
                              maxLength={METRIC_UNIT_MAX}
                              aria-invalid={Boolean(metricErrors[row.memberId]?.[mIdx])}
                              value={metric.unit ?? ''}
                              disabled={!canSaveResults}
                              onChange={(e) => {
                                const val = e.target.value
                                setResultRows((prev) =>
                                  prev.map((r) =>
                                    r.memberId === row.memberId
                                      ? {
                                          ...r,
                                          metrics: r.metrics.map((m, j) =>
                                            j === mIdx ? { ...m, unit: val } : m,
                                          ),
                                        }
                                      : r,
                                  ),
                                )
                              }}
                              className="col-span-3 h-[34px] rounded-md border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[12px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                            />
                            {canSaveResults && <button
                              type="button"
                              disabled={!canSaveResults}
                              onClick={() =>
                                setResultRows((prev) =>
                                  prev.map((r) =>
                                    r.memberId === row.memberId
                                      ? { ...r, metrics: r.metrics.filter((_, j) => j !== mIdx) }
                                      : r,
                                  ),
                                )
                              }
                              className="col-span-1 cursor-pointer rounded-md border border-rose-500/30 bg-[#0b0d12] text-[12px] text-rose-400 transition-colors hover:bg-rose-500/10"
                            >
                              ×
                            </button>}
                            {metricErrors[row.memberId]?.[mIdx] && (
                              <p role="alert" className="col-span-12 font-sans text-[12px] text-status-danger">
                                {metricErrors[row.memberId][mIdx]}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </PaginatedRows>
          )}

          {unsavedDraftNames.length > 0 && (
            <div
              role="status"
              data-testid="c03-unsaved-drafts"
              className="rounded-lg border border-status-warning/50 bg-[#121318]/80 p-3 font-sans text-[12px] text-status-warning"
            >
              Chưa lưu: {unsavedDraftNames.join(', ')} đã có ghi chú hoặc chỉ số nhưng chưa chấm mức hoàn thành (1–5).
              Hệ thống chỉ lưu kết quả khi có mức hoàn thành, nên phần đã nhập được giữ lại dưới dạng bản nháp.
            </div>
          )}

          {resultErrors.length > 0 && (
            <div role="alert" className="rounded-lg border border-status-danger/50 bg-[#121318]/80 p-3">
              <ul className="list-disc pl-4 font-sans text-[12px] text-status-danger">
                {resultErrors.map((msg) => (
                  <li key={msg}>{msg}</li>
                ))}
              </ul>
            </div>
          )}

          {!resultsEditable && isManager && (
            <label className="flex flex-col gap-1.5">
              <span className="font-sans text-[12px] font-semibold text-amber-400">
                Lý do Quản lý sửa kết quả sau hạn chốt (bắt buộc) *
              </span>
              <input
                type="text"
                value={resultsOverrideReason}
                onChange={(e) => setResultsOverrideReason(e.target.value)}
                className="h-[40px] rounded-lg border border-amber-500/40 bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-amber-400 focus:outline-none"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.07] pt-3.5">
            <Button type="button" variant="secondary" onClick={() => setActiveStep('messages')}>
              Tiếp sang Bước 3: Tin &amp; BTVN →
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!canSaveResults || resultRows.length === 0}
              isLoading={isSavingResults}
              loadingText="ĐANG LƯU KẾT QUẢ..."
              onClick={() => {
                void handleSaveResults()
              }}
            >
              LƯU KẾT QUẢ BUỔI HỌC
            </Button>
          </div>
        </motion.section>
      )}

      {/* STEP 3: MESSAGES & HOMEWORK (C07) */}
      {activeStep === 'messages' && (
        <motion.section
          key="messages"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
                Tin nhắn &amp; Bài tập về nhà của lớp
              </h2>
              {!canSendMessage && (
                <p className="mt-0.5 font-sans text-[12px] text-text-muted">
                  Chỉ xem: chỉ Huấn luyện viên phụ trách mới được gửi thông báo hoặc bài tập về nhà.
                </p>
              )}
            </div>
            {canSendMessage && (
              <Button
                type="button"
                variant="primary"
                disabled={!selectedClass}
                onClick={() => openMessageModal()}
              >
                + GỬI THÔNG BÁO / BTVN
              </Button>
            )}
          </div>

          {messages.length === 0 ? (
            <p className="py-5 text-center font-sans text-[14px] text-text-muted">
              Chưa có tin nhắn hoặc bài tập về nhà nào cho lớp này.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {messages.map((msg) => (
                <li
                  key={msg.id}
                  className="flex flex-col gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3.5 transition-colors hover:border-white/[0.12]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span
                        className={`shrink-0 whitespace-nowrap rounded px-2 py-0.5 font-sans text-[11px] font-semibold uppercase ${
                          msg.isHomework
                            ? 'bg-[#ff7a00]/15 text-[#ff7a00]'
                            : 'bg-sky-500/15 text-sky-300'
                        }`}
                      >
                        {msg.isHomework ? 'Bài tập về nhà' : 'Thông báo'}
                      </span>
                      <strong className="font-sans text-[14px] text-text-primary">
                        {msg.title}
                      </strong>
                    </div>
                    <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-text-muted">
                      {formatDateTimeVn(msg.sentAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap font-sans text-[13px] text-text-secondary">
                    {msg.content}
                  </p>
                  <p className="font-sans text-[11px] text-text-muted">
                    {msg.isClassWide ? 'Gửi cả lớp' : 'Gửi riêng ' + msg.recipientNames.join(', ')}
                    {' · Đã đọc '}{msg.readCount}/{msg.totalRecipients}
                    {msg.dueDate ? ` · Hạn hoàn thành: ${formatDateVn(msg.dueDate)}` : ''}
                    {msg.sendEmail ? ' · Có gửi kèm email' : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </motion.section>
      )}
    </>
  )

  const workspaceContent: ReactNode = (
    <div className="flex flex-col gap-[20px]">
      {/* View Toggle & Weekly Calendar Picker */}
      <section
        aria-label="Chọn buổi học theo lịch tuần"
        className="flex flex-col gap-3 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Chế độ chọn buổi học"
            className="inline-flex items-center gap-1 rounded-[6px] border border-white/[0.08] bg-[#090a0f] p-0.5"
          >
            <button
              type="button"
              aria-pressed={pickerView === 'calendar'}
              onClick={() => setPickerView('calendar')}
              className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
                pickerView === 'calendar'
                  ? 'bg-brand-orange text-text-inverse'
                  : 'text-text-secondary hover:bg-white/[0.05] hover:text-text-primary'
              }`}
            >
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Lịch tuần
            </button>
            <button
              type="button"
              aria-pressed={pickerView === 'quick'}
              onClick={() => {
                setPickerView('quick')
                setSessionModalOpen(false)
              }}
              className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
                pickerView === 'quick'
                  ? 'bg-brand-orange text-text-inverse'
                  : 'text-text-secondary hover:bg-white/[0.05] hover:text-text-primary'
              }`}
            >
              <ListFilter className="size-3.5" aria-hidden="true" />
              Chọn nhanh
            </button>
          </div>

          {pickerView === 'calendar' ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center rounded-[6px] border border-white/[0.09] bg-[#090a0f] p-0.5">
                <button
                  type="button"
                  aria-label="Tuần trước"
                  onClick={() => setWeekStart((prev) => addDaysIso(prev, -7))}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] text-text-secondary transition-colors hover:bg-white/[0.07] hover:text-text-primary"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeekStart(startOfWeekIso(todayIso))}
                  className="inline-flex h-8 cursor-pointer items-center rounded-[4px] px-3 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:bg-white/[0.07]"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  aria-label="Tuần sau"
                  onClick={() => setWeekStart((prev) => addDaysIso(prev, 7))}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] text-text-secondary transition-colors hover:bg-white/[0.07] hover:text-text-primary"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>

              <span className="whitespace-nowrap font-display text-[14px] font-bold tabular-nums text-text-primary">
                {formatDateVn(weekStart)} – {formatDateVn(weekEnd)}
              </span>

              {classes.length > 1 && (
                <Select
                  aria-label="Lọc lớp trên lịch tuần"
                  value={calendarClassFilter}
                  onChange={(e) => setCalendarClassFilter(e.target.value)}
                  className="h-[34px] max-w-[220px] rounded-[6px] border border-white/[0.09] bg-[#090a0f] px-2.5 font-sans text-[12px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                >
                  <option value="">Tất cả lớp ({classes.length})</option>
                  {classes.map((cls) => (
                    <option key={cls.id} value={String(cls.id)}>
                      {cls.name}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          ) : (
            <span className="font-sans text-[12px] tabular-nums text-text-muted">
              {classes.length} lớp được phân công
            </span>
          )}
        </div>

        {pickerView === 'calendar' && (
          <div className="flex flex-col gap-2.5">
            {isLoading ? (
              <TableCardSkeleton columns={5} rows={4} label="Đang tải lịch tuần..." />
            ) : classes.length === 0 ? (
              <p className="rounded-[8px] border border-white/[0.07] bg-[#0b0d12]/80 py-6 text-center font-sans text-[13px] text-text-muted">
                Chưa có lớp học nào được phân công.
              </p>
            ) : (
              <>
                <WeekCalendar
                  label="Lịch tuần các buổi học"
                  weekStart={weekStart}
                  todayIso={todayIso}
                  entries={calendarEntries}
                />
                {calendarEntries.length === 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-white/[0.07] bg-[#0b0d12]/80 px-3.5 py-2.5 font-sans text-[12px] text-text-muted">
                    <span>
                      Không có buổi học nào trong tuần {formatDateVn(weekStart)} – {formatDateVn(weekEnd)}.
                    </span>
                    {selectedSessionInOtherWeek && selectedSessionWeekIso && (
                      <button
                        type="button"
                        onClick={() => setWeekStart(startOfWeekIso(selectedSessionWeekIso))}
                        className="cursor-pointer font-semibold text-[#ff7a00] hover:underline"
                      >
                        Về tuần của buổi đang chọn
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Inline Selected-Session Header Bar + Quick Selectors + 3-Step Tabs (Quick mode) */}
      {showInlineWorkspace && (
        <div id="session-workspace-anchor" className="scroll-mt-4">
          <section className="flex flex-col gap-3.5 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
            {selectedClass && selectedSessionInfo && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] pb-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full bg-[#ff7a00]"
                  />
                  <strong className="font-display text-[15px] font-bold tracking-[-0.01em] text-text-primary">
                    {selectedClass.name}
                  </strong>
                  <span className="rounded-[4px] border border-white/[0.09] bg-[#121318] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-text-primary">
                    Buổi #{selectedSessionInfo.seqNo}
                  </span>
                  {(selectedSessionInfo.status ?? '').toUpperCase() === 'CANCELLED' && (
                    <span className="rounded-[4px] bg-rose-500/15 px-2 py-0.5 font-sans text-[11px] font-semibold text-rose-300">
                      Đã hủy
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[12px] text-text-secondary">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="size-3.5 text-text-muted" aria-hidden="true" />
                    {formatDateVn(selectedSessionInfo.startsAt)} · {formatTimeVn(selectedSessionInfo.startsAt)}–{formatTimeVn(selectedSessionInfo.endsAt)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-text-muted" aria-hidden="true" />
                    {selectedSessionInfo.roomName || 'Chưa xếp phòng'}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3.5">
              <div className="flex w-full min-w-0 flex-wrap items-end gap-3 sm:w-auto">
                <label className="flex w-full min-w-0 flex-col gap-1 font-sans text-[12px] text-text-secondary sm:w-auto">
                  <span>Lớp học</span>
                  <Select
                    value={selectedClassId}
                    onChange={(e) => handleClassSelect(e.target.value)}
                    className="h-[38px] w-full min-w-0 max-w-full rounded-[6px] border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none sm:w-auto sm:min-w-[240px]"
                  >
                    {classes.length === 0 ? (
                      <option value="">Chưa có lớp học</option>
                    ) : (
                      classes.map((cls) => (
                        <option key={cls.id} value={String(cls.id)}>
                          {cls.name} ({cls.sportName})
                        </option>
                      ))
                    )}
                  </Select>
                </label>

                <label className="flex w-full min-w-0 flex-col gap-1 font-sans text-[12px] text-text-secondary sm:w-auto">
                  <span>Buổi học</span>
                  <Select
                    value={selectedSessionId}
                    onChange={(e) => handleSessionDropdownChange(e.target.value)}
                    className="h-[38px] w-full min-w-0 max-w-full rounded-[6px] border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none sm:w-auto sm:min-w-[260px]"
                  >
                    {selectedClassSessions.length === 0 ? (
                      <option value="">Chưa có buổi học</option>
                    ) : (
                      selectedClassSessions.map((ses) => (
                        <option key={ses.id} value={String(ses.id)}>
                          Buổi #{ses.seqNo} · {formatDateTimeVn(ses.startsAt)}
                          {(ses.status ?? '').toUpperCase() === 'CANCELLED' ? ' · Đã hủy' : ''}
                          {viewerCoachId !== undefined && ses.coachId !== viewerCoachId
                            ? ` · ${ses.coachName} phụ trách`
                            : ''}
                        </option>
                      ))
                    )}
                  </Select>
                </label>
              </div>

              {/* Seamless 3-Step Workflow Switcher */}
              {stepTabsNode}
            </div>
          </section>
        </div>
      )}

      {errorMsg && !sessionModalOpen && (
        <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />
      )}

      {/* Coach Anonymous Review Summary Telemetry Strip (UC48 — never exposes student identity) */}
      {canViewOwnReview && reviewSummary && (
        <motion.section
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md"
        >
          {isCoachRatingAuthorized(reviewSummary) ? (
            <div className="grid grid-cols-1 divide-y divide-white/[0.07] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="flex flex-col gap-0.5 px-4 py-3">
                <span className="font-sans text-[12px] text-text-muted">Điểm lớp (ẩn danh)</span>
                <strong
                  className="font-display text-[20px] font-bold tabular-nums text-text-primary"
                  data-testid="c03-class-rating"
                >
                  {reviewSummary.avgClassRating != null
                    ? `${formatRatingVi(reviewSummary.avgClassRating)}★`
                    : '—'}
                </strong>
              </div>
              <div className="flex flex-col gap-0.5 px-4 py-3">
                <span className="font-sans text-[12px] text-text-muted">Điểm HLV</span>
                <strong
                  className="font-display text-[20px] font-bold tabular-nums text-[#ff7a00]"
                  data-testid="c03-coach-rating"
                >
                  {reviewSummary.avgCoachRating != null
                    ? `${formatRatingVi(reviewSummary.avgCoachRating)}★`
                    : '—'}
                </strong>
              </div>
              <div className="flex flex-col gap-0.5 px-4 py-3">
                <span className="font-sans text-[12px] text-text-muted">Lượt đánh giá</span>
                <strong className="font-display text-[20px] font-bold tabular-nums text-text-primary">
                  {reviewSummary.reviewCount}
                </strong>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 font-sans text-[13px]">
              <span className="font-medium text-text-secondary">Đánh giá ẩn danh của lớp</span>
              <span className="text-text-muted" data-testid="c03-rating-hidden">
                {RATING_UNAVAILABLE_TEXT}
              </span>
            </div>
          )}
        </motion.section>
      )}

      {showInlineWorkspace && stepPanelsNode}

      {!showInlineWorkspace && sessionModalOpen && (
        <ManagementDialog
          title={sessionDialogTitle}
          size="wide"
          onClose={() => setSessionModalOpen(false)}
        >
          <div className="flex flex-col gap-4">
            {selectedSessionInfo && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 px-3.5 py-2.5 font-sans text-[12px] text-text-secondary">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="size-3.5 text-text-muted" aria-hidden="true" />
                  {formatDateVn(selectedSessionInfo.startsAt)} · {formatTimeVn(selectedSessionInfo.startsAt)}–{formatTimeVn(selectedSessionInfo.endsAt)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5 text-text-muted" aria-hidden="true" />
                  {selectedSessionInfo.roomName || 'Chưa xếp phòng'}
                </span>
                {(selectedSessionInfo.status ?? '').toUpperCase() === 'CANCELLED' && (
                  <span className="rounded-[4px] bg-rose-500/15 px-2 py-0.5 font-sans text-[11px] font-semibold text-rose-300">
                    Đã hủy
                  </span>
                )}
              </div>
            )}
            {errorMsg && (
              <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />
            )}
            {stepTabsNode}
            {stepPanelsNode}
          </div>
        </ManagementDialog>
      )}

      {canSendMessage && isMessageModalOpen && selectedClass && (
        <SendClassMessageModal
          classId={selectedClass.id}
          className={selectedClass.name}
          classStatus={selectedClass.status}
          roster={selectedClassRoster}
          onClose={() => setIsMessageModalOpen(false)}
          onSent={(sent) => setMessages((prev) => [sent, ...prev])}
        />
      )}
    </div>
  )

  if (role === USER_ROLE.Coach) {
    return (
      <CoachPortalLayout
        activeNav="schedule"
        title="Điểm Danh & Kết Quả"
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
        headerAction={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate('/coach/schedule')}
            >
              ← Lịch dạy
            </Button>
            {canSendMessage && selectedClass && (
              <Button
                type="button"
                variant="primary"
                onClick={() => openMessageModal()}
              >
                + GỬI BTVN / TIN NHẮN
              </Button>
            )}
          </div>
        }
      >
        {workspaceContent}
      </CoachPortalLayout>
    )
  }

  return (
    <>
      <div className="mb-5 flex flex-col gap-1.5 border-b border-white/[0.08] pb-4">
        <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
          Điểm Danh &amp; Kết Quả
        </h1>
      </div>
      {workspaceContent}
    </>
  )
}
