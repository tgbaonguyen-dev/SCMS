import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { useAuth } from '@/hooks/useAuth'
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

/**
 * Screen: C04 · Kế hoạch tập luyện của HLV | UC44
 * Displays current training plan versions and version history from real BE APIs,
 * reflecting updates applied from C05 (UC49).
 */
export function CoachTrainingPlansPage({
  initialClassId,
  highlightPlanId,
  onNavigate,
  onLoggedOut,
}: CoachTrainingPlansPageProps) {
  const { session } = useAuth()
  const [coachClasses, setCoachClasses] = useState<CoachClassOption[]>([])
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId ?? '')
  const [plans, setPlans] = useState<CoachTrainingPlan[]>([])
  const [expandedHistoryPlanId, setExpandedHistoryPlanId] = useState<string | null>(
    highlightPlanId ?? null,
  )
  const [versionsByPlanId, setVersionsByPlanId] = useState<
    Record<string, CoachTrainingPlanVersion[]>
  >({})

  const loadPlans = useCallback(async () => {
    try {
      const coachFilterId =
        session?.user.role === USER_ROLE.Coach ? session.user.id : undefined
      const classesList = await listCoachClassesApi(coachFilterId)
      setCoachClasses(classesList)
      const targetClassIds = selectedClassId
        ? [selectedClassId]
        : classesList.map((c) => c.id)
      const list = await listCoachTrainingPlansApi(targetClassIds, classesList)
      setPlans(list)
    } catch {
      setPlans([])
    }
  }, [selectedClassId, session])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPlans()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadPlans])

  // Fetch real version history via GET /api/training-plans/{id}/versions when expanded
  useEffect(() => {
    if (!expandedHistoryPlanId) return
    if (versionsByPlanId[expandedHistoryPlanId]) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getTrainingPlanVersionsApi(expandedHistoryPlanId, controller.signal)
        .then((versions) => {
          setVersionsByPlanId((prev) => ({
            ...prev,
            [expandedHistoryPlanId]: versions,
          }))
        })
        .catch(() => {
          // keep empty history if unavailable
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

  return (
    <CoachPortalLayout
      activeNav="plans"
      badgeText="UC44 · C04 · QUẢN LÝ KẾ HOẠCH TẬP LUYỆN"
      title="KẾ HOẠCH TẬP LUYỆN & PHIÊN BẢN"
      subtitle="Theo dõi giáo án hiện hành theo lớp hoặc từng học viên, lịch sử phiên bản (v1, v2, v3...) và các bản cập nhật được duyệt từ Gợi ý AI (C05)."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <Button
          type="button"
          variant="primary"
          onClick={() =>
            onNavigate(ROUTES.COACH.AI_RECOMMENDATIONS, {
              classId: selectedClassId || coachClasses[0]?.id || '',
            })
          }
        >
          GỢI Ý BÀI TẬP AI (C05)
        </Button>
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
        <div className="rounded-[6px] border border-dashed border-border-default bg-bg-elevated p-[32px] text-center font-sans text-[14px] text-text-muted">
          Chưa có kế hoạch tập luyện nào cho lớp này.
        </div>
      ) : (
        <div className="flex flex-col gap-[16px]">
          {sortedPlans.map((plan) => {
            const isHighlighted = plan.id === highlightPlanId
            const isHistoryOpen = expandedHistoryPlanId === plan.id
            const versions = versionsByPlanId[plan.id] ?? plan.versions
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

                  <div className="flex items-center gap-[8px]">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        setExpandedHistoryPlanId(isHistoryOpen ? null : plan.id)
                      }
                    >
                      {isHistoryOpen
                        ? `ẨN LỊCH SỬ (${versions.length})`
                        : `LỊCH SỬ PHIÊN BẢN`}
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
                    {versions.length === 0 ? (
                      <p className="font-sans text-[12px] text-text-muted">
                        Đang tải lịch sử phiên bản...
                      </p>
                    ) : (
                      <div className="flex flex-col gap-[8px]">
                        {versions.map((ver) => (
                          <div
                            key={`${plan.id}-v${ver.versionNo}`}
                            className="flex flex-wrap items-center justify-between gap-[8px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] py-[10px]"
                          >
                            <div className="flex flex-col gap-[2px]">
                              <div className="flex items-center gap-[8px]">
                                <span className="font-display text-[13px] font-bold text-brand-orange">
                                  v{ver.versionNo}
                                </span>
                                <span className="font-sans text-[13px] font-semibold text-text-primary">
                                  {ver.title}
                                </span>
                              </div>
                              <p className="font-sans text-[12px] text-text-secondary">
                                {ver.changeNote}
                              </p>
                            </div>
                            <span className="font-sans text-[11px] text-text-muted">
                              Hiệu lực {formatDateVn(ver.effectiveDate)} ·{' '}
                              {formatTimestamp(ver.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </CoachPortalLayout>
  )
}
