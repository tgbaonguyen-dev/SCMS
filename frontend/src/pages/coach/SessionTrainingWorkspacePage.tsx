import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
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
import { formatDateTimeVn, formatDateVn } from '@/utils/date'

export interface SessionTrainingWorkspacePageProps {
  mode?: 'coach' | 'reception'
  initialClassId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type SessionStepTab = 'attendance' | 'results' | 'messages'
type AttendanceStatusValue = 'PRESENT' | 'LATE' | 'ABSENT'

interface AttendanceDraftRow {
  memberId: number
  memberName: string
  memberCode: string
  /** null = not marked yet (the backend has no record for this member). */
  status: AttendanceStatusValue | null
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
  const storedById = new Map(stored.map((r) => [r.memberId, r]))
  const draftById = new Map(previousDrafts.map((r) => [r.memberId, r]))
  return attendance
    .filter((a) => isAttended(a.status))
    .map((a) => {
      const draft = draftById.get(a.memberId)
      if (draft) return { ...draft, memberName: a.memberName }
      const saved = storedById.get(a.memberId)
      return {
        memberId: a.memberId,
        memberName: a.memberName,
        completionLevel: saved?.completionLevel ?? null,
        notes: saved?.notes ?? '',
        metrics: saved?.metrics ?? [],
      }
    })
}

/**
 * Screen: C03 (Coach/Manager) & R09 (Receptionist on-behalf)
 * UC42, UC43, UC46 — Seamless 1-screen session workflow:
 * Attendance -> Session Results (1-5 + dynamic metrics) -> Send Homework/Message (C07 modal).
 */
export function SessionTrainingWorkspacePage({
  mode = 'coach',
  initialClassId,
  onNavigate,
  onLoggedOut,
}: SessionTrainingWorkspacePageProps) {
  const { session } = useAuth()
  const { showToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()

  const role = session?.user.role ?? USER_ROLE.Coach
  const isReceptionOnly = mode === 'reception' || role === USER_ROLE.Receptionist
  const isManager = role === USER_ROLE.Manager
  /** FR-4.11: only the Coach with message.send may send class messages/homework. Manager/Receptionist keep attendance & results. */
  const canSendMessage = role === USER_ROLE.Coach && !isReceptionOnly && hasPermission('message.send')
  const canViewOwnReview = role === USER_ROLE.Coach && hasPermission('review.view_own')
  const viewerCoachId =
    role === USER_ROLE.Coach && session ? Number(session.user.id) : undefined

  const [classes, setClasses] = useState<StaffClassDetailDto[]>([])
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId ?? '')
  const [selectedSessionId, setSelectedSessionId] = useState<string>('')
  const [activeStep, setActiveStep] = useState<SessionStepTab>('attendance')

  // Step 1: Attendance state
  const [attendanceEditable, setAttendanceEditable] = useState(true)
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
        .then((list) => {
          if (!controller.signal.aborted) {
            setClasses(list)
            const firstClass =
              (initialClassId ? list.find((c) => String(c.id) === initialClassId) : undefined) ??
              list[0]
            if (firstClass) {
              setSelectedClassId(String(firstClass.id))
              const picked = pickDefaultSessionId(firstClass.sessions, viewerCoachId)
              if (picked !== null) commitSelection(String(picked))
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
  }, [commitSelection, initialClassId, role, session, viewerCoachId])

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
        const attendance: AttendanceDraftRow[] = attRes.items.map((item) => ({
          memberId: item.memberId,
          memberName: item.memberName,
          memberCode: item.memberCode ?? `HV-${item.memberId}`,
          status:
            item.status === 'PRESENT' || item.status === 'LATE' || item.status === 'ABSENT'
              ? item.status
              : null,
        }))

        let results: Awaited<ReturnType<typeof getSessionResultsApi>> | null = null
        let messagesPage: Awaited<ReturnType<typeof getClassMessagesApi>> | null = null
        if (!isReceptionOnly) {
          ;[results, messagesPage] = await Promise.all([
            getSessionResultsApi(requestedSessionId, signal),
            getClassMessagesApi(selectedClassId, { page: 1, pageSize: 20 }, signal),
          ])
          if (!isCurrent()) return
        }

        // COMMIT: attendance, results, editability and the owning session id are applied together, only once the
        // complete dataset of THIS session is available. A partial/failed load never leaves rows behind.
        // A different session must never inherit drafts from the previous one. Decide NOW: React may run the updater
        // below later, after `loadedSessionIdRef` was already updated.
        const inheritDrafts = loadedSessionIdRef.current === requestedSessionId
        setAttendanceEditable(attRes.isEditable)
        setAttendanceRows(attendance)
        attendanceRowsRef.current = attendance
        setConfirmIncomplete(false)
        if (results && messagesPage) {
          setResultsEditable(results.isEditable)
          const stored = results.items
          setResultRows((prev) => buildResultRows(attendance, stored, inheritDrafts ? prev : []))
          setMessages(messagesPage.items ?? [])

          if (role === USER_ROLE.Coach) {
            void getCoachReviewSummaryApi(selectedClassId, signal)
              .then((summary) => {
                if (!signal?.aborted) setReviewSummary(summary)
              })
              .catch(() => {
                // ignore if no reviews yet
              })
          }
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
    [isReceptionOnly, role, selectedClassId, selectedSessionId],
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
    setSelectedClassId(nextClassId)
    const cls = classes.find((c) => String(c.id) === nextClassId)
    const picked = cls ? pickDefaultSessionId(cls.sessions, viewerCoachId) : null
    selectSession(picked !== null ? String(picked) : '')
  }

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
    () => selectedClass?.sessions.find((x) => String(x.id) === selectedSessionId) ?? null,
    [selectedClass, selectedSessionId],
  )
  const ownedByViewer =
    !selectedSessionInfo || viewerCoachId === undefined
      ? true
      : selectedSessionInfo.coachId === viewerCoachId ||
        selectedClass?.coachId === viewerCoachId
  const lockReason = selectedSessionInfo
    ? getSessionLockReason({
        status: selectedSessionInfo.status,
        startsAt: selectedSessionInfo.startsAt,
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
        title: 'Đã lưu điểm danh buổi học',
        description: `Đã ghi nhận điểm danh cho ${rowsAtSubmit.length} học viên (${sessionLabel}).`,
      })
      // Re-read the authoritative state; ignore it if the coach already switched sessions.
      if (latestSessionRef.current === sessionIdAtSubmit) await loadSessionData()
    } catch (err) {
      // Draft rows stay as they are so the coach can retry without re-entering anything.
      if (latestSessionRef.current === sessionIdAtSubmit) {
        setErrorMsg(err instanceof Error ? err.message : 'Lưu điểm danh thất bại.')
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
          setResultsEditable(fresh.isEditable)
          // Rows that were NOT part of this save (e.g. a note typed for a member who has no score yet) stay as drafts.
          const savedIds = new Set(candidates.map((r) => r.memberId))
          const keptDrafts = resultRowsRef.current.filter((r) => !savedIds.has(r.memberId))
          setResultRows(buildResultRows(attendanceRowsRef.current, fresh.items, keptDrafts))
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
  // Backend rule: Coach/Receptionist edit before the cutoff, Manager only after it (with a reason).
  /** Present members with a note/metrics but no score: they cannot be saved (the backend requires 1–5) and stay as drafts. */
  const unsavedDraftNames = resultRows
    .filter((r) => r.completionLevel === null && (r.notes.trim() || sanitizeMetrics(r.metrics).length > 0))
    .map((r) => r.memberName)

  const canSaveAttendance = datasetReady && !hardLocked && (isManager ? !attendanceEditable : attendanceEditable)
  const canSaveResults = datasetReady && !hardLocked && (isManager ? !resultsEditable : resultsEditable)
  const loadFailed = loadFailedSessionId !== '' && loadFailedSessionId === selectedSessionId && !datasetReady

  const workspaceContent: ReactNode = (
    <div className="flex flex-col gap-[20px]">
      {/* Class & Session Selector Bar */}
      <section className="flex flex-wrap items-end justify-between gap-[14px] rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
        <div className="flex w-full min-w-0 flex-wrap items-end gap-[12px] sm:w-auto">
          <label className="flex w-full min-w-0 flex-col gap-[4px] font-sans text-[12px] text-text-secondary sm:w-auto">
            <span>Lớp học</span>
            <select
              value={selectedClassId}
              onChange={(e) => handleClassSelect(e.target.value)}
              className="h-[38px] w-full min-w-0 max-w-full rounded-[6px] sm:w-auto sm:min-w-[240px] border border-border-default bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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
            </select>
          </label>

          <label className="flex w-full min-w-0 flex-col gap-[4px] font-sans text-[12px] text-text-secondary sm:w-auto">
            <span>Buổi học</span>
            <select
              value={selectedSessionId}
              onChange={(e) => selectSession(e.target.value)}
              className="h-[38px] w-full min-w-0 max-w-full rounded-[6px] sm:w-auto sm:min-w-[260px] border border-border-default bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
            >
              {(selectedClass?.sessions ?? []).length === 0 ? (
                <option value="">Chưa có buổi học</option>
              ) : (
                (selectedClass?.sessions ?? []).map((ses) => (
                  <option key={ses.id} value={String(ses.id)}>
                    Buổi #{ses.seqNo} · {formatDateTimeVn(ses.startsAt)}
                    {ses.status.toUpperCase() === 'CANCELLED' ? ' · Đã hủy' : ''}
                    {viewerCoachId !== undefined && ses.coachId !== viewerCoachId
                      ? ` · ${ses.coachName} phụ trách`
                      : ''}
                  </option>
                ))
              )}
            </select>
          </label>
        </div>

        {/* Seamless 3-Step Workflow Switcher */}
        <div className="flex flex-wrap items-center gap-[8px]" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeStep === 'attendance'}
            onClick={() => setActiveStep('attendance')}
            className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
              activeStep === 'attendance'
                ? 'bg-brand-orange text-text-inverse'
                : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
            }`}
          >
            1. Điểm danh ({markedRows.length}/{attendanceRows.length})
          </button>
          {!isReceptionOnly && (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={activeStep === 'results'}
                onClick={() => setActiveStep('results')}
                className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
                  activeStep === 'results'
                    ? 'bg-brand-orange text-text-inverse'
                    : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                2. Kết quả buổi ({resultRows.filter((r) => r.completionLevel !== null).length}/{resultRows.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeStep === 'messages'}
                onClick={() => setActiveStep('messages')}
                className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
                  activeStep === 'messages'
                    ? 'bg-brand-orange text-text-inverse'
                    : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                3. Tin &amp; BTVN ({messages.length})
              </button>
            </>
          )}
        </div>
      </section>

      {errorMsg && <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />}

      {/* Coach Anonymous Review Summary Strip (UC48 — never exposes student identity) */}
      {canViewOwnReview && reviewSummary && (
        <section className="flex flex-wrap items-center justify-between gap-[12px] rounded-[8px] border border-border-default bg-bg-surface px-[18px] py-[14px]">
          <div className="flex flex-wrap items-center gap-[16px] font-sans text-[13px]">
            <span className="font-semibold uppercase tracking-[0.4px] text-brand-orange">
              Đánh giá ẩn danh của lớp:
            </span>
            {isCoachRatingAuthorized(reviewSummary) ? (
              <>
                <span className="text-text-primary">
                  Điểm lớp:{' '}
                  <strong data-testid="c03-class-rating">
                    {reviewSummary.avgClassRating != null
                      ? `${formatRatingVi(reviewSummary.avgClassRating)}★`
                      : '—'}
                  </strong>
                </span>
                <span className="text-text-primary">
                  Điểm HLV:{' '}
                  <strong data-testid="c03-coach-rating">
                    {reviewSummary.avgCoachRating != null
                      ? `${formatRatingVi(reviewSummary.avgCoachRating)}★`
                      : '—'}
                  </strong>
                </span>
                <span className="text-text-muted">({reviewSummary.reviewCount} lượt đánh giá)</span>
              </>
            ) : (
              <span className="text-text-muted" data-testid="c03-rating-hidden">
                {RATING_UNAVAILABLE_TEXT}
              </span>
            )}
          </div>
          <span className="font-sans text-[11px] text-text-muted">
            Danh tính học viên đánh giá được ẩn hoàn toàn.
          </span>
        </section>
      )}

      {/* STEP 1: ATTENDANCE (C03 / R09) */}
      {activeStep === 'attendance' && (
        <section className="flex flex-col gap-[16px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
          <div className="flex flex-wrap items-center justify-between gap-[10px]">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                Điểm danh buổi học
              </h2>
              <p
                className={`font-sans text-[12px] ${lockMessage ? 'text-status-warning' : 'text-text-muted'}`}
                role={lockMessage ? 'status' : undefined}
                data-testid="session-lock-reason"
              >
                {lockMessage ??
                  (isManager
                    ? 'Quản lý chỉ được chỉnh sửa sau hạn chốt điểm danh và kết quả.'
                    : 'Đang trong thời gian điểm danh hợp lệ.')}
              </p>
            </div>
            {!isReceptionOnly && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setActiveStep('results')}
              >
                Tiếp sang Bước 2: Ghi kết quả →
              </Button>
            )}
          </div>

          {isLoading || (selectedSessionId !== '' && !datasetReady && !loadFailed) ? (
            <p
              role="status"
              className="py-[20px] text-center font-sans text-[14px] text-text-muted"
              data-testid="session-loading"
            >
              Đang tải danh sách điểm danh...
            </p>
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
            <div className="overflow-x-auto">
              <div className="mb-[10px] flex flex-wrap items-center justify-between gap-[8px]">
                <p className="font-sans text-[12px] text-text-muted" data-testid="attendance-progress">
                  Đã đánh dấu {markedRows.length}/{attendanceRows.length} học viên
                  {unmarkedCount > 0 ? ` · ${unmarkedCount} học viên chưa điểm danh` : ''}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!canSaveAttendance || unmarkedCount === 0}
                  onClick={handleMarkAllPresent}
                >
                  {markedRows.length === 0 ? 'Tất cả có mặt' : `Số còn lại có mặt (${unmarkedCount})`}
                </Button>
              </div>
              <table className="w-full border-collapse text-left font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border-default text-[11px] uppercase text-text-muted">
                    <th className="py-[10px] pr-[12px]">Học viên</th>
                    <th className="py-[10px] px-[10px]">Trạng thái điểm danh</th>
                    {!isReceptionOnly && <th className="py-[10px] pl-[10px] text-right">Hồ sơ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {attendanceRows.map((row, idx) => (
                    <tr key={row.memberId}>
                      <td className="py-[12px] pr-[12px]">
                        <p className="font-medium text-text-primary">{row.memberName}</p>
                        <p className="font-mono text-[11px] text-text-muted">{row.memberCode}</p>
                      </td>
                      <td className="py-[12px] px-[10px]">
                        <div className="flex flex-wrap gap-[6px]">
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
                              disabled={!canSaveAttendance}
                              aria-pressed={row.status === opt.id}
                              onClick={() => {
                                setAttendanceRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, status: opt.id } : r)),
                                )
                              }}
                              className={`cursor-pointer min-h-[36px] rounded-[4px] border px-[12px] py-[5px] text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                                row.status === opt.id
                                  ? opt.activeCls
                                  : 'border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                          {row.status === null && (
                            <span className="self-center font-sans text-[12px] text-text-muted">
                              Chưa điểm danh
                            </span>
                          )}
                        </div>
                      </td>
                      {!isReceptionOnly && (
                        <td className="py-[12px] pl-[10px] text-right">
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
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!attendanceEditable && isManager && (
            <label className="flex flex-col gap-[6px]">
              <span className="font-sans text-[12px] font-semibold uppercase text-amber-400">
                Lý do Quản lý sửa sau hạn chốt (bắt buộc) *
              </span>
              <input
                type="text"
                value={attendanceOverrideReason}
                onChange={(e) => setAttendanceOverrideReason(e.target.value)}
                placeholder="Nhập lý do điều chỉnh điểm danh sau hạn chốt..."
                className="h-[40px] rounded-[6px] border border-amber-500/50 bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary"
              />
            </label>
          )}

          {confirmIncomplete && (
            <div
              role="alertdialog"
              aria-label="Xác nhận lưu điểm danh chưa đầy đủ"
              className="flex flex-col gap-[10px] rounded-[6px] border border-status-warning bg-bg-elevated p-[14px]"
            >
              <p className="font-sans text-[13px] text-text-primary">
                Còn {unmarkedCount} học viên chưa được điểm danh. Chỉ {markedRows.length} học viên
                đã đánh dấu sẽ được lưu; các học viên còn lại giữ nguyên trạng thái chưa điểm danh.
              </p>
              <div className="flex flex-wrap justify-end gap-[8px]">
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

          <div className="flex flex-wrap items-center justify-end gap-[10px] border-t border-border-default pt-[14px]">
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
        </section>
      )}

      {/* STEP 2: SESSION RESULTS (C03 — Completion 1-5 + Dynamic Metrics) */}
      {!isReceptionOnly && activeStep === 'results' && (
        <section className="flex flex-col gap-[16px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
          <div className="flex flex-wrap items-center justify-between gap-[10px]">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                Ghi kết quả từng học viên
              </h2>
              <p className="font-sans text-[12px] text-text-muted">
                Chấm mức hoàn thành (1–5) và nhập chỉ số (tốc độ, mức tạ, số hiệp...) cho học viên có mặt hoặc đi trễ.
                Học viên vắng hoặc chưa điểm danh không có kết quả và dữ liệu đã lưu của họ được giữ nguyên.
              </p>
              {lockMessage && (
                <p className="font-sans text-[12px] text-status-warning" role="status">
                  {lockMessage}
                </p>
              )}
            </div>
            {canSendMessage && (
              <div className="flex items-center gap-[8px]">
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
            <p
              role="status"
              className="py-[20px] text-center font-sans text-[14px] text-text-muted"
              data-testid="session-results-unavailable"
            >
              {loadFailed
                ? 'Không tải được dữ liệu buổi học này nên chưa thể ghi kết quả. Quay lại Bước 1 để thử tải lại.'
                : 'Đang tải dữ liệu buổi học...'}
            </p>
          ) : resultRows.length === 0 ? (
            <p className="py-[20px] text-center font-sans text-[14px] text-text-muted">
              Chưa có học viên có mặt hoặc đi trễ trong buổi này. Hãy lưu điểm danh ở Bước 1 trước.
            </p>
          ) : (
            <div className="flex flex-col gap-[14px]">
              {resultRows.map((row, rowIdx) => (
                <div
                  key={row.memberId}
                  className="flex flex-col gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[16px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-[10px]">
                    <div className="flex items-center gap-[10px]">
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
                        Mở C06
                      </Button>
                    </div>

                    <div className="flex items-center gap-[6px]">
                      <span className="font-sans text-[12px] text-text-muted">Mức hoàn thành:</span>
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
                              prev.map((r, i) =>
                                i === rowIdx ? { ...r, completionLevel: lvl } : r,
                              ),
                            )
                          }
                          className={`h-[32px] w-[32px] cursor-pointer rounded-[4px] border font-mono text-[13px] font-bold disabled:opacity-50 ${
                            row.completionLevel === lvl
                              ? 'border-brand-orange bg-brand-orange text-text-inverse'
                              : 'border-border-default bg-bg-surface text-text-secondary'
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
                        prev.map((r, i) => (i === rowIdx ? { ...r, notes: val } : r)),
                      )
                    }}
                    className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[10px] font-sans text-[13px] text-text-primary disabled:opacity-50"
                  />

                  {/* Dynamic metrics */}
                  <div className="flex flex-col gap-[8px]">
                    <div className="flex items-center justify-between">
                      <span className="font-sans text-[11px] font-semibold uppercase text-text-muted">
                        Chỉ số buổi tập ({row.metrics.length})
                      </span>
                      <button
                        type="button"
                        disabled={!canSaveResults || row.metrics.length >= METRICS_PER_MEMBER_MAX}
                        onClick={() =>
                          setResultRows((prev) =>
                            prev.map((r, i) =>
                              i === rowIdx
                                ? {
                                    ...r,
                                    metrics: [...r.metrics, { name: '', value: '', unit: '' }],
                                  }
                                : r,
                            ),
                          )
                        }
                        className="cursor-pointer font-sans text-[12px] font-semibold text-brand-orange hover:underline disabled:opacity-50"
                      >
                        + Thêm chỉ số
                      </button>
                    </div>

                    {row.metrics.map((metric, mIdx) => (
                      <div key={mIdx} className="grid grid-cols-12 gap-[8px]">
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
                              prev.map((r, i) =>
                                i === rowIdx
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
                          className="col-span-5 h-[34px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] font-sans text-[12px] text-text-primary"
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
                              prev.map((r, i) =>
                                i === rowIdx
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
                          className="col-span-3 h-[34px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] font-mono text-[12px] text-text-primary"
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
                              prev.map((r, i) =>
                                i === rowIdx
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
                          className="col-span-3 h-[34px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] font-sans text-[12px] text-text-primary"
                        />
                        <button
                          type="button"
                          disabled={!canSaveResults}
                          onClick={() =>
                            setResultRows((prev) =>
                              prev.map((r, i) =>
                                i === rowIdx
                                  ? { ...r, metrics: r.metrics.filter((_, j) => j !== mIdx) }
                                  : r,
                              ),
                            )
                          }
                          className="col-span-1 cursor-pointer rounded-[4px] border border-rose-500/30 text-[12px] text-rose-400 hover:bg-rose-500/10"
                        >
                          ×
                        </button>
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

          {unsavedDraftNames.length > 0 && (
            <div
              role="status"
              data-testid="c03-unsaved-drafts"
              className="rounded-[6px] border border-status-warning p-[12px] font-sans text-[12px] text-status-warning"
            >
              Chưa lưu: {unsavedDraftNames.join(', ')} đã có ghi chú hoặc chỉ số nhưng chưa chấm mức hoàn thành (1–5).
              Hệ thống chỉ lưu kết quả khi có mức hoàn thành, nên phần đã nhập được giữ lại dưới dạng bản nháp.
            </div>
          )}

          {resultErrors.length > 0 && (
            <div role="alert" className="rounded-[6px] border border-status-danger p-[12px]">
              <ul className="list-disc pl-[18px] font-sans text-[12px] text-status-danger">
                {resultErrors.map((msg) => (
                  <li key={msg}>{msg}</li>
                ))}
              </ul>
            </div>
          )}

          {!resultsEditable && isManager && (
            <label className="flex flex-col gap-[6px]">
              <span className="font-sans text-[12px] font-semibold uppercase text-amber-400">
                Lý do Quản lý sửa kết quả sau hạn chốt (bắt buộc) *
              </span>
              <input
                type="text"
                value={resultsOverrideReason}
                onChange={(e) => setResultsOverrideReason(e.target.value)}
                className="h-[40px] rounded-[6px] border border-amber-500/50 bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-[10px] border-t border-border-default pt-[14px]">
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
        </section>
      )}

      {/* STEP 3: MESSAGES & HOMEWORK (C07) */}
      {!isReceptionOnly && activeStep === 'messages' && (
        <section className="flex flex-col gap-[16px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
          <div className="flex flex-wrap items-center justify-between gap-[10px]">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                Tin nhắn &amp; Bài tập về nhà của lớp
              </h2>
              <p className="font-sans text-[12px] text-text-muted">
                {canSendMessage
                  ? 'Gửi thông báo hoặc bài tập về nhà ngay sau buổi tập (tùy chọn gửi kèm email).'
                  : 'Chỉ xem: chỉ Huấn luyện viên phụ trách mới được gửi thông báo hoặc bài tập về nhà.'}
              </p>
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
            <p className="py-[20px] text-center font-sans text-[14px] text-text-muted">
              Chưa có tin nhắn hoặc bài tập về nhà nào cho lớp này.
            </p>
          ) : (
            <ul className="flex flex-col gap-[10px]">
              {messages.map((msg) => (
                <li
                  key={msg.id}
                  className="flex flex-col gap-[6px] rounded-[6px] border border-border-default bg-bg-elevated p-[14px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-[8px]">
                    <div className="flex items-center gap-[8px]">
                      <span
                        className={`rounded-[4px] px-[8px] py-[2px] font-sans text-[11px] font-semibold uppercase ${
                          msg.isHomework
                            ? 'bg-brand-orange/20 text-brand-orange'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {msg.isHomework ? 'Bài tập về nhà' : 'Thông báo'}
                      </span>
                      <strong className="font-sans text-[14px] text-text-primary">
                        {msg.title}
                      </strong>
                    </div>
                    <span className="font-mono text-[11px] text-text-muted">
                      {formatDateTimeVn(msg.sentAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap font-sans text-[13px] text-text-secondary">
                    {msg.content}
                  </p>
                  <p className="font-sans text-[11px] text-text-muted">
                    {msg.isClassWide ? 'Gửi cả lớp' : 'Gửi riêng học viên'}
                    {msg.dueDate ? ` · Hạn nộp: ${formatDateVn(msg.dueDate)}` : ''}
                    {msg.sendEmail ? ' · Có gửi kèm email' : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {canSendMessage && isMessageModalOpen && selectedClass && (
        <SendClassMessageModal
          classId={selectedClass.id}
          className={selectedClass.name}
          roster={selectedClass.roster}
          onClose={() => setIsMessageModalOpen(false)}
          onSent={(sent) => setMessages((prev) => [sent, ...prev])}
        />
      )}
    </div>
  )

  if (role === USER_ROLE.Coach && !isReceptionOnly) {
    return (
      <CoachPortalLayout
        activeNav="sessions"
        badgeText="ĐIỂM DANH, KẾT QUẢ & BTVN"
        title="Điều hành buổi học liền mạch"
        subtitle="Điểm danh học viên, chấm mức hoàn thành 1–5 kèm chỉ số động và gửi bài tập về nhà ngay trên cùng một màn hình."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
        headerAction={
          canSendMessage && selectedClass ? (
            <Button
              type="button"
              variant="primary"
              onClick={() => openMessageModal()}
            >
              + GỬI BTVN / TIN NHẮN
            </Button>
          ) : undefined
        }
      >
        {workspaceContent}
      </CoachPortalLayout>
    )
  }

  return (
    <>
      <div className="mb-[20px] flex flex-col gap-[6px] border-b border-border-default pb-[16px]">
        <p className="font-sans text-[12px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
          {isReceptionOnly ? 'LỄ TÂN ĐIỂM DANH HỘ' : 'ĐIỂM DANH & KẾT QUẢ'}
        </p>
        <h1 className="font-display text-[28px] font-bold uppercase text-text-primary sm:text-[34px]">
          {isReceptionOnly ? 'Điểm danh hộ buổi học' : 'Điểm danh & Kết quả buổi học'}
        </h1>
      </div>
      {workspaceContent}
    </>
  )
}
