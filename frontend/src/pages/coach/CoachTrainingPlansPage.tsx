import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import {
  getTrainingPlanVersionsApi,
  listCoachClassesApi,
  listCoachTrainingPlansApi,
} from '@/features/ai/api/aiRecommendationApi'
import {
  AI_RECOMMENDATION_SCOPE,
  type CoachClassOption,
  type CoachTrainingPlan,
  type CoachTrainingPlanVersion,
} from '@/features/ai/types/aiRecommendation.types'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import {
  createTrainingPlanApi,
  updateTrainingPlanApi,
} from '@/features/training/api/staffTrainingApi'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { formatDateVn } from '@/utils/date'

export interface CoachTrainingPlansPageProps {
  initialClassId?: string
  highlightPlanId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  const mo = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = date.getFullYear()
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`
}

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear()
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mo}-${dd}`
}

function clampDateToClass(
  dateStr: string,
  cls?: CoachClassOption,
): string {
  if (!cls) return dateStr
  const start = cls.startDate?.slice(0, 10)
  const end = cls.endDate?.slice(0, 10)
  if (start && dateStr < start) return start
  if (end && dateStr > end) return end
  return dateStr
}

/**
 * Screen: C04 · Kế hoạch tập luyện của HLV | UC44
 * Full authoring (create class/member plan, edit -> new version snapshot),
 * version history viewer (expandable full content), and AI recommendation integration (C05).
 */
