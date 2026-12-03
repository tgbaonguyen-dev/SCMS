import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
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
  type BackendMeasurementMethod,
  type BackendProgressNoteDto,
} from '@/features/training/api/trainingApi'
import { SendClassMessageModal } from '@/features/training/components/SendClassMessageModal'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'

export interface CoachMemberProfilePageProps {
  initialClassId?: string
  initialMemberId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function todayIso(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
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

  // Progress note form
  const [newNoteContent, setNewNoteContent] = useState('')
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null)
  const [editingNoteContent, setEditingNoteContent] = useState('')
  const [isSavingNote, setIsSavingNote] = useState(false)

  // Body measurement form
  const [editingMeasureId, setEditingMeasureId] = useState<number | null>(null)
  const [measuredOn, setMeasuredOn] = useState(() => todayIso())
  const [method, setMethod] = useState<BackendMeasurementMethod>('BODY_COMPOSITION')
  const [weightKg, setWeightKg] = useState('')
  const [heightCm, setHeightCm] = useState('')
  const [bodyFatPct, setBodyFatPct] = useState('')
  const [waistCm, setWaistCm] = useState('')
  const [hipCm, setHipCm] = useState('')
  const [measureNote, setMeasureNote] = useState('')
  const [isSavingMeasure, setIsSavingMeasure] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const coachId = session?.user.role === USER_ROLE.Coach ? session.user.id : undefined
      void listStaffClassesWithDetailsApi(coachId, controller.signal)
        .then((list) => {
          if (!controller.signal.aborted) {
            setClasses(list)
            const firstClass =
              (initialClassId ? list.find((c) => String(c.id) === initialClassId) : undefined) ??
              list[0]
            if (firstClass) {
              setSelectedClassId(String(firstClass.id))
              const firstMember =
                (initialMemberId
                  ? firstClass.roster.find((m) => String(m.memberId) === initialMemberId)
                  : undefined) ?? firstClass.roster[0]
              if (firstMember) {
                setSelectedMemberId(String(firstMember.memberId))
              }
            }
          }
        })
        .catch(() => {
          // ignore
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [initialClassId, initialMemberId, session])

  const selectedClass = useMemo(
    () => classes.find((c) => String(c.id) === selectedClassId) ?? null,
    [classes, selectedClassId],
  )

  const loadMemberData = useCallback(
    async (signal?: AbortSignal) => {
      if (!selectedClassId || !selectedMemberId) return
      setErrorMsg(null)
      try {
        const [prof, notesRes, measRes] = await Promise.all([
          getClassMemberProfileApi(selectedClassId, selectedMemberId, signal),
          getClassProgressNotesApi(
            selectedClassId,
            { memberId: selectedMemberId, page: 1, pageSize: 30 },
            signal,
          ),
          getBodyMeasurementsApi(selectedMemberId, undefined, signal),
        ])
        if (!signal?.aborted) {
          setProfile(prof)
          setNotes(notesRes.items ?? [])
          setMeasurements(measRes ?? [])
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải hồ sơ học viên.')
        }
      }
    },
    [selectedClassId, selectedMemberId],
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
  }, [loadMemberData])

