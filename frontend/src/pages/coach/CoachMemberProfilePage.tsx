import { normalizeSearch } from '@/utils/normalizeSearch'
import { managementRow } from '@/components/management/managementPresentation'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { AlertTriangle, Eye, Pencil, Search, Trash2, UserRound, Users, X } from 'lucide-react'
import { motion } from 'motion/react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementTable, TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import {
  createProgressNoteApi,
  deleteProgressNoteApi,
  getClassMemberProfileApi,
  getClassProgressNotesApi,
  listStaffClassesWithDetailsApi,
  updateProgressNoteApi,
  type ClassMemberProfileDto,
  type StaffClassDetailDto,
} from '@/features/training/api/staffTrainingApi'
import {
  createBodyMeasurementApi,
  deleteBodyMeasurementApi,
  getBodyMeasurementsApi,
  updateBodyMeasurementApi,
  type BackendBodyMeasurementDto,
  type BackendProgressNoteDto,
} from '@/features/training/api/trainingApi'
import { SendClassMessageModal } from '@/features/training/components/SendClassMessageModal'
import {
  buildMeasurementPayload,
  emptyMeasurementForm,
  MEASUREMENT_FIELDS,
  MEASUREMENT_NOTE_MAX,
  measurementFormFrom,
  type MeasurementFieldKey,
  type MeasurementFormValues,
} from '@/features/training/utils/bodyMeasurementForm'
import { PAR_Q_QUESTIONS } from '@/features/members/types/memberProfile.types'
import { formatDateTimeVn, formatDateVn, todayIso } from '@/utils/date'
import { formatGenderVn } from '@/utils/enumLabels'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