export function CoachTrainingPlansPage({
  initialClassId,
  highlightPlanId,
  onNavigate,
  onLoggedOut,
}: CoachTrainingPlansPageProps) {
  const { session } = useAuth()
  const { showToast } = useToast()
  const [coachClasses, setCoachClasses] = useState<CoachClassOption[]>([])
  const [classesLoaded, setClassesLoaded] = useState(false)
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId ?? '')
  const [plans, setPlans] = useState<CoachTrainingPlan[]>([])
  const [expandedHistoryPlanId, setExpandedHistoryPlanId] = useState<string | null>(
    highlightPlanId ?? null,
  )
  const [expandedVersionKeys, setExpandedVersionKeys] = useState<Record<string, boolean>>({})
  const [versionsByPlanId, setVersionsByPlanId] = useState<
    Record<string, CoachTrainingPlanVersion[]>
  >({})
  const [loadingVersionsByPlanId, setLoadingVersionsByPlanId] = useState<Record<string, boolean>>(
    {},
  )
  const [versionErrorByPlanId, setVersionErrorByPlanId] = useState<Record<string, string | null>>(
    {},
  )

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false)
  const [createClassId, setCreateClassId] = useState('')
  const [createScope, setCreateScope] = useState<'CLASS' | 'MEMBER'>('CLASS')
  const [createMemberId, setCreateMemberId] = useState('')
  const [createTitle, setCreateTitle] = useState('')
  const [createContent, setCreateContent] = useState('')
  const [createEffectiveDate, setCreateEffectiveDate] = useState('')
  const [createEffectiveTo, setCreateEffectiveTo] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)

  // Edit modal state
  const [editingPlan, setEditingPlan] = useState<CoachTrainingPlan | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editContent, setEditContent] = useState('')
  const [editEffectiveDate, setEditEffectiveDate] = useState('')
  const [editEffectiveTo, setEditEffectiveTo] = useState('')
  const [editChangeNote, setEditChangeNote] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [isUpdating, setIsUpdating] = useState(false)

  // Load assigned classes once per session
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const coachFilterId =
        session?.user.role === USER_ROLE.Coach ? session.user.id : undefined
      void listCoachClassesApi(coachFilterId, controller.signal)
        .then((classesList) => {
          if (!controller.signal.aborted) {
            setCoachClasses(classesList)
            setClassesLoaded(true)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setCoachClasses([])
            setClassesLoaded(true)
          }
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [session])

  const loadPlans = useCallback(
    async (signal?: AbortSignal) => {
      if (!classesLoaded) return
      try {
        const targetClassIds = selectedClassId
          ? [selectedClassId]
          : coachClasses.map((c) => c.id)
        const list = await listCoachTrainingPlansApi(targetClassIds, coachClasses, signal)
        if (!signal?.aborted) {
          setPlans(list)
        }
      } catch {
        if (!signal?.aborted) {
          setPlans([])
        }
      }
    },
    [classesLoaded, coachClasses, selectedClassId],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadPlans(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadPlans])

  // Fetch real version history via GET /api/training-plans/{id}/versions when expanded
  useEffect(() => {
    if (!expandedHistoryPlanId) return
    if (versionsByPlanId[expandedHistoryPlanId] !== undefined) return
    const planId = expandedHistoryPlanId
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoadingVersionsByPlanId((prev) => ({ ...prev, [planId]: true }))
      setVersionErrorByPlanId((prev) => ({ ...prev, [planId]: null }))
      void getTrainingPlanVersionsApi(planId, controller.signal)
        .then((versions) => {
          if (!controller.signal.aborted) {
            setVersionsByPlanId((prev) => ({
              ...prev,
              [planId]: versions,
            }))
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setVersionErrorByPlanId((prev) => ({
              ...prev,
              [planId]:
                err instanceof Error ? err.message : 'Không thể tải lịch sử phiên bản lúc này.',
            }))
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoadingVersionsByPlanId((prev) => ({ ...prev, [planId]: false }))
          }
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [expandedHistoryPlanId, versionsByPlanId])

  const sortedPlans = useMemo(() => {
    return [...plans].sort((a, b) => {
      if (a.id === highlightPlanId) return -1
      if (b.id === highlightPlanId) return 1
      return b.updatedAt.localeCompare(a.updatedAt)
    })
  }, [highlightPlanId, plans])

  const createClassObj = useMemo(
    () => coachClasses.find((c) => c.id === createClassId) ?? null,
    [coachClasses, createClassId],
  )

  const editClassObj = useMemo(
    () => (editingPlan ? coachClasses.find((c) => c.id === editingPlan.classId) ?? null : null),
    [coachClasses, editingPlan],
  )

  const openCreateModal = () => {
    const defaultClassId = selectedClassId || coachClasses[0]?.id || ''
    const cls = coachClasses.find((c) => c.id === defaultClassId)
    setCreateClassId(defaultClassId)
    setCreateScope('CLASS')
    setCreateMemberId(cls?.members[0]?.memberId ?? '')
    setCreateTitle('')
    setCreateContent('')
    setCreateEffectiveDate(clampDateToClass(toIsoDate(new Date()), cls))
    setCreateEffectiveTo(cls?.endDate?.slice(0, 10) ?? '')
    setCreateError(null)
    setCreateOpen(true)
  }

  const handleCreateClassChange = (nextClassId: string) => {
    setCreateClassId(nextClassId)
    const cls = coachClasses.find((c) => c.id === nextClassId)
    setCreateMemberId(cls?.members[0]?.memberId ?? '')
    setCreateEffectiveDate(clampDateToClass(toIsoDate(new Date()), cls))
    setCreateEffectiveTo(cls?.endDate?.slice(0, 10) ?? '')
  }

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!createClassId) {
      setCreateError('Vui lòng chọn lớp học.')
      return
    }
    if (createScope === 'MEMBER' && !createMemberId) {
      setCreateError('Vui lòng chọn học viên cho kế hoạch cá nhân.')
      return
    }
    if (!createTitle.trim() || !createContent.trim()) {
      setCreateError('Tiêu đề và nội dung kế hoạch không được để trống.')
      return
    }
    if (!createEffectiveDate) {
      setCreateError('Vui lòng chọn ngày hiệu lực.')
      return
    }

    setIsCreating(true)
    setCreateError(null)
    try {
      await createTrainingPlanApi(createClassId, {
        scope: createScope,
        memberId: createScope === 'MEMBER' ? Number(createMemberId) : undefined,
        title: createTitle.trim(),
        content: createContent.trim(),
        effectiveDate: createEffectiveDate,
        effectiveTo: createEffectiveTo || undefined,
      })
      showToast({
        variant: 'success',
        title: 'Đã tạo kế hoạch tập luyện',
        description: `Giáo án "${createTitle.trim()}" đã được lưu (phiên bản v1).`,
      })
      setCreateOpen(false)
      await loadPlans()
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Không thể tạo kế hoạch tập luyện.')
    } finally {
      setIsCreating(false)
    }
  }

  const openEditModal = (plan: CoachTrainingPlan) => {
    const cls = coachClasses.find((c) => c.id === plan.classId)
    setEditingPlan(plan)
    setEditTitle(plan.title)
    setEditContent(plan.content)
    setEditEffectiveDate(plan.effectiveDate.slice(0, 10))
    setEditEffectiveTo(cls?.endDate?.slice(0, 10) ?? '')
    setEditChangeNote('')
    setEditError(null)
  }

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingPlan) return
    if (!editTitle.trim() || !editContent.trim()) {
      setEditError('Tiêu đề và nội dung kế hoạch không được để trống.')
      return
    }
    if (!editEffectiveDate) {
      setEditError('Vui lòng chọn ngày hiệu lực.')
      return
    }

    setIsUpdating(true)
    setEditError(null)
    try {
      const updated = await updateTrainingPlanApi(editingPlan.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
        effectiveDate: editEffectiveDate,
        effectiveTo: editEffectiveTo || undefined,
        changeNote: editChangeNote.trim() || undefined,
      })
      showToast({
        variant: 'success',
        title: `Đã cập nhật phiên bản v${updated.currentVersionNo}`,
        description: 'Bản chụp phiên bản mới đã được lưu vào lịch sử.',
      })
      // Invalidate cached versions for this plan so expanding reloads fresh list
      setVersionsByPlanId((prev) => {
        const next = { ...prev }
        delete next[editingPlan.id]
        return next
      })
      setEditingPlan(null)
      await loadPlans()
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Không thể cập nhật kế hoạch tập luyện.')
    } finally {
      setIsUpdating(false)
    }
  }

  const toggleVersionContent = (key: string) => {
    setExpandedVersionKeys((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <CoachPortalLayout
      activeNav="plans"
      badgeText="UC44 · C04 · QUẢN LÝ KẾ HOẠCH TẬP LUYỆN"
      title="KẾ HOẠCH TẬP LUYỆN & PHIÊN BẢN"
      subtitle="Soạn thảo, chỉnh sửa giáo án theo lớp hoặc cá nhân, theo dõi lịch sử phiên bản (v1, v2, v3...) và áp dụng đề xuất từ Gợi ý AI (C05)."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <div className="flex flex-wrap items-center gap-[8px]">
          <Button
            type="button"
            variant="primary"
            disabled={coachClasses.length === 0}
            onClick={openCreateModal}
          >
            + TẠO KẾ HOẠCH MỚI
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              onNavigate(ROUTES.COACH.AI_RECOMMENDATIONS, {
                classId: selectedClassId || coachClasses[0]?.id || '',
              })
            }
          >
            GỢI Ý BÀI TẬP AI (C05)
          </Button>
        </div>
      }
    >
      <div className="mb-[20px] flex flex-wrap items-center justify-between gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[16px]">
        <div className="flex flex-wrap items-center gap-[10px]">
          <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
            Lọc theo lớp:
          </span>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="h-[38px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
          >
            <option value="">Tất cả lớp phụ trách ({coachClasses.length})</option>
            {coachClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>
        <span className="font-sans text-[12px] text-text-muted">
          Tổng số kế hoạch: <strong className="text-text-primary">{sortedPlans.length}</strong>
        </span>
      </div>

      {sortedPlans.length === 0 ? (
        <div className="flex flex-col items-center gap-[12px] rounded-[6px] border border-dashed border-border-default bg-bg-elevated p-[32px] text-center">
          <p className="font-sans text-[14px] text-text-muted">
            Chưa có kế hoạch tập luyện nào cho lớp này.
          </p>
          {coachClasses.length > 0 && (
            <Button type="button" variant="primary" onClick={openCreateModal}>
              + TẠO KẾ HOẠCH ĐẦU TIÊN
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-[16px]">
          {sortedPlans.map((plan) => {
            const isHighlighted = plan.id === highlightPlanId
            const isHistoryOpen = expandedHistoryPlanId === plan.id
            const loadedVersions = versionsByPlanId[plan.id]
            const versions = loadedVersions ?? plan.versions
            const isVersionsLoading = Boolean(loadingVersionsByPlanId[plan.id])
            const versionsError = versionErrorByPlanId[plan.id]
            return (
              <article
                key={plan.id}
                className={[
                  'flex flex-col gap-[14px] rounded-[6px] border bg-bg-elevated p-[20px]',
                  isHighlighted ? 'border-brand-orange' : 'border-border-default',
                ].join(' ')}
              >
                <div className="flex flex-wrap items-start justify-between gap-[12px]">
                  <div className="flex flex-col gap-[6px]">
                    <div className="flex flex-wrap items-center gap-[8px]">
                      <span className="rounded-[4px] bg-brand-orange px-[8px] py-[2px] font-display text-[12px] font-bold uppercase text-black">
                        PHIÊN BẢN v{plan.versionNo}
                      </span>
                      <span className="rounded-[4px] border border-border-default bg-bg-surface px-[8px] py-[2px] font-sans text-[11px] font-semibold text-text-secondary">
                        {plan.className}
                      </span>
                      <span className="rounded-[4px] border border-border-default bg-bg-surface px-[8px] py-[2px] font-sans text-[11px] text-text-muted">
                        {plan.scope === AI_RECOMMENDATION_SCOPE.Class
                          ? 'Phạm vi: Cả lớp'
                          : `Học viên: ${plan.memberName ?? plan.memberId}`}
                      </span>
                      {isHighlighted && (
                        <StatusDot tone="success" label="CẬP NHẬT TỪ GỢI Ý AI (C05)" />
                      )}
                    </div>
                    <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                      {plan.title}
                    </h2>
                    <p className="font-sans text-[12px] text-text-muted">
                      Hiệu lực từ:{' '}
                      <strong className="text-text-secondary">
                        {formatDateVn(plan.effectiveDate)}
                      </strong>{' '}
                      · Cập nhật lúc {formatTimestamp(plan.updatedAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-[8px]">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => openEditModal(plan)}
                    >
                      CHỈNH SỬA (TẠO v{plan.versionNo + 1})
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        setExpandedHistoryPlanId(isHistoryOpen ? null : plan.id)
                      }
                    >
                      {isHistoryOpen
                        ? `ẨN LỊCH SỬ (${versions.length})`
                        : 'LỊCH SỬ PHIÊN BẢN'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        onNavigate(ROUTES.COACH.AI_RECOMMENDATIONS, { classId: plan.classId })
                      }
                    >
                      GỢI Ý AI THÊM
                    </Button>
                  </div>
                </div>

                <pre className="whitespace-pre-wrap rounded-[4px] border border-border-default bg-bg-surface p-[14px] font-sans text-[13px] leading-[1.65] text-text-primary">
                  {plan.content}
                </pre>

                {isHistoryOpen && (
                  <div className="flex flex-col gap-[10px] border-t border-border-default pt-[14px]">
                    <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                      Lịch sử các phiên bản (training_plan_versions)
                    </h3>
                    {isVersionsLoading ? (
                      <p className="font-sans text-[12px] text-text-muted">
                        Đang tải lịch sử phiên bản...
                      </p>
                    ) : versionsError ? (
                      <p className="font-sans text-[12px] text-error">{versionsError}</p>
                    ) : versions.length === 0 ? (
                      <p className="font-sans text-[12px] text-text-muted">
                        Chưa có bản ghi lịch sử phiên bản cho kế hoạch này.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-[8px]">
                        {versions.map((ver) => {
                          const verKey = `${plan.id}-v${ver.versionNo}`
                          const isContentOpen = Boolean(expandedVersionKeys[verKey])
                          return (
                            <div
                              key={verKey}
                              className="flex flex-col gap-[8px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] py-[10px]"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                                <div className="flex flex-col gap-[2px]">
                                  <div className="flex items-center gap-[8px]">
                                    <span className="font-display text-[13px] font-bold text-brand-orange">
                                      v{ver.versionNo}
                                    </span>
                                    <span className="font-sans text-[13px] font-semibold text-text-primary">
                                      {ver.title}
                                    </span>
                                  </div>
                                  {ver.changeNote && (
                                    <p className="font-sans text-[12px] text-text-secondary">
                                      {ver.changeNote}
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-center gap-[10px]">
                                  <span className="font-sans text-[11px] text-text-muted">
                                    Hiệu lực {formatDateVn(ver.effectiveDate)} ·{' '}
                                    {formatTimestamp(ver.createdAt)}
                                  </span>
                                  {ver.content && (
                                    <button
                                      type="button"
                                      onClick={() => toggleVersionContent(verKey)}
                                      className="font-sans text-[11px] font-semibold text-brand-orange hover:underline"
                                    >
                                      {isContentOpen ? 'Ẩn nội dung' : 'Xem nội dung'}
                                    </button>
                                  )}
                                </div>
                              </div>
                              {isContentOpen && ver.content && (
                                <pre className="whitespace-pre-wrap rounded-[4px] border border-border-default bg-bg-elevated p-[10px] font-sans text-[12px] leading-[1.6] text-text-secondary">
                                  {ver.content}
                                </pre>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {/* Create Training Plan Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-[16px]"
          role="dialog"
          aria-modal="true"
          aria-label="Tạo kế hoạch tập luyện mới"
        >
          <div className="flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[6px] border border-border-default bg-bg-elevated">
            <div className="flex items-center justify-between border-b border-border-default px-[20px] py-[16px]">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.5px] text-brand-orange">
                  UC44 · C04 · SOẠN GIÁO ÁN MỚI
                </p>
                <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                  TẠO KẾ HOẠCH TẬP LUYỆN
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-[4px] border border-border-default px-[10px] py-[4px] font-sans text-[12px] text-text-secondary hover:text-text-primary"
              >
                Đóng
              </button>
            </div>

            <form
              onSubmit={(e) => {
                void handleCreateSubmit(e)
              }}
              className="flex flex-1 flex-col gap-[14px] overflow-y-auto p-[20px]"
            >
              <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
                <label className="flex flex-col gap-[4px]">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Lớp học *
                  </span>
                  <select
                    value={createClassId}
                    onChange={(e) => handleCreateClassChange(e.target.value)}
                    className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  >
                    {coachClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-[4px]">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Phạm vi áp dụng *
                  </span>
                  <select
                    value={createScope}
                    onChange={(e) => setCreateScope(e.target.value as 'CLASS' | 'MEMBER')}
                    className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  >
                    <option value="CLASS">Cả lớp (CLASS)</option>
                    <option value="MEMBER">Cá nhân học viên (MEMBER)</option>
                  </select>
                </label>
              </div>

              {createScope === 'MEMBER' && (
                <label className="flex flex-col gap-[4px]">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Học viên áp dụng *
                  </span>
                  <select
                    value={createMemberId}
                    onChange={(e) => setCreateMemberId(e.target.value)}
                    className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  >
                    {createClassObj?.members.length ? (
                      createClassObj.members.map((m) => (
                        <option key={m.memberId} value={m.memberId}>
                          {m.fullName} ({m.memberCode})
                        </option>
                      ))
                    ) : (
                      <option value="">Lớp chưa có học viên</option>
                    )}
                  </select>
                </label>
              )}

              <label className="flex flex-col gap-[4px]">
                <span className="font-sans text-[12px] font-semibold text-text-secondary">
                  Tiêu đề giáo án *
                </span>
                <input
                  type="text"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder="Ví dụ: Giáo án tuần 3-4: Nâng sức bền và kỹ thuật thở"
                  className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
                <label className="flex flex-col gap-[4px]">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Ngày hiệu lực *
                  </span>
                  <input
                    type="date"
                    value={createEffectiveDate}
                    min={createClassObj?.startDate?.slice(0, 10)}
                    max={createClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setCreateEffectiveDate(e.target.value)}
                    className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-[4px]">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Hiệu lực đến ngày (tùy chọn)
                  </span>
                  <input
                    type="date"
                    value={createEffectiveTo}
                    min={createEffectiveDate || createClassObj?.startDate?.slice(0, 10)}
                    max={createClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setCreateEffectiveTo(e.target.value)}
                    className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-[4px]">
                <span className="font-sans text-[12px] font-semibold text-text-secondary">
                  Nội dung kế hoạch tập luyện *
                </span>
                <textarea
                  rows={7}
                  value={createContent}
                  onChange={(e) => setCreateContent(e.target.value)}
                  placeholder="Mô tả chi tiết bài tập, số hiệp, thời lượng, lưu ý kỹ thuật và hồi phục..."
                  className="rounded-[4px] border border-border-default bg-bg-surface p-[12px] font-sans text-[13px] leading-[1.6] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              {createError && <p className="font-sans text-[12px] text-error">{createError}</p>}

              <div className="flex items-center justify-end gap-[10px] border-t border-border-default pt-[14px]">
                <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                  HỦY
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isCreating}
                  loadingText="ĐANG LƯU..."
                >
                  LƯU KẾ HOẠCH (v1)
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Training Plan Modal (creates next version snapshot) */}
      {editingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-[16px]"
          role="dialog"
          aria-modal="true"
          aria-label="Chỉnh sửa kế hoạch tập luyện"
        >
          <div className="flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[6px] border border-border-default bg-bg-elevated">
            <div className="flex items-center justify-between border-b border-border-default px-[20px] py-[16px]">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.5px] text-brand-orange">
                  UC44 · C04 · CẬP NHẬT PHIÊN BẢN v{editingPlan.versionNo} → v
                  {editingPlan.versionNo + 1}
                </p>
                <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                  CHỈNH SỬA KẾ HOẠCH TẬP LUYỆN
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="rounded-[4px] border border-border-default px-[10px] py-[4px] font-sans text-[12px] text-text-secondary hover:text-text-primary"
              >
                Đóng
              </button>
            </div>

            <form
              onSubmit={(e) => {
                void handleEditSubmit(e)
              }}
              className="flex flex-1 flex-col gap-[14px] overflow-y-auto p-[20px]"
            >
              <label className="flex flex-col gap-[4px]">
                <span className="font-sans text-[12px] font-semibold text-text-secondary">
                  Tiêu đề giáo án *
                </span>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
                <label className="flex flex-col gap-[4px]">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Ngày hiệu lực *
                  </span>
                  <input
                    type="date"
                    value={editEffectiveDate}
                    min={editClassObj?.startDate?.slice(0, 10)}
                    max={editClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setEditEffectiveDate(e.target.value)}
                    className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-[4px]">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Hiệu lực đến ngày (tùy chọn)
                  </span>
                  <input
                    type="date"
                    value={editEffectiveTo}
                    min={editEffectiveDate || editClassObj?.startDate?.slice(0, 10)}
                    max={editClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setEditEffectiveTo(e.target.value)}
                    className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-[4px]">
                <span className="font-sans text-[12px] font-semibold text-text-secondary">
                  Nội dung kế hoạch tập luyện *
                </span>
                <textarea
                  rows={7}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="rounded-[4px] border border-border-default bg-bg-surface p-[12px] font-sans text-[13px] leading-[1.6] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-[4px]">
                <span className="font-sans text-[12px] font-semibold text-text-secondary">
                  Ghi chú thay đổi (changeNote)
                </span>
                <input
                  type="text"
                  value={editChangeNote}
                  onChange={(e) => setEditChangeNote(e.target.value)}
                  placeholder="Ví dụ: Giảm tải bài squat cho nhóm mới, bổ sung bài giãn cơ cuối buổi"
                  className="h-[40px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              {editError && <p className="font-sans text-[12px] text-error">{editError}</p>}

              <div className="flex items-center justify-end gap-[10px] border-t border-border-default pt-[14px]">
                <Button type="button" variant="secondary" onClick={() => setEditingPlan(null)}>
                  HỦY
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isUpdating}
                  loadingText="ĐANG CẬP NHẬT..."
                >
                  LƯU PHIÊN BẢN v{editingPlan.versionNo + 1}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </CoachPortalLayout>
  )
}