  const handleAddNote = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedClassId || !selectedMemberId || !newNoteContent.trim()) return
    setIsSavingNote(true)
    setErrorMsg(null)
    try {
      const created = await createProgressNoteApi(selectedClassId, {
        memberId: Number(selectedMemberId),
        content: newNoteContent.trim(),
      })
      setNotes((prev) => [created, ...prev])
      setNewNoteContent('')
      showToast({ variant: 'success', title: 'Đã lưu nhận xét tiến độ' })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu nhận xét.')
    } finally {
      setIsSavingNote(false)
    }
  }

  const handleSaveEditNote = async () => {
    if (!editingNoteId || !editingNoteContent.trim()) return
    setIsSavingNote(true)
    try {
      const updated = await updateProgressNoteApi(editingNoteId, {
        content: editingNoteContent.trim(),
      })
      setNotes((prev) => prev.map((n) => (n.id === editingNoteId ? updated : n)))
      setEditingNoteId(null)
      setEditingNoteContent('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể sửa nhận xét.')
    } finally {
      setIsSavingNote(false)
    }
  }

  const handleDeleteNote = async (id: number) => {
    try {
      await deleteProgressNoteApi(id)
      setNotes((prev) => prev.filter((n) => n.id !== id))
      showToast({ variant: 'info', title: 'Đã xóa nhận xét tiến độ' })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa nhận xét.')
    }
  }

  const resetMeasureForm = () => {
    setEditingMeasureId(null)
    setMeasuredOn(todayIso())
    setMethod('BODY_COMPOSITION')
    setWeightKg('')
    setHeightCm('')
    setBodyFatPct('')
    setWaistCm('')
    setHipCm('')
    setMeasureNote('')
  }

  const handleSaveMeasurement = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedMemberId) return
    const payload = {
      measuredOn,
      method,
      weightKg: weightKg ? Number(weightKg) : undefined,
      heightCm: heightCm ? Number(heightCm) : undefined,
      bodyFatPct: bodyFatPct ? Number(bodyFatPct) : undefined,
      waistCm: waistCm ? Number(waistCm) : undefined,
      hipCm: hipCm ? Number(hipCm) : undefined,
      note: measureNote.trim() || undefined,
    }
    if (
      payload.weightKg === undefined &&
      payload.heightCm === undefined &&
      payload.bodyFatPct === undefined &&
      payload.waistCm === undefined &&
      payload.hipCm === undefined
    ) {
      setErrorMsg('Cần nhập ít nhất 1 chỉ số cơ thể (UC50).')
      return
    }
    setIsSavingMeasure(true)
    setErrorMsg(null)
    try {
      if (editingMeasureId) {
        const updated = await updateBodyMeasurementApi(editingMeasureId, payload)
        setMeasurements((prev) => prev.map((m) => (m.id === editingMeasureId ? updated : m)))
        showToast({ variant: 'success', title: 'Đã cập nhật lần đo chỉ số cơ thể' })
      } else {
        const created = await createBodyMeasurementApi(selectedMemberId, payload)
        setMeasurements((prev) => [created, ...prev])
        showToast({ variant: 'success', title: 'Đã thêm lần đo chỉ số cơ thể mới' })
      }
      resetMeasureForm()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu chỉ số cơ thể.')
    } finally {
      setIsSavingMeasure(false)
    }
  }

  const handleDeleteMeasurement = async (id: number) => {
    try {
      await deleteBodyMeasurementApi(id)
      setMeasurements((prev) => prev.filter((m) => m.id !== id))
      showToast({ variant: 'info', title: 'Đã xóa lần đo chỉ số cơ thể' })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa lần đo này.')
    }
  }

  const latestMeasurement = measurements[0] ?? null

  return (
    <CoachPortalLayout
      activeNav="member-profile"
      badgeText="C06 · HỒ SƠ HỌC VIÊN TRONG LỚP (UC45, UC50)"
      title="Hồ sơ học viên & Theo dõi tiến độ"
      subtitle="Xem mục tiêu, cảnh báo sức khỏe PAR-Q+ (ẩn email/SĐT theo FR-4.8), viết nhận xét tiến độ và ghi nhận chỉ số cơ thể cho học viên."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        selectedClass && selectedMemberId ? (
          <Button type="button" variant="primary" onClick={() => setIsMessageModalOpen(true)}>
            Gửi tin / BTVN riêng (C07)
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
                setSelectedClassId(nextCid)
                const cls = classes.find((c) => String(c.id) === nextCid)
                setSelectedMemberId(cls?.roster[0] ? String(cls.roster[0].memberId) : '')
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
              onChange={(e) => setSelectedMemberId(e.target.value)}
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
                  {profile.gender ?? '—'} · {profile.age ? `${profile.age} tuổi` : '—'} · Mục tiêu:{' '}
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

            {profile.hasHealthFlag ? (
              <InlineBanner
                variant="warning"
                title="CẢNH BÁO SỨC KHỎE PAR-Q+ (FR-4.8)"
                description={`${profile.healthNote || 'Học viên có câu trả lời "Có" trong bảng sàng lọc PAR-Q+.'}${profile.injuryNote ? ` Ghi chú chấn thương: ${profile.injuryNote}` : ''}`}
              />
            ) : profile.injuryNote ? (
              <InlineBanner
                variant="info"
                title="Ghi chú chấn thương"
                description={profile.injuryNote}
              />
            ) : null}
          </section>
        )}

        {/* Sub-tabs */}
        <div className="flex gap-[8px]">
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
              activeTab === 'notes'
                ? 'bg-brand-orange text-white'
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
                ? 'bg-brand-orange text-white'
                : 'border border-border-default bg-bg-surface text-text-secondary'
            }`}
          >
            Chỉ số cơ thể ({measurements.length})
          </button>
        </div>

        {/* TAB 1: PROGRESS NOTES */}
        {activeTab === 'notes' && (
          <section className="flex flex-col gap-[16px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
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
                            {n.coachName} · {new Date(n.createdAt).toLocaleString('vi-VN')}
                          </span>
                          <div className="flex gap-[8px]">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(n.id)
                                setEditingNoteContent(n.content)
                              }}
                              className="cursor-pointer font-semibold text-brand-orange hover:underline"
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void handleDeleteNote(n.id)
                              }}
                              className="cursor-pointer font-semibold text-rose-400 hover:underline"
                            >
                              Xóa
                            </button>
                          </div>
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
            <form
              onSubmit={(e) => {
                void handleSaveMeasurement(e)
              }}
              className="grid grid-cols-1 gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[16px] sm:grid-cols-3 lg:grid-cols-4"
            >
              <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-secondary">
                <span>Ngày đo *</span>
                <input
                  type="date"
                  value={measuredOn}
                  onChange={(e) => setMeasuredOn(e.target.value)}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-secondary">
                <span>Phương pháp</span>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as BackendMeasurementMethod)}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                >
                  <option value="BODY_COMPOSITION">Máy InBody</option>
                  <option value="SCALE">Cân thường</option>
                  <option value="TAPE">Thước dây</option>
                  <option value="OTHER">Khác</option>
                </select>
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-secondary">
                <span>Cân nặng (kg)</span>
                <input
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-secondary">
                <span>Chiều cao (cm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-secondary">
                <span>Mỡ cơ thể (%)</span>
                <input
                  type="number"
                  step="0.1"
                  value={bodyFatPct}
                  onChange={(e) => setBodyFatPct(e.target.value)}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-secondary">
                <span>Vòng eo (cm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={waistCm}
                  onChange={(e) => setWaistCm(e.target.value)}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-secondary">
                <span>Vòng hông (cm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={hipCm}
                  onChange={(e) => setHipCm(e.target.value)}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-secondary">
                <span>Ghi chú</span>
                <input
                  type="text"
                  value={measureNote}
                  onChange={(e) => setMeasureNote(e.target.value)}
                  className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] text-[13px] text-text-primary"
                />
              </label>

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
                      <th className="py-[8px] pl-[8px] text-right">Thao tác (24h)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {measurements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-[10px] pr-[10px] font-mono text-text-primary">
                          {m.measuredOn}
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
                        <td className="py-[10px] pl-[8px] text-right">
                          {m.canEdit ? (
                            <div className="flex justify-end gap-[8px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMeasureId(m.id)
                                  setMeasuredOn(m.measuredOn)
                                  setWeightKg(m.weightKg ? String(m.weightKg) : '')
                                  setHeightCm(m.heightCm ? String(m.heightCm) : '')
                                  setBodyFatPct(m.bodyFatPct ? String(m.bodyFatPct) : '')
                                  setWaistCm(m.waistCm ? String(m.waistCm) : '')
                                  setHipCm(m.hipCm ? String(m.hipCm) : '')
                                  setMeasureNote(m.note ?? '')
                                }}
                                className="cursor-pointer font-semibold text-brand-orange hover:underline"
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void handleDeleteMeasurement(m.id)
                                }}
                                className="cursor-pointer font-semibold text-rose-400 hover:underline"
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

        {isMessageModalOpen && selectedClass && selectedMemberId && (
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