export interface CoachMemberProfilePageProps {
  initialClassId?: string
  initialMemberId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'HV'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

/**
 * Screen: C06 · Hồ sơ học viên trong lớp (PAR-Q+, Chỉ số cơ thể + thêm/sửa/xóa, Nhận xét tiến độ, C07)
 * UC45, UC46, UC50
 */
export function CoachMemberProfilePage({
  initialClassId,
  initialMemberId,
  onNavigate,
  onLoggedOut,
}: CoachMemberProfilePageProps) {
  const { session } = useAuth()
  const { showToast } = useToast()

  const [classes, setClasses] = useState<StaffClassDetailDto[]>([])
  const [classesLoading, setClassesLoading] = useState(true)
  const [selectedClassId, setSelectedClassId] = useState(initialClassId ?? '')
  const [selectedMemberId, setSelectedMemberId] = useState(initialMemberId ?? '')
  const [rosterSearch, setRosterSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'notes' | 'measurements'>('notes')

  const [profile, setProfile] = useState<ClassMemberProfileDto | null>(null)
  const [notes, setNotes] = useState<BackendProgressNoteDto[]>([])
  const [measurements, setMeasurements] = useState<BackendBodyMeasurementDto[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false)
  /** FR-4.11: only the Coach writes (messages, progress notes, body measurements). Manager keeps read-only access. */
  const { hasPermission } = usePortalPermissionCheck()
  const isCoachUser = session?.user.role === USER_ROLE.Coach
  const canViewInjury = hasPermission('injury.view')
  const canViewHealth = hasPermission('health.view')
  const canWriteProgressNote = isCoachUser && hasPermission('progress.note')
  const canRecordHealth = isCoachUser && hasPermission('health.record')
  const canSendMessage = isCoachUser && hasPermission('message.send')
  /**
   * Each read endpoint has its own permission (backend): the member profile needs progress.note, health.view or
   * injury.view; progress notes need progress.note; body measurements need health.view (health.record only writes).
   * A request is only sent when its own permission is held, so a route permission such as message.send alone never
   * produces a 403 round trip.
   */
  const canReadProfile = canViewInjury || canViewHealth || hasPermission('progress.note')
  const canReadNotes = hasPermission('progress.note')
  const canReadMeasurements = canViewHealth
  const showNotesTab = canReadNotes
  const showMeasurementsTab = canReadMeasurements || canRecordHealth
  const effectiveTab: 'notes' | 'measurements' | null =
    activeTab === 'notes' && showNotesTab
      ? 'notes'
      : activeTab === 'measurements' && showMeasurementsTab
        ? 'measurements'
        : showNotesTab
          ? 'notes'
          : showMeasurementsTab
            ? 'measurements'
            : null

  // Progress note form
  const [newNoteContent, setNewNoteContent] = useState('')
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null)
  const [editingNoteContent, setEditingNoteContent] = useState('')
  const [isSavingNote, setIsSavingNote] = useState(false)

  // Body measurement form
  const [editingMeasureId, setEditingMeasureId] = useState<number | null>(null)
  const [measureForm, setMeasureForm] = useState<MeasurementFormValues>(() =>
    emptyMeasurementForm(todayIso()),
  )
  const [measureErrors, setMeasureErrors] = useState<
    Partial<Record<MeasurementFieldKey | 'form', string>>
  >({})
  // Clock used for the 24h edit window; refreshed every minute so buttons lock without a reload.
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const [parqOpen, setParqOpen] = useState(false)
  const [viewingMeasure, setViewingMeasure] = useState<BackendBodyMeasurementDto | null>(null)
  const [deletingNoteId, setDeletingNoteId] = useState<number | null>(null)
  const [deletingMeasureId, setDeletingMeasureId] = useState<number | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSavingMeasure, setIsSavingMeasure] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [memberLoading, setMemberLoading] = useState(false)
  const [memberLoadError, setMemberLoadError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [listReloadTick, setListReloadTick] = useState(0)

  /**
   * Everything the coach types or opens belongs to ONE (class, member) context. The key below is
   * the single source of truth: drafts are stored per key, and every async result is compared with
   * the key that is current when it arrives, so nothing can leak to another member.
   */
  const contextRef = useRef(`${initialClassId ?? ''}:${initialMemberId ?? ''}`)
  const draftsRef = useRef<Record<string, { note: string; measure: MeasurementFormValues }>>({})
  const contextKeyOf = (classId: string, memberId: string) => `${classId}:${memberId}`

  const selectContext = (classId: string, memberId: string) => {
    const nextKey = contextKeyOf(classId, memberId)
    const prevKey = contextRef.current
    if (nextKey === prevKey) return
    draftsRef.current[prevKey] = { note: newNoteContent, measure: measureForm }
    const next = draftsRef.current[nextKey]
    contextRef.current = nextKey
    setSelectedClassId(classId)
    setSelectedMemberId(memberId)
    setNewNoteContent(next?.note ?? '')
    setMeasureForm(next?.measure ?? emptyMeasurementForm(todayIso()))
    setMeasureErrors({})
    setEditingNoteId(null)
    setEditingNoteContent('')
    setEditingMeasureId(null)
    setDeletingNoteId(null)
    setDeletingMeasureId(null)
    // Never show the previous member's data under the new member.
    setMemberLoading(false)
    setProfile(null)
    setNotes([])
    setMeasurements([])
    setErrorMsg(null)
    setMemberLoadError(null)
    setMemberLoading(Boolean(classId && memberId))
  }
  const selectContextRef = useRef(selectContext)
  useEffect(() => {
    selectContextRef.current = selectContext
  })

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setClassesLoading(true)
      const coachId = session?.user.role === USER_ROLE.Coach ? session.user.id : undefined
      void listStaffClassesWithDetailsApi(coachId, controller.signal)
        .then((list) => {
          if (!controller.signal.aborted) {
            setClasses(list)
            setClassesLoading(false)
            setListError(null)
            const firstClass =
              (initialClassId ? list.find((c) => String(c.id) === initialClassId) : undefined) ??
              list[0]
            // A retry must keep the coach's current selection; only an empty selection gets the first member.
            const hasSelection = !contextRef.current.endsWith(':') && !contextRef.current.startsWith(':')
            if (firstClass && !hasSelection) {
              const firstMember =
                (initialMemberId
                  ? firstClass.roster.find((m) => String(m.memberId) === initialMemberId)
                  : undefined) ?? firstClass.roster[0]
              selectContextRef.current(
                String(firstClass.id),
                firstMember ? String(firstMember.memberId) : '',
              )
            }
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setClassesLoading(false)
            setListError(
              err instanceof Error ? err.message : 'Không tải được danh sách lớp phụ trách.',
            )
          }
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [initialClassId, initialMemberId, session, listReloadTick])

  const selectedClass = useMemo(
    () => classes.find((c) => String(c.id) === selectedClassId) ?? null,
    [classes, selectedClassId],
  )

  const roster = useMemo(() => selectedClass?.roster ?? [], [selectedClass])

  const recipient = roster.find(member => String(member.memberId) === selectedMemberId)
  const matchesSearch = (member: (typeof roster)[number], query: string) =>
    normalizeSearch(member.memberName).includes(query) ||
    normalizeSearch(member.memberCode ?? `HV-${member.memberId}`).includes(query)
  const filteredRoster = roster.filter(member => matchesSearch(member, normalizeSearch(rosterSearch)))

  const loadMemberData = useCallback(
    async (signal?: AbortSignal) => {
      if (!selectedClassId || !selectedMemberId) return
      const requestedKey = contextKeyOf(selectedClassId, selectedMemberId)
      setErrorMsg(null)
      setMemberLoadError(null)
      setMemberLoading(true)
      try {
        const [prof, notesRes, measRes] = await Promise.all([
          canReadProfile
            ? getClassMemberProfileApi(selectedClassId, selectedMemberId, signal)
            : Promise.resolve(null),
          canReadNotes
            ? getClassProgressNotesApi(
                selectedClassId,
                { memberId: selectedMemberId, page: 1, pageSize: 30 },
                signal,
              )
            : Promise.resolve(null),
          canReadMeasurements
            ? getBodyMeasurementsApi(selectedMemberId, undefined, signal)
            : Promise.resolve([]),
        ])
        if (signal?.aborted || contextRef.current !== requestedKey) return
        setProfile(prof)
        setNotes(notesRes?.items ?? [])
        setMeasurements(measRes ?? [])
        setMemberLoading(false)
      } catch (err) {
        if (signal?.aborted || contextRef.current !== requestedKey) return
        setMemberLoadError(err instanceof Error ? err.message : 'Không thể tải hồ sơ học viên.')
        setMemberLoading(false)
      }
    },
    [canReadMeasurements, canReadNotes, canReadProfile, selectedClassId, selectedMemberId],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadMemberData(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadMemberData, reloadTick])

  const handleAddNote = async (event: FormEvent) => {
    event.preventDefault()
    if (!canWriteProgressNote || !selectedClassId || !selectedMemberId || !newNoteContent.trim() || isSavingNote) return
    // The draft on screen belongs to this context; capture it so a later member switch cannot change the target.
    const ctx = contextRef.current
    const classIdAtSubmit = selectedClassId
    const memberIdAtSubmit = selectedMemberId
    const contentAtSubmit = newNoteContent.trim()
    setIsSavingNote(true)
    setErrorMsg(null)
    try {
      const created = await createProgressNoteApi(classIdAtSubmit, {
        memberId: Number(memberIdAtSubmit),
        content: contentAtSubmit,
      })
      if (contextRef.current === ctx) {
        setNotes((prev) => [created, ...prev])
        setNewNoteContent('')
      } else {
        delete draftsRef.current[ctx]
      }
      showToast({ variant: 'success', title: 'Đã lưu nhận xét tiến độ' })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể lưu nhận xét.'
      // The draft stays in its own context (state if still open, otherwise the per-context store).
      if (contextRef.current === ctx) setErrorMsg(message)
      else showToast({ variant: 'error', title: 'Không lưu được nhận xét', description: message })
    } finally {
      setIsSavingNote(false)
    }
  }

  const handleSaveEditNote = async () => {
    if (!canWriteProgressNote || !editingNoteId || !editingNoteContent.trim() || isSavingNote) return
    const ctx = contextRef.current
    const noteId = editingNoteId
    setIsSavingNote(true)
    try {
      const updated = await updateProgressNoteApi(noteId, {
        content: editingNoteContent.trim(),
      })
      if (contextRef.current === ctx) {
        setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)))
        setEditingNoteId(null)
        setEditingNoteContent('')
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể sửa nhận xét.'
      if (contextRef.current === ctx) setErrorMsg(message)
      else showToast({ variant: 'error', title: 'Không sửa được nhận xét', description: message })
    } finally {
      setIsSavingNote(false)
    }
  }

