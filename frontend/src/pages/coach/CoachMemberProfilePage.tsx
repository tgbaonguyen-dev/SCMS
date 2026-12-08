import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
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

export interface CoachMemberProfilePageProps {
  initialClassId?: string
  initialMemberId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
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
  const [selectedClassId, setSelectedClassId] = useState(initialClassId ?? '')
  const [selectedMemberId, setSelectedMemberId] = useState(initialMemberId ?? '')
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
  const canReadMeasurements = canViewHealth || canRecordHealth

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
      const coachId = session?.user.role === USER_ROLE.Coach ? session.user.id : undefined
      void listStaffClassesWithDetailsApi(coachId, controller.signal)
        .then((list) => {
          if (!controller.signal.aborted) {
            setClasses(list)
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

  const loadMemberData = useCallback(
    async (signal?: AbortSignal) => {
      if (!selectedClassId || !selectedMemberId) return
      const requestedKey = contextKeyOf(selectedClassId, selectedMemberId)
      setErrorMsg(null)
      setMemberLoadError(null)
      setMemberLoading(true)
      try {
        const [prof, notesRes, measRes] = await Promise.all([
          getClassMemberProfileApi(selectedClassId, selectedMemberId, signal),
          getClassProgressNotesApi(
            selectedClassId,
            { memberId: selectedMemberId, page: 1, pageSize: 30 },
            signal,
          ),
          canReadMeasurements
            ? getBodyMeasurementsApi(selectedMemberId, undefined, signal)
            : Promise.resolve([]),
        ])
        if (signal?.aborted || contextRef.current !== requestedKey) return
        setProfile(prof)
        setNotes(notesRes.items ?? [])
        setMeasurements(measRes ?? [])
        setMemberLoading(false)
      } catch (err) {
        if (signal?.aborted || contextRef.current !== requestedKey) return
        setMemberLoadError(err instanceof Error ? err.message : 'Không thể tải hồ sơ học viên.')
        setMemberLoading(false)
      }
    },
    [canReadMeasurements, selectedClassId, selectedMemberId],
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
      badgeText="HỒ SƠ HỌC VIÊN TRONG LỚP"
      title="Hồ sơ học viên & Theo dõi tiến độ"
      subtitle="Xem mục tiêu, cảnh báo sức khỏe PAR-Q+, viết nhận xét tiến độ và ghi nhận chỉ số cơ thể cho học viên."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        canSendMessage && selectedClass && selectedMemberId ? (
          <Button type="button" variant="primary" onClick={() => setIsMessageModalOpen(true)}>
            Gửi tin / BTVN riêng
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-[20px]">
        {/* Class & Member Selectors */}
        <section className="flex flex-wrap items-end gap-[12px] rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Lớp học</span>
            <select
              value={selectedClassId}
              onChange={(e) => {
                const nextCid = e.target.value
                const cls = classes.find((c) => String(c.id) === nextCid)
                selectContext(nextCid, cls?.roster[0] ? String(cls.roster[0].memberId) : '')
              }}
              className="h-[38px] min-w-[240px] rounded-[6px] border border-border-default bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={String(cls.id)}>
                  {cls.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Học viên trong lớp</span>
            <select
              value={selectedMemberId}
              onChange={(e) => selectContext(selectedClassId, e.target.value)}
              className="h-[38px] min-w-[240px] rounded-[6px] border border-border-default bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary"
            >
              {(selectedClass?.roster ?? []).map((m) => (
                <option key={m.memberId} value={String(m.memberId)}>
                  {m.memberName} ({m.memberCode ?? `HV-${m.memberId}`})
                </option>
              ))}
            </select>
          </label>
        </section>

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
          <p role="status" className="font-sans text-[13px] text-text-muted">
            Đang tải hồ sơ học viên...
          </p>
        )}
        {errorMsg && <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />}

        {/* Member Summary & PAR-Q+ Warning Banner */}
        {profile && (
          <section className="flex flex-col gap-[14px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            <div className="flex flex-wrap items-start justify-between gap-[12px]">
              <div>
                <h2 className="font-display text-[24px] font-bold uppercase text-text-primary">
                  {profile.fullName}{' '}
                  <span className="font-mono text-[14px] text-brand-orange">
                    ({profile.memberCode ?? `HV-${profile.memberId}`})
                  </span>
                </h2>
                <p className="mt-[4px] font-sans text-[13px] text-text-secondary">
                  {formatGenderVn(profile.gender)} · {profile.age ? `${profile.age} tuổi` : '—'} · Mục tiêu:{' '}
                  <strong className="text-text-primary">
                    {profile.trainingGoal ?? 'Chưa cập nhật'}
                  </strong>
                </p>
              </div>
              {latestMeasurement && (
                <div className="flex gap-[12px] font-sans text-[12px]">
                  <div className="rounded-[6px] border border-border-default bg-bg-elevated px-[12px] py-[8px]">
                    <span className="text-text-muted">BMI: </span>
                    <strong className="font-mono text-brand-orange">
                      {latestMeasurement.bmi ?? '—'}
                    </strong>
                  </div>
                  <div className="rounded-[6px] border border-border-default bg-bg-elevated px-[12px] py-[8px]">
                    <span className="text-text-muted">Eo/Hông: </span>
                    <strong className="font-mono text-emerald-400">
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

                <details
                  className="rounded-[6px] border border-border-default bg-bg-elevated p-[14px]"
                  data-testid="parq-details"
                >
                  <summary className="cursor-pointer font-sans text-[13px] font-semibold text-text-primary">
                    Chi tiết 9 câu sàng lọc sức khỏe PAR-Q+
                  </summary>
                  <ol className="mt-[12px] flex flex-col gap-[8px]">
                    {PAR_Q_QUESTIONS.map((item, index) => {
                      const answer = profile.healthDeclaration?.[index]
                      const label =
                        answer === true ? 'Có' : answer === false ? 'Không' : 'Chưa trả lời / không áp dụng'
                      return (
                        <li
                          key={item.key}
                          className="flex flex-wrap items-start justify-between gap-[8px] font-sans text-[13px] leading-[1.5] text-text-secondary"
                        >
                          <span>
                            {index + 1}. {item.question}
                          </span>
                          <strong className={answer === true ? 'text-status-warning' : 'text-text-primary'}>
                            {label}
                          </strong>
                        </li>
                      )
                    })}
                  </ol>
                </details>
              </>
            )}
          </section>
        )}

        {/* Sub-tabs */}
        <div className="flex gap-[8px]">
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
              activeTab === 'notes'
                ? 'bg-brand-orange text-text-inverse'
                : 'border border-border-default bg-bg-surface text-text-secondary'
            }`}
          >
            Nhận xét tiến độ ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('measurements')}
            className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
              activeTab === 'measurements'
                ? 'bg-brand-orange text-text-inverse'
                : 'border border-border-default bg-bg-surface text-text-secondary'
            }`}
          >
            Chỉ số cơ thể ({measurements.length})
          </button>
        </div>

        {/* TAB 1: PROGRESS NOTES */}
        {activeTab === 'notes' && (
          <section className="flex flex-col gap-[16px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            {canWriteProgressNote ? (
            <form
              onSubmit={(e) => {
                void handleAddNote(e)
              }}
              className="flex flex-col gap-[10px]"
            >
              <textarea
                rows={3}
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                placeholder="Viết nhận xét tiến độ cho học viên..."
                className="rounded-[6px] border border-border-default bg-bg-elevated p-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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
              <p className="py-[16px] text-center font-sans text-[13px] text-text-muted">
                Chưa có nhận xét tiến độ nào cho học viên này.
              </p>
            ) : (
              <ul className="flex flex-col gap-[10px]">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="flex flex-col gap-[8px] rounded-[6px] border border-border-default bg-bg-elevated p-[14px]"
                  >
                    {editingNoteId === n.id ? (
                      <div className="flex flex-col gap-[8px]">
                        <textarea
                          rows={2}
                          value={editingNoteContent}
                          onChange={(e) => setEditingNoteContent(e.target.value)}
                          className="rounded-[4px] border border-border-default bg-bg-surface p-[8px] font-sans text-[13px] text-text-primary"
                        />
                        <div className="flex justify-end gap-[8px]">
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
                        <div className="flex flex-wrap items-center justify-between gap-[8px] text-[11px] text-text-muted">
                          <span>
                            {n.coachName} · <time dateTime={n.createdAt}>{formatDateTimeVn(n.createdAt)}</time>
                          </span>
                          {canModifyNote(n) ? (
                            <div className="flex gap-[8px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(n.id)
                                  setEditingNoteContent(n.content)
                                }}
                                className="inline-flex min-h-[36px] cursor-pointer items-center px-[8px] font-semibold text-brand-orange hover:underline"
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingNoteId(n.id)}
                                className="inline-flex min-h-[36px] cursor-pointer items-center px-[8px] font-semibold text-rose-400 hover:underline"
                              >
                                Xóa
                              </button>
                            </div>
                          ) : (
                            <span>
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
          </section>
        )}

        {/* TAB 2: BODY MEASUREMENTS */}
        {activeTab === 'measurements' && (
          <section className="flex flex-col gap-[20px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            {canRecordHealth ? (
            <form
              onSubmit={(e) => {
                void handleSaveMeasurement(e)
              }}
              className="grid grid-cols-1 gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[16px] sm:grid-cols-3 lg:grid-cols-4"
            >
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Ngày đo *</span>
                <input
                  type="date"
                  value={measureForm.measuredOn}
                  max={todayIso()}
                  onChange={(e) => setMeasureForm((f) => ({ ...f, measuredOn: e.target.value }))}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Phương pháp</span>
                <select
                  value={measureForm.method}
                  onChange={(e) => setMeasureForm((f) => ({ ...f, method: e.target.value }))}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                >
                  <option value="BODY_COMPOSITION">Máy đo thành phần cơ thể</option>
                  <option value="SCALE">Cân thông thường</option>
                  <option value="TAPE">Thước dây</option>
                  <option value="OTHER">Khác</option>
                </select>
              </label>
              {MEASUREMENT_FIELDS.map((field) => (
                <label
                  key={field.key}
                  className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary"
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
                    className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary aria-[invalid=true]:border-status-danger"
                  />
                  {measureErrors[field.key] && (
                    <span role="alert" className="text-[12px] text-status-danger">
                      {measureErrors[field.key]}
                    </span>
                  )}
                </label>
              ))}
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary sm:col-span-3 lg:col-span-4">
                <span>Ghi chú</span>
                <input
                  type="text"
                  maxLength={MEASUREMENT_NOTE_MAX}
                  value={measureForm.note}
                  onChange={(e) => setMeasureForm((f) => ({ ...f, note: e.target.value }))}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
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

            {measurements.length === 0 ? (
              <p className="py-[16px] text-center font-sans text-[13px] text-text-muted">
                Chưa có lịch sử đo chỉ số cơ thể.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-[13px]">
                  <thead>
                    <tr className="border-b border-border-default text-[11px] uppercase text-text-muted">
                      <th className="py-[8px] pr-[10px]">Ngày đo</th>
                      <th className="py-[8px] px-[8px]">Cân nặng</th>
                      <th className="py-[8px] px-[8px]">BMI</th>
                      <th className="py-[8px] px-[8px]">Mỡ %</th>
                      <th className="py-[8px] px-[8px]">Eo/Hông</th>
                      <th className="py-[8px] px-[8px]">Chỉ số khác</th>
                      <th className="py-[8px] pl-[8px] text-right">Thao tác (24h)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {measurements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-[10px] pr-[10px] font-mono text-text-primary">
                          {formatDateVn(m.measuredOn)}
                        </td>
                        <td className="py-[10px] px-[8px] text-text-secondary">
                          {m.weightKg ? `${m.weightKg} kg` : '—'}
                        </td>
                        <td className="py-[10px] px-[8px] font-semibold text-brand-orange">
                          {m.bmi ?? '—'}
                        </td>
                        <td className="py-[10px] px-[8px] text-text-secondary">
                          {m.bodyFatPct ? `${m.bodyFatPct}%` : '—'}
                        </td>
                        <td className="py-[10px] px-[8px] text-text-secondary">
                          {m.waistHipRatio ?? '—'}
                        </td>
                        <td className="py-[10px] px-[8px] text-[12px] text-text-secondary">
                          {MEASUREMENT_FIELDS.filter(
                            (f) =>
                              !['weightKg', 'bodyFatPct'].includes(f.key) &&
                              m[f.key] !== null &&
                              m[f.key] !== undefined,
                          )
                            .map((f) => `${f.label}: ${m[f.key]} ${f.unit}`)
                            .join(' · ') || '—'}
                        </td>
                        <td className="py-[10px] pl-[8px] text-right">
                          {!canRecordHealth ? (
                            <span className="text-[11px] text-text-muted">Chỉ xem</span>
                          ) : m.canEdit ? (
                            <div className="flex justify-end gap-[8px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMeasureId(m.id)
                                  setMeasureForm(measurementFormFrom(m))
                                  setMeasureErrors({})
                                }}
                                className="inline-flex min-h-[36px] cursor-pointer items-center px-[8px] font-semibold text-brand-orange hover:underline"
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingMeasureId(m.id)}
                                className="inline-flex min-h-[36px] cursor-pointer items-center px-[8px] font-semibold text-rose-400 hover:underline"
                              >
                                Xóa
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-text-muted">Đã khóa (&gt;24h)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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