  const handleDeleteNote = async (id: number) => {
    if (!canWriteProgressNote || isDeleting) return
    const ctx = contextRef.current
    setIsDeleting(true)
    try {
      await deleteProgressNoteApi(id)
      if (contextRef.current === ctx) {
        setNotes((prev) => prev.filter((n) => n.id !== id))
        setDeletingNoteId(null)
      }
      showToast({ variant: 'info', title: 'Đã xóa nhận xét tiến độ' })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể xóa nhận xét.'
      if (contextRef.current === ctx) {
        setErrorMsg(message)
        setDeletingNoteId(null)
      } else {
        showToast({ variant: 'error', title: 'Không xóa được nhận xét', description: message })
      }
    } finally {
      setIsDeleting(false)
    }
  }

  /** Mirrors the server rule: only the author, and only within 24h of creation. The server still enforces it. */
  const canModifyNote = (n: BackendProgressNoteDto): boolean => {
    if (!canWriteProgressNote || String(n.coachId) !== String(session?.user.id)) return false
    return nowMs - new Date(n.createdAt).getTime() <= 24 * 60 * 60 * 1000
  }

  const resetMeasureForm = () => {
    setEditingMeasureId(null)
    setMeasureForm(emptyMeasurementForm(todayIso()))
    setMeasureErrors({})
  }

  const handleSaveMeasurement = async (event: FormEvent) => {
    event.preventDefault()
    if (!canRecordHealth || !selectedMemberId || isSavingMeasure) return
    const { payload, errors } = buildMeasurementPayload(measureForm)
    setMeasureErrors(errors)
    if (!payload) return
    const ctx = contextRef.current
    const memberIdAtSubmit = selectedMemberId
    const measureIdAtSubmit = editingMeasureId
    setIsSavingMeasure(true)
    setErrorMsg(null)
    try {
      const saved = measureIdAtSubmit
        ? await updateBodyMeasurementApi(measureIdAtSubmit, payload)
        : await createBodyMeasurementApi(memberIdAtSubmit, payload)
      if (contextRef.current === ctx) {
        setMeasurements((prev) =>
          measureIdAtSubmit ? prev.map((m) => (m.id === measureIdAtSubmit ? saved : m)) : [saved, ...prev],
        )
        resetMeasureForm()
      } else {
        delete draftsRef.current[ctx]
      }
      showToast({
        variant: 'success',
        title: measureIdAtSubmit
          ? 'Đã cập nhật lần đo chỉ số cơ thể'
          : 'Đã thêm lần đo chỉ số cơ thể mới',
      })
    } catch (err) {
      // The form keeps every value so the coach can fix the problem and retry (only inside this context).
      const message = err instanceof Error ? err.message : 'Không thể lưu chỉ số cơ thể.'
      if (contextRef.current === ctx) setErrorMsg(message)
      else showToast({ variant: 'error', title: 'Không lưu được chỉ số cơ thể', description: message })
    } finally {
      setIsSavingMeasure(false)
    }
  }

  const handleDeleteMeasurement = async (id: number) => {
    if (!canRecordHealth || isDeleting) return
    const ctx = contextRef.current
    setIsDeleting(true)
    try {
      await deleteBodyMeasurementApi(id)
      if (contextRef.current === ctx) {
        setMeasurements((prev) => prev.filter((m) => m.id !== id))
        setDeletingMeasureId(null)
      }
      showToast({ variant: 'info', title: 'Đã xóa lần đo chỉ số cơ thể' })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể xóa lần đo này.'
      if (contextRef.current === ctx) {
        setErrorMsg(message)
        setDeletingMeasureId(null)
      } else {
        showToast({ variant: 'error', title: 'Không xóa được lần đo', description: message })
      }
    } finally {
      setIsDeleting(false)
    }
  }

  const latestMeasurement = measurements[0] ?? null

  return (
    <CoachPortalLayout
      activeNav="member-profile"
      title="Hồ Sơ Học Viên"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        canSendMessage && selectedClass && recipient ? (
          <Button type="button" variant="primary" onClick={() => setIsMessageModalOpen(true)}>
            Gửi tin / BTVN riêng · {recipient.memberName}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-5">
        {listError && (
          <InlineBanner
            variant="error"
            title="Không tải được danh sách lớp"
            description={listError}
            actionLabel="Thử lại"
            onAction={() => {
              setListError(null)
              setListReloadTick((t) => t + 1)
            }}
          />
        )}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Left Column — Class & Student Roster Panel */}
          <aside className="flex flex-col overflow-hidden rounded-xl border border-border-default bg-bg-card backdrop-blur-md lg:sticky lg:top-6">
            {/* Class selector & Roster search */}
            <div className="flex flex-col gap-3 border-b border-white/[0.07] p-4">
              <label className="flex flex-col gap-1.5 font-sans text-[12px] font-medium text-text-secondary">
                <span>Lớp học</span>
                <Select
                  value={selectedClassId}
                  disabled={classesLoading || classes.length === 0}
                  onChange={(e) => {
                    const nextCid = e.target.value
                    const cls = classes.find((c) => String(c.id) === nextCid)
                    setRosterSearch('')
                    selectContext(nextCid, cls?.roster[0] ? String(cls.roster[0].memberId) : '')
                  }}
                  className="h-[38px] w-full rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                >
                  {classes.length === 0 ? (
                    <option value="">
                      {classesLoading ? 'Đang tải lớp học...' : 'Chưa có lớp phụ trách'}
                    </option>
                  ) : (
                    classes.map((cls) => (
                      <option key={cls.id} value={String(cls.id)}>
                        {cls.name}
                      </option>
                    ))
                  )}
                </Select>
              </label>

              {/* Accessible native fallback select synced with roster for keyboard/automation compatibility */}
              <label className="sr-only">
                <span>Học viên trong lớp</span>
                <select
                  tabIndex={-1}
                  value={selectedMemberId}
                  onChange={(e) => selectContext(selectedClassId, e.target.value)}
                >
                  <option value="">Chọn học viên</option>
                  {filteredRoster.map((m) => (
                    <option key={m.memberId} value={String(m.memberId)}>
                      {m.memberName} ({m.memberCode ?? `HV-${m.memberId}`})
                    </option>
                  ))}
                </select>
              </label>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => {
                    const next = e.target.value
                    setRosterSearch(next)
                    if (!roster.some(m => String(m.memberId) === selectedMemberId && matchesSearch(m, normalizeSearch(next)))) {
                      selectContext(selectedClassId, '')
                      setIsMessageModalOpen(false)
                    }
                  }}
                  placeholder="Tìm học viên theo tên, mã HV..."
                  aria-label="Tìm học viên theo tên hoặc mã học viên"
                  disabled={classesLoading || roster.length === 0}
                  className="h-[36px] w-full rounded-lg border border-white/[0.09] bg-[#0b0d12] pr-8 pl-8 font-sans text-[12.5px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none disabled:opacity-50"
                />
                {rosterSearch && (
                  <button
                    type="button"
                    onClick={() => setRosterSearch('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute top-1/2 right-2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:bg-white/[0.06] hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Roster header */}
            <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.015] px-4 py-2.5">
              <span className="font-sans text-[12px] font-semibold tabular-nums text-text-secondary">
                Học viên ({roster.length})
              </span>
              {rosterSearch.trim() && roster.length > 0 && (
                <span className="font-sans text-xs tabular-nums text-text-muted">
                  {filteredRoster.length} kết quả
                </span>
              )}
            </div>

            {/* Roster body */}
            <div className="max-h-[340px] overflow-y-auto p-2 lg:max-h-[calc(100vh-260px)]">
              {classesLoading ? (
                <div className="flex flex-col gap-1.5 p-1" aria-label="Đang tải danh sách học viên">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="flex animate-pulse items-center gap-3 rounded-lg px-2.5 py-2"
                    >
                      <div className="h-9 w-9 shrink-0 rounded-full bg-white/[0.07]" />
                      <div className="flex flex-1 flex-col gap-1.5">
                        <div className="h-3.5 w-3/4 rounded bg-white/[0.08]" />
                        <div className="h-2.5 w-1/3 rounded bg-white/[0.05]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : classes.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <Users className="h-6 w-6 text-text-muted/70" aria-hidden="true" />
                  <p className="font-sans text-[12.5px] text-text-muted">
                    Chưa có lớp học nào được phân công.
                  </p>
                </div>
              ) : roster.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <Users className="h-6 w-6 text-text-muted/70" aria-hidden="true" />
                  <p className="font-sans text-[12.5px] text-text-muted">
                    Lớp này chưa có học viên đăng ký.
                  </p>
                </div>
              ) : filteredRoster.length === 0 ? (
                <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
                  <Search className="h-5 w-5 text-text-muted/70" aria-hidden="true" />
                  <p className="font-sans text-[12.5px] text-text-muted">
                    Không tìm thấy học viên phù hợp.
                  </p>
                  <button
                    type="button"
                    onClick={() => setRosterSearch('')}
                    className="cursor-pointer font-sans text-[12px] font-medium text-brand-orange hover:underline"
                  >
                    Xóa tìm kiếm
                  </button>
                </div>
              ) : (
                <ul
                  role="listbox"
                  aria-label="Danh sách học viên trong lớp"
                  className="flex flex-col gap-1"
                >
                  {filteredRoster.map((m) => {
                    const memberIdStr = String(m.memberId)
                    const isSelected = memberIdStr === selectedMemberId
                    const code = m.memberCode ?? `HV-${m.memberId}`
                    return (
                      <li key={m.memberId} role="presentation">
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => selectContext(selectedClassId, memberIdStr)}
                          className={`relative flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-lg border px-3 py-2.5 text-left transition-colors ${
                            isSelected
                              ? 'border-brand-orange/45 bg-brand-orange/10'
                              : 'border-transparent bg-transparent hover:border-white/[0.07] hover:bg-white/[0.03]'
                          }`}
                        >
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-brand-orange"
                            />
                          )}
                          <span
                            aria-hidden="true"
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-sans text-[12px] font-bold tracking-wide ${
                              isSelected
                                ? 'bg-brand-orange/20 text-brand-orange'
                                : 'bg-white/[0.06] text-text-secondary'
                            }`}
                          >
                            {getInitials(m.memberName)}
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="flex items-center gap-1.5">
                              <span
                                className={`truncate font-sans text-[13px] font-semibold ${
                                  isSelected ? 'text-text-primary' : 'text-text-primary/90'
                                }`}
                              >
                                {m.memberName}
                              </span>
                              {canViewInjury && m.hasHealthFlag && (
                                <AlertTriangle
                                  className="h-3.5 w-3.5 shrink-0 text-status-warning"
                                  aria-label="Có cảnh báo sức khỏe PAR-Q+"
                                />
                              )}
                            </span>
                            <span className="truncate font-sans text-xs tabular-nums text-text-muted">
                              {code}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </aside>

          {/* Right Column — Student Detail Workspace */}
          <div className="flex min-w-0 flex-col gap-5">
            {memberLoadError && (
              <InlineBanner
                variant="error"
                title="Không tải được hồ sơ học viên"
                description={memberLoadError}
                actionLabel="Thử lại"
                onAction={() => setReloadTick((t) => t + 1)}
              />
            )}
            {memberLoading && !memberLoadError && (
              <DetailPanelSkeleton sections={3} label="Đang tải hồ sơ học viên..." />
            )}
            {errorMsg && (
              <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />
            )}

            {!classesLoading && !memberLoading && !memberLoadError && !selectedMemberId && (
              <section className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-border-default bg-bg-card px-6 py-14 text-center backdrop-blur-md">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.05] text-text-muted">
                  <UserRound className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="font-sans text-[14px] font-medium text-text-primary">
                  {classes.length === 0
                    ? 'Chưa có lớp học nào được phân công'
                    : roster.length === 0
                      ? 'Lớp học hiện tại chưa có học viên'
                      : 'Chọn một học viên để xem hồ sơ'}
                </p>
                <p className="max-w-sm font-sans text-[12.5px] text-text-muted">
                  {roster.length > 0
                    ? 'Nhấn vào tên học viên ở danh sách bên trái để xem thông tin sức khỏe PAR-Q+, nhận xét tiến độ và chỉ số cơ thể.'
                    : 'Khi có học viên đăng ký vào lớp, danh sách sẽ hiển thị ở cột bên trái.'}
                </p>
              </section>
            )}

            {/* Without any profile permission the page still names the member from the roster, with no health data. */}
            {!profile && !canReadProfile && selectedMemberId && !memberLoading && !memberLoadError && (
              <section
                data-testid="c06-profile-restricted"
                className="flex flex-col gap-1.5 rounded-xl border border-border-default bg-bg-card p-5 backdrop-blur-md"
              >
                <h2 className="text-section-heading font-semibold text-text-primary">
                  {recipient?.memberName ?? 'Học viên'}
                </h2>
                <p className="font-sans text-[12.5px] text-text-muted">
                  Tài khoản của bạn chưa được cấp quyền xem thông tin hồ sơ, nhận xét hoặc chỉ số của học viên.
                </p>
              </section>
            )}

            {/* Member Summary & PAR-Q+ Warning Banner */}
            {profile && (
              <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24 }}
                className="flex flex-col gap-3.5 rounded-xl border border-border-default bg-bg-card p-5 backdrop-blur-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-section-heading font-semibold text-text-primary">
                      {profile.fullName}{' '}
                      <span className="whitespace-nowrap font-sans text-[13px] text-brand-orange">
                        ({profile.memberCode ?? `HV-${profile.memberId}`})
                      </span>
                    </h2>
                    <p className="mt-1 font-sans text-[13px] text-text-secondary">
                      {formatGenderVn(profile.gender)} · {profile.age ? `${profile.age} tuổi` : '—'} · Mục tiêu:{' '}
                      <strong className="text-text-primary">
                        {profile.trainingGoal ?? 'Chưa cập nhật'}
                      </strong>
                    </p>
                  </div>
                  {latestMeasurement && (
                    <div className="inline-grid shrink-0 grid-cols-2 divide-x divide-white/[0.07] rounded-lg border border-white/[0.08] bg-[#0b0d12] font-sans text-[12px]">
                      <div className="flex flex-col gap-0.5 whitespace-nowrap px-3.5 py-2">
                        <span className="text-xs text-text-muted">BMI</span>
                        <strong className="font-sans text-[16px] font-bold tabular-nums text-brand-orange">
                          {latestMeasurement.bmi ?? '—'}
                        </strong>
                      </div>
                      <div className="flex flex-col gap-0.5 whitespace-nowrap px-3.5 py-2">
                        <span className="text-xs text-text-muted">Eo/Hông</span>
                        <strong className="font-sans text-[16px] font-bold tabular-nums text-emerald-400">
                          {latestMeasurement.waistHipRatio ?? '—'}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>

                {canViewInjury && (
                  <>
                    {profile.hasHealthFlag ? (
                      <InlineBanner
                        variant="warning"
                        title="CẢNH BÁO SỨC KHỎE PAR-Q+"
                        description={`${profile.healthNote || 'Học viên có câu trả lời "Có" trong bảng sàng lọc PAR-Q+.'}${profile.injuryNote ? ` Ghi chú chấn thương: ${profile.injuryNote}` : ''}`}
                      />
                    ) : profile.injuryNote ? (
                      <InlineBanner
                        variant="info"
                        title="Ghi chú chấn thương"
                        description={profile.injuryNote}
                      />
                    ) : null}

                    <div className="flex justify-start">
                      <Button type="button" variant="secondary" data-testid="parq-open" onClick={() => setParqOpen(true)}>
                        Xem 9 câu sàng lọc sức khỏe PAR-Q+
                      </Button>
                    </div>
                    {parqOpen && (
                      <ManagementDialog
                        size="standard"
                        title="9 câu sàng lọc sức khỏe PAR-Q+"
                        onClose={() => setParqOpen(false)}
                      >
                        <div data-testid="parq-details" className="flex flex-col gap-4">
                          <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
                            {(profile.healthDeclaration?.filter(Boolean).length ?? 0) > 0
                              ? `Học viên trả lời "Có" ${profile.healthDeclaration?.filter(Boolean).length ?? 0} trên ${PAR_Q_QUESTIONS.length} câu. Nên xem kỹ trước khi xây dựng giáo án.`
                              : `Học viên trả lời "Không" cho cả ${PAR_Q_QUESTIONS.length} câu sàng lọc.`}
                          </p>
                          <ol className="flex flex-col overflow-hidden rounded-lg border border-border-default">
                            {PAR_Q_QUESTIONS.map((item, index) => {
                              const answer = profile.healthDeclaration?.[index]
                              const label = answer === true ? 'Có' : answer === false ? 'Không' : 'Chưa trả lời'
                              return (
                                <li
                                  key={item.key}
                                  className={`grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border-default px-4 py-3 last:border-b-0 ${
                                    answer === true ? 'bg-amber-500/[0.06]' : ''
                                  }`}
                                >
                                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.06] font-sans text-[12px] font-semibold tabular-nums text-text-secondary">
                                    {index + 1}
                                  </span>
                                  <span className="font-sans text-[14px] leading-[1.5] text-text-primary">{item.question}</span>
                                  <span
                                    className={`min-w-[64px] rounded-md border px-2.5 sm:min-w-[84px] py-1 text-center font-sans text-[12px] font-semibold ${
                                      answer === true
                                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                        : answer === false
                                          ? 'border-border-default bg-white/[0.04] text-text-secondary'
                                          : 'border-dashed border-border-default text-text-muted'
                                    }`}
                                  >
                                    {label}
                                  </span>
                                </li>
                              )
                            })}
                          </ol>
                        </div>
                      </ManagementDialog>
                    )}
                  </>
                )}
              </motion.section>
            )}

            {/* Sub-tabs */}
            {selectedMemberId && effectiveTab && (
              <div className="inline-flex flex-wrap gap-1 self-start rounded-lg border border-white/[0.08] bg-[#0b0d12] p-1">
                {showNotesTab && (
                <button
                  type="button"
                  onClick={() => setActiveTab('notes')}
                  className={`cursor-pointer whitespace-nowrap rounded-md px-3.5 py-2 font-sans text-[12px] font-semibold tabular-nums transition-colors ${
                    effectiveTab === 'notes'
                      ? 'bg-brand-orange text-text-inverse'
                      : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary'
                  }`}
                >
                  Nhận xét tiến độ ({notes.length})
                </button>
                )}
                {showMeasurementsTab && (
                <button
                  type="button"
                  onClick={() => setActiveTab('measurements')}
                  className={`cursor-pointer whitespace-nowrap rounded-md px-3.5 py-2 font-sans text-[12px] font-semibold tabular-nums transition-colors ${
                    effectiveTab === 'measurements'
                      ? 'bg-brand-orange text-text-inverse'
                      : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary'
                  }`}
                >
                  {canReadMeasurements ? `Chỉ số cơ thể (${measurements.length})` : 'Chỉ số cơ thể'}
                </button>
                )}
              </div>
            )}

            {/* TAB 1: PROGRESS NOTES */}
            {selectedMemberId && effectiveTab === 'notes' && (
          <motion.section
            key="notes"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col gap-4 rounded-xl border border-border-default bg-bg-card p-5 backdrop-blur-md"
          >
            {canWriteProgressNote ? (
            <form
              onSubmit={(e) => {
                void handleAddNote(e)
              }}
              className="flex flex-col gap-2.5"
            >
              <textarea
                rows={3}
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                placeholder="Viết nhận xét tiến độ cho học viên..."
                className="rounded-lg border border-white/[0.09] bg-[#0b0d12] p-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={!newNoteContent.trim() || !selectedMemberId}
                  isLoading={isSavingNote}
                  loadingText="Đang lưu..."
                >
                  Thêm nhận xét tiến độ
                </Button>
              </div>
            </form>
            ) : (
              <p className="font-sans text-[12px] text-text-muted" data-testid="c06-readonly-notes">
                Chế độ chỉ xem: chỉ Huấn luyện viên phụ trách mới được viết nhận xét tiến độ.
              </p>
            )}

            {notes.length === 0 ? (
              <p className="py-4 text-center font-sans text-[13px] text-text-muted">
                Chưa có nhận xét tiến độ nào cho học viên này.
              </p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="flex flex-col gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3.5 transition-colors hover:border-white/[0.12]"
                  >
                    {editingNoteId === n.id ? (
                      <div className="flex flex-col gap-2">
                        <textarea
                          rows={2}
                          value={editingNoteContent}
                          onChange={(e) => setEditingNoteContent(e.target.value)}
                          className="rounded-md border border-white/[0.09] bg-[#0b0d12] p-2.5 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setEditingNoteId(null)}
                          >
                            Hủy
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            onClick={() => {
                              void handleSaveEditNote()
                            }}
                          >
                            Lưu
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="whitespace-pre-wrap font-sans text-[13px] text-text-primary">
                          {n.content}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                          <span>
                            {n.coachName} ·{' '}
                            <time dateTime={n.createdAt} className="whitespace-nowrap tabular-nums">
                              {formatDateTimeVn(n.createdAt)}
                            </time>
                          </span>
                          {canModifyNote(n) ? (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(n.id)
                                  setEditingNoteContent(n.content)
                                }}
                                className="inline-flex min-h-[36px] cursor-pointer items-center whitespace-nowrap px-2 font-semibold text-brand-orange hover:underline"
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingNoteId(n.id)}
                                className="inline-flex min-h-[36px] cursor-pointer items-center whitespace-nowrap px-2 font-semibold text-rose-400 hover:underline"
                              >
                                Xóa
                              </button>
                            </div>
                          ) : (
                            <span className="whitespace-nowrap">
                              {String(n.coachId) === String(session?.user.id)
                                ? 'Đã khóa sau 24 giờ'
                                : 'Chỉ tác giả được sửa'}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </motion.section>
        )}

        {/* TAB 2: BODY MEASUREMENTS */}
        {selectedMemberId && effectiveTab === 'measurements' && (
          <motion.section
            key="measurements"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col gap-5 rounded-xl border border-border-default bg-bg-card p-5 backdrop-blur-md"
          >
            {canRecordHealth ? (
            <form
              onSubmit={(e) => {
                void handleSaveMeasurement(e)
              }}
              className="grid grid-cols-1 gap-3 rounded-lg border border-white/[0.07] bg-[#121318]/90 p-4 sm:grid-cols-3 lg:grid-cols-4"
            >
              <label className="flex flex-col gap-1 font-sans text-[12px] text-text-secondary">
                <span>Ngày đo <span className="text-brand-orange">*</span></span>
                <DatePicker
                  value={measureForm.measuredOn}
                  max={todayIso()}
                  onChange={(e) => setMeasureForm((f) => ({ ...f, measuredOn: e.target.value }))}
                  className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1 font-sans text-[12px] text-text-secondary">
                <span>Phương pháp</span>
                <Select
                  value={measureForm.method}
                  onChange={(e) => setMeasureForm((f) => ({ ...f, method: e.target.value }))}
                  className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value="BODY_COMPOSITION">Máy đo thành phần cơ thể</option>
                  <option value="SCALE">Cân thông thường</option>
                  <option value="TAPE">Thước dây</option>
                  <option value="OTHER">Khác</option>
                </Select>
              </label>
              {MEASUREMENT_FIELDS.map((field) => (
                <label
                  key={field.key}
                  className="flex flex-col gap-1 font-sans text-[12px] text-text-secondary"
                >
                  <span>
                    {field.label} ({field.unit})
                  </span>
                  <input
                    type="text"
                    inputMode={field.integer ? 'numeric' : 'decimal'}
                    data-testid={`measure-${field.key}`}
                    value={measureForm[field.key]}
                    aria-invalid={Boolean(measureErrors[field.key])}
                    onChange={(e) =>
                      setMeasureForm((f) => ({ ...f, [field.key]: e.target.value }))
                    }
                    className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 text-[13px] tabular-nums text-text-primary focus:border-brand-orange focus:outline-none aria-[invalid=true]:border-status-danger"
                  />
                  {measureErrors[field.key] && (
                    <span role="alert" className="text-[12px] text-status-danger">
                      {measureErrors[field.key]}
                    </span>
                  )}
                </label>
              ))}
              <label className="flex flex-col gap-1 font-sans text-[12px] text-text-secondary sm:col-span-3 lg:col-span-4">
                <span>Ghi chú</span>
                <input
                  type="text"
                  maxLength={MEASUREMENT_NOTE_MAX}
                  value={measureForm.note}
                  onChange={(e) => setMeasureForm((f) => ({ ...f, note: e.target.value }))}
                  className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>
              {measureErrors.form && (
                <p role="alert" className="font-sans text-[12px] text-status-danger sm:col-span-3 lg:col-span-4">
                  {measureErrors.form}
                </p>
              )}

              <div className="flex items-end justify-end gap-[8px] sm:col-span-3 lg:col-span-4">
                {editingMeasureId && (
                  <Button type="button" variant="secondary" onClick={resetMeasureForm}>
                    Hủy sửa
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSavingMeasure}
                  loadingText="Đang lưu..."
                >
                  {editingMeasureId ? 'Cập nhật lần đo' : '+ Lưu lần đo mới'}
                </Button>
              </div>
            </form>
            ) : (
              <p className="font-sans text-[12px] text-text-muted" data-testid="c06-readonly-measurements">
                Chế độ chỉ xem: chỉ Huấn luyện viên phụ trách mới được ghi nhận chỉ số cơ thể.
              </p>
            )}

            {!canReadMeasurements ? (
              <p
                data-testid="c06-measurements-restricted"
                className="py-[16px] text-center font-sans text-[13px] text-text-muted"
              >
                Bạn có thể ghi nhận chỉ số mới nhưng chưa được cấp quyền xem lịch sử chỉ số cơ thể.
              </p>
            ) : measurements.length === 0 ? (
              <p className="py-[16px] text-center font-sans text-[13px] text-text-muted">
                Chưa có lịch sử đo chỉ số cơ thể.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0b0d12]/90">
                <PaginatedRows key={selectedMemberId} rows={measurements}
                  sorts={[
                    { key: 'new', label: 'Ngày đo: mới → cũ', compare: (a, b) => b.measuredOn.localeCompare(a.measuredOn) },
                    { key: 'old', label: 'Ngày đo: cũ → mới', compare: (a, b) => a.measuredOn.localeCompare(b.measuredOn) },
                  ]} sortInHeaders>
                  {(pageRows) => (
                    <ManagementTable label="Lịch sử đo chỉ số cơ thể" columnSorts={{ 'Ngày đo': { asc: 'old', desc: 'new', first: 'desc' } }} headers={['Ngày đo', 'Cân nặng', 'BMI', 'Mỡ %', 'Eo/Hông', { label: 'Thao tác', align: 'right' }]}>
                    {pageRows.map((m) => (
                      <tr key={m.id} className={managementRow}>
                        <td className="whitespace-nowrap px-4 py-3 font-sans tabular-nums text-text-primary">
                          {formatDateVn(m.measuredOn)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-secondary">
                          {m.weightKg ? `${m.weightKg} kg` : '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-brand-orange">
                          {m.bmi ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-secondary">
                          {m.bodyFatPct ? `${m.bodyFatPct}%` : '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-secondary">
                          {m.waistHipRatio ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <TableActionGroup>
                            <TableIconAction
                              label={`Chi tiết lần đo ${formatDateVn(m.measuredOn)}`}
                              icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                              onClick={() => setViewingMeasure(m)}
                            />
                            {canRecordHealth && m.canEdit && (
                              <>
                                <TableIconAction
                                  label="Sửa"
                                  aria-label="Sửa"
                                  icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                                  onClick={() => {
                                    setEditingMeasureId(m.id)
                                    setMeasureForm(measurementFormFrom(m))
                                    setMeasureErrors({})
                                  }}
                                />
                                <TableIconAction
                                  label="Xóa"
                                  aria-label="Xóa"
                                  tone="danger"
                                  icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                                  onClick={() => setDeletingMeasureId(m.id)}
                                />
                              </>
                            )}
                          </TableActionGroup>
                        </td>
                      </tr>
                    ))}

                    </ManagementTable>
                  )}
                </PaginatedRows>
              </div>
            )}
          </motion.section>
        )}
          </div>
        </div>

        {viewingMeasure && (
          <ManagementDialog
            title="Chi tiết lần đo chỉ số"
            description={`Ngày đo ${formatDateVn(viewingMeasure.measuredOn)}`}
            onClose={() => setViewingMeasure(null)}
            footer={
              <Button type="button" variant="secondary" onClick={() => setViewingMeasure(null)}>
                Đóng
              </Button>
            }
          >
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {MEASUREMENT_FIELDS.filter(
                (f) => viewingMeasure[f.key] !== null && viewingMeasure[f.key] !== undefined,
              ).map((f) => (
                <div key={f.key} className="flex items-baseline justify-between gap-3 border-b border-border-divider pb-2">
                  <dt className="text-sm text-text-secondary">{f.label}</dt>
                  <dd className="text-sm font-semibold tabular-nums text-text-primary">
                    {viewingMeasure[f.key]} {f.unit}
                  </dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-3 border-b border-border-divider pb-2">
                <dt className="text-sm text-text-secondary">BMI</dt>
                <dd className="text-sm font-semibold tabular-nums text-brand-orange">{viewingMeasure.bmi ?? '—'}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-b border-border-divider pb-2">
                <dt className="text-sm text-text-secondary">Tỷ lệ eo/hông</dt>
                <dd className="text-sm font-semibold tabular-nums text-text-primary">{viewingMeasure.waistHipRatio ?? '—'}</dd>
              </div>
            </dl>
            {viewingMeasure.note && (
              <div className="mt-4">
                <p className="text-sm text-text-secondary">Ghi chú</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">{viewingMeasure.note}</p>
              </div>
            )}
            {!viewingMeasure.canEdit && (
              <p className="mt-4 text-xs text-text-muted">Lần đo đã khóa (quá 24 giờ), không thể sửa hoặc xóa.</p>
            )}
          </ManagementDialog>
        )}

        <ConfirmDestructiveModal
          open={deletingNoteId !== null}
          title="Xóa nhận xét tiến độ"
          description="Nhận xét này sẽ bị xóa khỏi hồ sơ học viên và không thể khôi phục từ giao diện."
          confirmLabel={isDeleting ? 'ĐANG XÓA...' : 'XÓA NHẬN XÉT'}
          cancelLabel="GIỮ LẠI"
          onConfirm={() => {
            if (deletingNoteId !== null) void handleDeleteNote(deletingNoteId)
          }}
          onCancel={() => {
            if (!isDeleting) setDeletingNoteId(null)
          }}
        />
        <ConfirmDestructiveModal
          open={deletingMeasureId !== null}
          title="Xóa lần đo chỉ số"
          description="Lần đo này sẽ bị xóa khỏi lịch sử chỉ số cơ thể của học viên và không thể khôi phục từ giao diện."
          confirmLabel={isDeleting ? 'ĐANG XÓA...' : 'XÓA LẦN ĐO'}
          cancelLabel="GIỮ LẠI"
          onConfirm={() => {
            if (deletingMeasureId !== null) void handleDeleteMeasurement(deletingMeasureId)
          }}
          onCancel={() => {
            if (!isDeleting) setDeletingMeasureId(null)
          }}
        />

        {canSendMessage && isMessageModalOpen && selectedClass && selectedMemberId && (
          <SendClassMessageModal
            classId={selectedClass.id}
            className={selectedClass.name}
            classStatus={selectedClass.status}
            roster={selectedClass.roster}
            defaultMemberId={Number(selectedMemberId)}
            onClose={() => setIsMessageModalOpen(false)}
            onSent={() => {
              // handled by toast
            }}
          />
        )}
      </div>
    </CoachPortalLayout>
  )
}
