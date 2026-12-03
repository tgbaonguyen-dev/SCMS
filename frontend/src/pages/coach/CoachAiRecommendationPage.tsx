import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import {
  applyAiRecommendationApi,
  createAiRecommendationApi,
  getAiQuotaApi,
  getAiRecommendationByIdApi,
  listAiRecommendationsApi,
  listCoachClassesApi,
  listCoachTrainingPlansApi,
} from '@/features/ai/api/aiRecommendationApi'
import {
  AI_RECOMMENDATION_SCOPE,
  AI_RECOMMENDATION_STATUS,
  EXERCISE_DIFFICULTY,
  type AiExerciseItem,
  type AiQuotaResponse,
  type AiRecommendationDetail,
  type AiRecommendationScope,
  type CoachClassOption,
  type CoachTrainingPlan,
  type ExerciseDifficulty,
} from '@/features/ai/types/aiRecommendation.types'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { formatDateVn, todayIso } from '@/utils/date'

export interface CoachAiRecommendationPageProps {
  initialClassId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type ActiveTab = 'workspace' | 'history'

const QUICK_PROMPTS = [
  'Tập trung sức bền tim mạch hiệp 3',
  'Giảm tải khớp gối, tăng cường core',
  'Tăng tốc độ phản xạ phòng thủ',
  'Phục hồi chủ động sau tuần tập nặng',
]

function difficultyLabel(difficulty: ExerciseDifficulty): string {
  switch (difficulty) {
    case EXERCISE_DIFFICULTY.Easy:
      return 'Dễ'
    case EXERCISE_DIFFICULTY.Hard:
      return 'Khó'
    default:
      return 'Trung bình'
  }
}

function difficultyBadgeClass(difficulty: ExerciseDifficulty): string {
  switch (difficulty) {
    case EXERCISE_DIFFICULTY.Easy:
      return 'border-success/40 bg-success/10 text-success'
    case EXERCISE_DIFFICULTY.Hard:
      return 'border-error/40 bg-error/10 text-error'
    default:
      return 'border-brand-orange/40 bg-brand-orange/10 text-brand-orange'
  }
}

function formatDateTimeVn(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  const mo = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = date.getFullYear()
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`
}

function clampDateToRange(dateIso: string, minIso?: string, maxIso?: string): string {
  if (minIso && dateIso < minIso) return minIso
  if (maxIso && dateIso > maxIso) return maxIso
  return dateIso
}

/**
 * Screen: C05 · Gợi ý bài tập bằng AI | UC49 (FR-5.1–FR-5.8, FR-1.6, NFR-4, NFR-5)
 * Flow: Select scope (CLASS/MEMBER) + extraPrompt → POST /api/ai/recommendations → poll GET /{id}
 *       → review/edit/delete exercises → POST /{id}/apply → view updated plan version in C04.
 */
export function CoachAiRecommendationPage({
  initialClassId,
  onNavigate,
  onLoggedOut,
}: CoachAiRecommendationPageProps) {
  const { session } = useAuth()
  // Token rotation replaces the session object. Reloading on that would stop result polling.
  const userId = session?.user.id
  const role = session?.user.role
  const { showToast } = useToast()

  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace')
  const [coachClasses, setCoachClasses] = useState<CoachClassOption[]>([])
  const [quota, setQuota] = useState<AiQuotaResponse>({
    usedToday: 0,
    dailyLimit: 20,
    remaining: 20,
  })
  const [historyItems, setHistoryItems] = useState<AiRecommendationDetail[]>([])
  const [historyFilterClassId, setHistoryFilterClassId] = useState<string>('')
  const [existingPlans, setExistingPlans] = useState<CoachTrainingPlan[]>([])

  // Request form state
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId ?? '')
  const [scope, setScope] = useState<AiRecommendationScope>(AI_RECOMMENDATION_SCOPE.Class)
  const [selectedMemberId, setSelectedMemberId] = useState<string>('')
  const [extraPrompt, setExtraPrompt] = useState<string>('')
  const [requestError, setRequestError] = useState<string | null>(null)
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false)

  // Active recommendation & polling state
  const [activeRec, setActiveRec] = useState<AiRecommendationDetail | null>(null)
  const [pollingSeconds, setPollingSeconds] = useState(0)
  const pollIntervalRef = useRef<number | null>(null)
  const elapsedIntervalRef = useRef<number | null>(null)

  // Editable exercises state (review/edit/delete before applying)
  const [editableExercises, setEditableExercises] = useState<AiExerciseItem[]>([])
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<{
    name: string
    setsOrDuration: string
    difficulty: ExerciseDifficulty
    reason: string
  }>({
    name: '',
    setsOrDuration: '',
    difficulty: EXERCISE_DIFFICULTY.Medium,
    reason: '',
  })
  const [editError, setEditError] = useState<string | null>(null)

  // Apply to training plan form state
  const [targetPlanId, setTargetPlanId] = useState<string>('')
  const [planTitle, setPlanTitle] = useState<string>('')
  const [effectiveDate, setEffectiveDate] = useState<string>(() => todayIso())
  const [effectiveTo, setEffectiveTo] = useState<string>('')
  const [applyError, setApplyError] = useState<string | null>(null)
  const [isApplying, setIsApplying] = useState(false)
  const [appliedResult, setAppliedResult] = useState<{
    planId: string
    versionNo: number
    title: string
  } | null>(null)

  const selectedClass = useMemo<CoachClassOption | null>(
    () => coachClasses.find((c) => c.id === selectedClassId) ?? coachClasses[0] ?? null,
    [coachClasses, selectedClassId],
  )

  const consentedMembersCount = useMemo(
    () => (selectedClass ? selectedClass.members.filter((m) => m.aiConsent).length : 0),
    [selectedClass],
  )
  const unconsentedMembersCount = (selectedClass?.members.length ?? 0) - consentedMembersCount

  const activeRecClass = useMemo<CoachClassOption | null>(
    () => (activeRec ? coachClasses.find((c) => c.id === activeRec.classId) ?? null : null),
    [activeRec, coachClasses],
  )

  const isActiveClassClosed = useMemo(() => {
    const status = (activeRecClass?.status ?? '').toUpperCase()
    return status === 'FINISHED' || status === 'CANCELLED'
  }, [activeRecClass])

  const matchingTargetPlans = useMemo(() => {
    if (!activeRec) return []
    return existingPlans.filter(
      (plan) =>
        plan.classId === activeRec.classId &&
        plan.scope === activeRec.scope &&
        (activeRec.scope === AI_RECOMMENDATION_SCOPE.Class || plan.memberId === activeRec.memberId),
    )
  }, [activeRec, existingPlans])

  const selectedExercisesCount = useMemo(
    () => editableExercises.filter((ex) => ex.selected).length,
    [editableExercises],
  )

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current)
      pollIntervalRef.current = null
    }
    if (elapsedIntervalRef.current !== null) {
      window.clearInterval(elapsedIntervalRef.current)
      elapsedIntervalRef.current = null
    }
  }, [])

  const loadInitialData = useCallback(async () => {
    try {
      const coachFilterId = role === USER_ROLE.Coach ? userId : undefined
      const classesList = await listCoachClassesApi(coachFilterId)
      setCoachClasses(classesList)
      const defaultClass =
        (initialClassId ? classesList.find((c) => c.id === initialClassId) : undefined) ??
        classesList[0]
      if (defaultClass) {
        setSelectedClassId((prev) => prev || defaultClass.id)
        setSelectedMemberId((prev) => prev || defaultClass.members[0]?.memberId || '')
      }

      const [quotaRes, historyRes, plansRes] = await Promise.all([
        getAiQuotaApi(),
        listAiRecommendationsApi({ page: 1, pageSize: 30, classesLookup: classesList }),
        listCoachTrainingPlansApi(
          classesList.map((c) => c.id),
          classesList,
        ),
      ])
      setQuota(quotaRes)
      setHistoryItems(historyRes.items)
      setExistingPlans(plansRes)
    } catch {
      // keep fallback state
    }
  }, [initialClassId, role, userId])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInitialData()
    }, 0)
    return () => {
      window.clearTimeout(timer)
      stopPolling()
    }
  }, [loadInitialData, stopPolling])

  const hydrateApplyDefaults = useCallback(
    (
      rec: AiRecommendationDetail,
      plansList: CoachTrainingPlan[],
      classesList: CoachClassOption[] = coachClasses,
    ) => {
      const matching = plansList.filter(
        (plan) =>
          plan.classId === rec.classId &&
          plan.scope === rec.scope &&
          (rec.scope === AI_RECOMMENDATION_SCOPE.Class || plan.memberId === rec.memberId),
      )
      if (matching.length > 0) {
        setTargetPlanId(matching[0].id)
        setPlanTitle(matching[0].title)
      } else {
        setTargetPlanId('')
        setPlanTitle(
          rec.scope === AI_RECOMMENDATION_SCOPE.Member && rec.memberName
            ? `Kế hoạch tập cá nhân — ${rec.memberName}`
            : `Kế hoạch tập ${rec.className} (Gợi ý AI)`,
        )
      }
      const cls = classesList.find((c) => c.id === rec.classId)
      setEffectiveDate(clampDateToRange(todayIso(), cls?.startDate, cls?.endDate))
      setEffectiveTo('')
      setApplyError(null)
    },
    [coachClasses],
  )

  const openRecommendationForReview = useCallback(
    (rec: AiRecommendationDetail) => {
      stopPolling()
      setActiveRec(rec)
      setEditableExercises(rec.exercises.map((ex) => ({ ...ex })))
      setEditingExerciseId(null)
      setEditError(null)
      setAppliedResult(
        rec.appliedPlanId && rec.appliedPlanVersion
          ? {
              planId: rec.appliedPlanId,
              versionNo: rec.appliedPlanVersion,
              title: rec.className,
            }
          : null,
      )
      hydrateApplyDefaults(rec, existingPlans)
      setActiveTab('workspace')
    },
    [existingPlans, hydrateApplyDefaults, stopPolling],
  )

  const startPollingRecommendation = useCallback(
    (recId: string) => {
      stopPolling()
      setPollingSeconds(0)
      const startedAt = Date.now()

      elapsedIntervalRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000)
        setPollingSeconds(secs)
        if (secs >= 60) {
          stopPolling()
          setActiveRec((prev) =>
            prev && prev.id === recId
              ? {
                  ...prev,
                  status: AI_RECOMMENDATION_STATUS.Failed,
                  errorMessage:
                    'Quá 60 giây chưa nhận được phản hồi từ dịch vụ AI. Lần lỗi này không tính lượt.',
                }
              : prev,
          )
        }
      }, 1000)

      pollIntervalRef.current = window.setInterval(() => {
        void (async () => {
          try {
            const detail = await getAiRecommendationByIdApi(recId, coachClasses)
            setActiveRec(detail)
            if (detail.status === AI_RECOMMENDATION_STATUS.Completed) {
              stopPolling()
              setEditableExercises(detail.exercises.map((ex) => ({ ...ex })))
              const [quotaRes, historyRes, plansRes] = await Promise.all([
                getAiQuotaApi(),
                listAiRecommendationsApi({ page: 1, pageSize: 30, classesLookup: coachClasses }),
                listCoachTrainingPlansApi(
                  coachClasses.map((c) => c.id),
                  coachClasses,
                ),
              ])
              setQuota(quotaRes)
              setHistoryItems(historyRes.items)
              setExistingPlans(plansRes)
              hydrateApplyDefaults(detail, plansRes)
              showToast({
                variant: 'success',
                title: 'Gợi ý bài tập đã xong',
                description: `AI đã đề xuất ${detail.exercises.length} bài tập. Hãy xem, sửa hoặc bỏ bớt trước khi đưa vào kế hoạch.`,
              })
            } else if (detail.status === AI_RECOMMENDATION_STATUS.Failed) {
              stopPolling()
              const historyRes = await listAiRecommendationsApi({
                page: 1,
                pageSize: 30,
                classesLookup: coachClasses,
              })
              setHistoryItems(historyRes.items)
              showToast({
                variant: 'error',
                title: 'Gợi ý AI thất bại',
                description:
                  detail.errorMessage ?? 'Dịch vụ AI gặp sự cố. Lần lỗi này không bị trừ lượt.',
              })
            }
          } catch {
            // keep polling until timeout or recovery
          }
        })()
      }, 1100)
    },
    [coachClasses, hydrateApplyDefaults, showToast, stopPolling],
  )

  const handleClassChange = (nextClassId: string) => {
    setSelectedClassId(nextClassId)
    const cls = coachClasses.find((c) => c.id === nextClassId)
    setSelectedMemberId(cls?.members[0]?.memberId ?? '')
    setRequestError(null)
  }

  const handleCreateRecommendation = async (event: FormEvent) => {
    event.preventDefault()
    setRequestError(null)
    setAppliedResult(null)

    if (!selectedClassId) {
      setRequestError('Vui lòng chọn lớp phụ trách trước khi gửi yêu cầu AI.')
      return
    }

    if (scope === AI_RECOMMENDATION_SCOPE.Member && !selectedMemberId) {
      setRequestError('Vui lòng chọn học viên trong lớp trước khi gửi yêu cầu AI.')
      return
    }

    if (quota.remaining <= 0) {
      setRequestError(
        `Bạn đã dùng hết ${quota.dailyLimit} lượt gợi ý hôm nay. Bạn có thể dùng lại sau 00:00.`,
      )
      return
    }

    if (extraPrompt.trim().length > 500) {
      setRequestError('Yêu cầu thêm không được vượt quá 500 ký tự.')
      return
    }

    setIsSubmittingRequest(true)
    try {
      const initialDetail = await createAiRecommendationApi(
        {
          classId: selectedClassId,
          scope,
          memberId: scope === AI_RECOMMENDATION_SCOPE.Member ? selectedMemberId : undefined,
          extraPrompt: extraPrompt.trim() || undefined,
        },
        coachClasses,
      )

      setActiveRec(initialDetail)
      setEditableExercises([])
      setEditingExerciseId(null)

      const historyRes = await listAiRecommendationsApi({
        page: 1,
        pageSize: 30,
        classesLookup: coachClasses,
      })
      setHistoryItems(historyRes.items)

      if (initialDetail.status === AI_RECOMMENDATION_STATUS.Pending) {
        showToast({
          variant: 'info',
          title: 'Đang tạo gợi ý bài tập',
          description:
            initialDetail.skippedUnconsentedCount && initialDetail.skippedUnconsentedCount > 0
              ? `Đã bỏ qua ${initialDetail.skippedUnconsentedCount} học viên chưa đồng ý AI. Bạn sẽ được thông báo khi xong.`
              : 'Đang tạo gợi ý, bạn sẽ được thông báo khi xong.',
        })
        startPollingRecommendation(initialDetail.id)
      } else if (initialDetail.status === AI_RECOMMENDATION_STATUS.Completed) {
        setEditableExercises(initialDetail.exercises.map((ex) => ({ ...ex })))
        hydrateApplyDefaults(initialDetail, existingPlans, coachClasses)
        const latestQuota = await getAiQuotaApi()
        setQuota(latestQuota)
        showToast({
          variant: 'success',
          title: 'Gợi ý bài tập đã xong',
          description:
            initialDetail.skippedUnconsentedCount && initialDetail.skippedUnconsentedCount > 0
              ? `Đã tạo ${initialDetail.exercises.length} bài tập gợi ý (bỏ qua ${initialDetail.skippedUnconsentedCount} học viên chưa đồng ý AI).`
              : `Đã tạo ${initialDetail.exercises.length} bài tập gợi ý từ AI.`,
        })
      }
    } catch (error) {
      setRequestError(
        error instanceof ApiError
          ? error.message
          : 'Không thể gửi yêu cầu gợi ý AI, vui lòng thử lại.',
      )
      // Reload history because backend still logs FAILED recommendation attempts (FR-5.5)
      void listAiRecommendationsApi({
        page: 1,
        pageSize: 30,
        classesLookup: coachClasses,
      })
        .then((historyRes) => setHistoryItems(historyRes.items))
        .catch(() => {
          // ignore secondary history refresh errors
        })
    } finally {
      setIsSubmittingRequest(false)
    }
  }

  const handleToggleExercise = (exerciseId: string) => {
    setEditableExercises((prev) =>
      prev.map((ex) => (ex.id === exerciseId ? { ...ex, selected: !ex.selected } : ex)),
    )
    setApplyError(null)
  }

  const handleStartEditExercise = (ex: AiExerciseItem) => {
    setEditingExerciseId(ex.id)
    setEditDraft({
      name: ex.name,
      setsOrDuration: ex.setsOrDuration,
      difficulty: ex.difficulty,
      reason: ex.reason,
    })
    setEditError(null)
  }

  const handleSaveEditExercise = () => {
    if (!editingExerciseId) return
    const name = editDraft.name.trim()
    const setsOrDuration = editDraft.setsOrDuration.trim()
    const reason = editDraft.reason.trim()

    if (!name || name.length > 150) {
      setEditError('Tên bài tập bắt buộc và tối đa 150 ký tự.')
      return
    }
    if (!setsOrDuration || setsOrDuration.length > 50) {
      setEditError('Số hiệp hoặc thời lượng bắt buộc và tối đa 50 ký tự.')
      return
    }
    if (reason.length > 2000) {
      setEditError('Lý do gợi ý tối đa 2.000 ký tự.')
      return
    }

    setEditableExercises((prev) =>
      prev.map((ex) =>
        ex.id === editingExerciseId
          ? {
              ...ex,
              name,
              setsOrDuration,
              difficulty: editDraft.difficulty,
              reason,
            }
          : ex,
      ),
    )
    setEditingExerciseId(null)
    setEditError(null)
  }

  const handleDeleteExercise = (exerciseId: string) => {
    setEditableExercises((prev) => prev.filter((ex) => ex.id !== exerciseId))
    if (editingExerciseId === exerciseId) {
      setEditingExerciseId(null)
    }
    setApplyError(null)
  }

  const handleAddCustomExercise = () => {
    const newId = `ex-custom-${Date.now()}`
    const newItem: AiExerciseItem = {
      id: newId,
      name: 'Bài tập bổ sung của HLV',
      setsOrDuration: '3 hiệp × 12 lần',
      difficulty: EXERCISE_DIFFICULTY.Medium,
      reason: 'HLV bổ sung trực tiếp khi duyệt giáo án.',
      selected: true,
    }
    setEditableExercises((prev) => [...prev, newItem])
    handleStartEditExercise(newItem)
  }

  const handleDiscardAll = () => {
    setEditableExercises([])
    setActiveRec(null)
    setEditingExerciseId(null)
    setAppliedResult(null)
    showToast({
      variant: 'info',
      title: 'Đã bỏ toàn bộ gợi ý',
      description: 'Kế hoạch tập không thay đổi. Lần gợi ý vẫn được lưu trong tab Lịch sử để đối chiếu.',
    })
  }

  const handleApplyToPlan = async () => {
    if (!activeRec) return
    setApplyError(null)

    if (isActiveClassClosed) {
      setApplyError('Lớp đã kết thúc hoặc đã hủy, không thể tạo hoặc cập nhật kế hoạch tập (UC44).')
      return
    }

    const selected = editableExercises.filter((ex) => ex.selected)
    if (selected.length === 0) {
      setApplyError('Chưa có bài nào được chọn.')
      return
    }

    if (!planTitle.trim()) {
      setApplyError('Vui lòng nhập tiêu đề kế hoạch tập.')
      return
    }

    if (!effectiveDate) {
      setApplyError('Vui lòng chọn ngày hiệu lực.')
      return
    }

    if (
      (activeRecClass?.startDate && effectiveDate < activeRecClass.startDate) ||
      (activeRecClass?.endDate && effectiveDate > activeRecClass.endDate)
    ) {
      setApplyError(
        `Ngày hiệu lực phải nằm trong khoảng thời gian lớp (${formatDateVn(activeRecClass.startDate ?? '')} – ${formatDateVn(activeRecClass.endDate ?? '')}).`,
      )
      return
    }

    if (effectiveTo) {
      if (effectiveTo < effectiveDate) {
        setApplyError('Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.')
        return
      }
      if (activeRecClass?.endDate && effectiveTo > activeRecClass.endDate) {
        setApplyError(
          `Ngày kết thúc hiệu lực không được sau ngày kết thúc lớp (${formatDateVn(activeRecClass.endDate)}).`,
        )
        return
      }
    }

    setIsApplying(true)
    try {
      const result = await applyAiRecommendationApi(activeRec.id, {
        selectedExercises: selected.map((ex) => ({
          name: ex.name,
          setsOrDuration: ex.setsOrDuration,
          difficulty: ex.difficulty,
          reason: ex.reason,
        })),
        targetPlanId: targetPlanId || undefined,
        title: planTitle.trim(),
        effectiveDate,
        effectiveTo: effectiveTo || undefined,
      })

      setAppliedResult({
        planId: result.planId,
        versionNo: result.versionNo,
        title: result.title,
      })

      const [historyRes, plansRes] = await Promise.all([
        listAiRecommendationsApi({ page: 1, pageSize: 30, classesLookup: coachClasses }),
        listCoachTrainingPlansApi(
          coachClasses.map((c) => c.id),
          coachClasses,
        ),
      ])
      setHistoryItems(historyRes.items)
      setExistingPlans(plansRes)
      setActiveRec((prev) =>
        prev
          ? {
              ...prev,
              appliedPlanId: result.planId,
              appliedPlanVersion: result.versionNo,
            }
          : prev,
      )

      showToast({
        variant: 'success',
        title: `Đã đưa vào kế hoạch tập (v${result.versionNo})`,
        description: `Đã lưu ${selected.length} bài tập đã duyệt vào "${result.title}". Mở C04 để kiểm tra phiên bản mới.`,
      })
    } catch (error) {
      setApplyError(
        error instanceof ApiError
          ? error.message
          : 'Không thể lưu vào kế hoạch tập, vui lòng thử lại.',
      )
    } finally {
      setIsApplying(false)
    }
  }

  const filteredHistory = useMemo(() => {
    if (!historyFilterClassId) return historyItems
    return historyItems.filter((item) => item.classId === historyFilterClassId)
  }, [historyFilterClassId, historyItems])

  return (
    <CoachPortalLayout
      activeNav="ai"
      badgeText="UC49 · C05 · TRỢ LÝ GỢI Ý BÀI TẬP AI"
      title="GỢI Ý BÀI TẬP BẰNG AI"
      subtitle="Nhận danh sách bài tập đề xuất dựa trên dữ liệu đã ẩn danh, xem/sửa/xóa từng bài rồi duyệt đưa vào kế hoạch tập (C04). AI không bao giờ tự lưu vào kế hoạch."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <div className="flex flex-wrap items-center gap-[10px]">
          <div
            className={[
              'flex items-center gap-[8px] rounded-[4px] border px-[12px] py-[8px]',
              quota.remaining === 0
                ? 'border-error/40 bg-error/10 text-error'
                : quota.remaining <= 5
                  ? 'border-brand-orange/40 bg-brand-orange/10 text-brand-orange'
                  : 'border-border-default bg-bg-elevated text-text-primary',
            ].join(' ')}
          >
            <span className="font-sans text-[12px] text-text-secondary">Lượt hôm nay:</span>
            <span className="font-display text-[16px] font-bold">
              {quota.remaining}/{quota.dailyLimit}
            </span>
            <span className="font-sans text-[11px] text-text-muted">còn lại</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onNavigate(ROUTES.COACH.PLANS, { classId: selectedClassId })}
          >
            MỞ KẾ HOẠCH TẬP (C04)
          </Button>
        </div>
      }
    >
      {/* Top Tabs */}
      <div className="mb-[20px] flex flex-wrap items-center gap-[8px] border-b border-border-default pb-[12px]">
        <button
          type="button"
          onClick={() => setActiveTab('workspace')}
          className={[
            'rounded-[4px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase tracking-[0.4px] transition-colors',
            activeTab === 'workspace'
              ? 'bg-brand-orange text-black'
              : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary',
          ].join(' ')}
        >
          TẠO & DUYỆT GỢI Ý
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={[
            'rounded-[4px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase tracking-[0.4px] transition-colors',
            activeTab === 'history'
              ? 'bg-brand-orange text-black'
              : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary',
          ].join(' ')}
        >
          LỊCH SỬ GỢI Ý ({historyItems.length})
        </button>
      </div>

      {activeTab === 'workspace' ? (
        <div className="grid grid-cols-1 gap-[24px] xl:grid-cols-[400px_1fr]">
          {/* Left Panel: Request Configuration */}
          <form
            onSubmit={handleCreateRecommendation}
            className="flex flex-col gap-[16px] self-start rounded-[6px] border border-border-default bg-bg-elevated p-[20px]"
          >
            <div className="flex items-center justify-between gap-[8px]">
              <h2 className="font-display text-[18px] font-bold uppercase text-text-primary">
                1. THIẾT LẬP YÊU CẦU AI
              </h2>
              <span className="rounded-[4px] border border-border-default bg-bg-surface px-[8px] py-[2px] font-sans text-[11px] font-medium text-text-muted">
                FR-5.1 · FR-5.7
              </span>
            </div>

            {requestError && (
              <InlineBanner
                variant="error"
                title="Không thể tạo gợi ý"
                description={requestError}
              />
            )}

            {/* Class selector */}
            <label className="flex flex-col gap-[6px]">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                Lớp phụ trách *
              </span>
              <select
                value={selectedClassId}
                onChange={(e) => handleClassChange(e.target.value)}
                className="h-[42px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
              >
                {coachClasses.length === 0 ? (
                  <option value="">Chưa có lớp phụ trách</option>
                ) : (
                  coachClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.members.length} HV)
                    </option>
                  ))
                )}
              </select>
            </label>

            {/* Scope selector */}
            <div className="flex flex-col gap-[6px]">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                Phạm vi gợi ý *
              </span>
              <div className="grid grid-cols-2 gap-[8px]">
                <button
                  type="button"
                  onClick={() => {
                    setScope(AI_RECOMMENDATION_SCOPE.Class)
                    setRequestError(null)
                  }}
                  className={[
                    'rounded-[4px] border px-[12px] py-[10px] text-left font-sans text-[13px] font-semibold transition-colors',
                    scope === AI_RECOMMENDATION_SCOPE.Class
                      ? 'border-brand-orange bg-brand-orange/10 text-brand-orange'
                      : 'border-border-default bg-bg-surface text-text-secondary hover:text-text-primary',
                  ].join(' ')}
                >
                  Cả lớp
                  <span className="mt-[2px] block text-[11px] font-normal text-text-muted">
                    {consentedMembersCount}/{selectedClass?.members.length ?? 0} HV đồng ý AI
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope(AI_RECOMMENDATION_SCOPE.Member)
                    setRequestError(null)
                  }}
                  className={[
                    'rounded-[4px] border px-[12px] py-[10px] text-left font-sans text-[13px] font-semibold transition-colors',
                    scope === AI_RECOMMENDATION_SCOPE.Member
                      ? 'border-brand-orange bg-brand-orange/10 text-brand-orange'
                      : 'border-border-default bg-bg-surface text-text-secondary hover:text-text-primary',
                  ].join(' ')}
                >
                  Một học viên
                  <span className="mt-[2px] block text-[11px] font-normal text-text-muted">
                    Cá nhân hóa mục tiêu
                  </span>
                </button>
              </div>
            </div>

            {/* Member selector when scope === MEMBER */}
            {scope === AI_RECOMMENDATION_SCOPE.Member ? (
              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                  Chọn học viên trong lớp *
                </span>
                <select
                  value={selectedMemberId}
                  onChange={(e) => {
                    setSelectedMemberId(e.target.value)
                    setRequestError(null)
                  }}
                  className="h-[42px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  {(selectedClass?.members ?? []).map((member) => (
                    <option key={member.memberId} value={member.memberId}>
                      {member.fullName} ({member.memberCode}) —{' '}
                      {member.aiConsent ? 'Đã đồng ý AI' : 'Chưa đồng ý AI'}
                    </option>
                  ))}
                </select>
                {(() => {
                  const chosen = (selectedClass?.members ?? []).find(
                    (m) => m.memberId === selectedMemberId,
                  )
                  if (!chosen) return null
                  return chosen.aiConsent ? (
                    <p className="font-sans text-[12px] text-text-muted">
                      Mục tiêu: {chosen.goal}
                      {chosen.latestMetricsSummary ? ` · Chỉ số: ${chosen.latestMetricsSummary}` : ''}
                    </p>
                  ) : (
                    <p className="font-sans text-[12px] text-error">
                      Học viên này chưa bật đồng ý dùng dữ liệu cho AI (FR-1.6). Gửi yêu cầu sẽ bị từ chối và không trừ lượt.
                    </p>
                  )
                })()}
              </label>
            ) : (
              unconsentedMembersCount > 0 && (
                <div className="rounded-[4px] border border-brand-orange/30 bg-brand-orange/5 p-[10px] font-sans text-[12px] leading-[1.5] text-text-secondary">
                  <strong className="text-brand-orange">Lưu ý quyền riêng tư (FR-1.6):</strong> Lớp có{' '}
                  {unconsentedMembersCount} học viên chưa đồng ý AI. Hệ thống sẽ chỉ gom ngữ cảnh của{' '}
                  {consentedMembersCount} học viên đã đồng ý và tự động bỏ qua phần còn lại.
                </div>
              )
            )}

            {/* Extra prompt */}
            <div className="flex flex-col gap-[6px]">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ai-extra-prompt"
                  className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary"
                >
                  Yêu cầu thêm (tùy chọn)
                </label>
                <span className="font-sans text-[11px] text-text-muted">
                  {extraPrompt.length}/500
                </span>
              </div>
              <textarea
                id="ai-extra-prompt"
                rows={3}
                maxLength={500}
                value={extraPrompt}
                onChange={(e) => setExtraPrompt(e.target.value)}
                placeholder="Ví dụ: Tập trung sức bền hiệp cuối, hạn chế bài nhảy mạnh..."
                className="rounded-[4px] border border-border-default bg-bg-surface p-[10px] font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
              />
              <div className="flex flex-wrap gap-[6px]">
                {QUICK_PROMPTS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setExtraPrompt(chip)}
                    className="rounded-[4px] border border-border-default bg-bg-surface px-[8px] py-[4px] font-sans text-[11px] text-text-secondary transition-colors hover:border-brand-orange hover:text-text-primary"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Anonymization guarantee */}
            <div className="rounded-[4px] border border-border-default bg-bg-surface p-[10px] font-sans text-[12px] leading-[1.5] text-text-muted">
              <span className="font-semibold text-text-secondary">Ẩn danh tự động (NFR-4):</span> Chỉ gửi mục tiêu, cấp độ, đề cương khóa, kết quả & chỉ số cơ thể gần nhất. Tuyệt đối không gửi tên, SĐT, email, PAR-Q+ hay sinh hiệu.
            </div>

            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={isSubmittingRequest}
              loadingText="ĐANG GỬI YÊU CẦU..."
              disabled={
                !selectedClassId ||
                (scope === AI_RECOMMENDATION_SCOPE.Member && !selectedMemberId) ||
                quota.remaining <= 0 ||
                activeRec?.status === AI_RECOMMENDATION_STATUS.Pending
              }
            >
              GỬI YÊU CẦU GỢI Ý AI ({quota.remaining}/{quota.dailyLimit})
            </Button>
          </form>

          {/* Right Panel: Polling State + Review/Edit/Delete + Apply */}
          <div className="flex flex-col gap-[20px]">
            {!activeRec ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center gap-[12px] rounded-[6px] border border-dashed border-border-default bg-bg-elevated/60 p-[32px] text-center">
                <p className="font-display text-[20px] font-bold uppercase text-text-primary">
                  CHƯA CÓ KẾT QUẢ GỢI Ý NÀO ĐANG MỞ
                </p>
                <p className="max-w-[460px] font-sans text-[13px] leading-[1.6] text-text-secondary">
                  Chọn lớp, phạm vi và bấm <strong>Gửi yêu cầu gợi ý AI</strong> ở cột bên trái, hoặc mở lại một lần gợi ý đã hoàn thành trong tab <strong>Lịch sử gợi ý</strong>.
                </p>
                {historyItems.some((item) => item.status === AI_RECOMMENDATION_STATUS.Completed) && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const latestCompleted = historyItems.find(
                        (item) => item.status === AI_RECOMMENDATION_STATUS.Completed,
                      )
                      if (latestCompleted) openRecommendationForReview(latestCompleted)
                    }}
                  >
                    MỞ LẦN GỢI Ý GẦN NHẤT
                  </Button>
                )}
              </div>
            ) : activeRec.status === AI_RECOMMENDATION_STATUS.Pending ? (
              <div className="flex min-h-[380px] flex-col items-center justify-center gap-[14px] rounded-[6px] border border-brand-orange/40 bg-bg-elevated p-[32px] text-center">
                <div className="h-[36px] w-[36px] animate-spin rounded-full border-2 border-brand-orange border-t-transparent" />
                <h2 className="font-display text-[22px] font-bold uppercase text-text-primary">
                  AI ĐANG PHÂN TÍCH & TẠO GỢI Ý...
                </h2>
                <p className="max-w-[500px] font-sans text-[13px] leading-[1.6] text-text-secondary">
                  Đang kiểm tra trạng thái xử lý nền (polling) cho{' '}
                  <strong className="text-text-primary">{activeRec.className}</strong>
                  {activeRec.memberName ? ` — ${activeRec.memberName}` : ' (Cả lớp)'}. Đã chờ{' '}
                  <strong className="text-brand-orange">{pollingSeconds}s</strong> / 60s.
                </p>
                <p className="max-w-[520px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] py-[8px] font-sans text-[12px] text-text-muted">
                  {activeRec.anonymizedContextSummary}
                </p>
              </div>
            ) : activeRec.status === AI_RECOMMENDATION_STATUS.Failed ? (
              <div className="flex flex-col gap-[16px] rounded-[6px] border border-error/40 bg-bg-elevated p-[24px]">
                <InlineBanner
                  variant="error"
                  title="Lần gợi ý AI thất bại (không bị trừ lượt)"
                  description={
                    activeRec.errorMessage ??
                    'Dịch vụ AI lỗi hoặc trả kết quả sai cấu trúc. Bạn có thể gửi lại yêu cầu.'
                  }
                />
                <div className="flex justify-end">
                  <Button type="button" variant="secondary" onClick={() => setActiveRec(null)}>
                    ĐÓNG & THỬ LẠI
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {/* Completed Recommendation Header */}
                <div className="flex flex-col gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[20px]">
                  <div className="flex flex-wrap items-start justify-between gap-[12px]">
                    <div className="flex flex-col gap-[4px]">
                      <div className="flex flex-wrap items-center gap-[8px]">
                        <StatusDot tone="success" label="HOÀN THÀNH" />
                        <span className="font-sans text-[12px] text-text-muted">
                          {formatDateTimeVn(activeRec.completedAt ?? activeRec.createdAt)}
                        </span>
                        <span className="rounded-[4px] border border-border-default bg-bg-surface px-[8px] py-[2px] font-sans text-[11px] font-semibold text-text-secondary">
                          {activeRec.scope === AI_RECOMMENDATION_SCOPE.Class
                            ? 'Phạm vi: Cả lớp'
                            : `Học viên: ${activeRec.memberName}`}
                        </span>
                      </div>
                      <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                        2. DUYỆT, SỬA HOẶC XÓA BÀI TẬP ({selectedExercisesCount}/{editableExercises.length} ĐÃ CHỌN)
                      </h2>
                    </div>
                    <div className="flex items-center gap-[8px]">
                      <Button type="button" variant="secondary" onClick={handleAddCustomExercise}>
                        + THÊM BÀI TẬP
                      </Button>
                      <Button type="button" variant="secondary" onClick={handleDiscardAll}>
                        BỎ TOÀN BỘ GỢI Ý
                      </Button>
                    </div>
                  </div>

                  <p className="rounded-[4px] border border-border-default bg-bg-surface px-[12px] py-[8px] font-sans text-[12px] text-text-muted">
                    {activeRec.anonymizedContextSummary}
                  </p>

                  {activeRec.skippedUnconsentedCount && activeRec.skippedUnconsentedCount > 0 ? (
                    <InlineBanner
                      variant="info"
                      title={`Đã bỏ qua ${activeRec.skippedUnconsentedCount} học viên chưa đồng ý AI`}
                      description="Chỉ dữ liệu đã ẩn danh của các học viên bật đồng ý AI được sử dụng để tạo danh sách bài tập này."
                    />
                  ) : null}

                  {appliedResult && (
                    <div className="flex flex-wrap items-center justify-between gap-[12px] rounded-[4px] border border-success/40 bg-success/10 p-[14px]">
                      <div className="flex flex-col gap-[2px]">
                        <p className="font-sans text-[13px] font-semibold text-success">
                          Đã cập nhật kế hoạch tập lên phiên bản v{appliedResult.versionNo}
                        </p>
                        <p className="font-sans text-[12px] text-text-secondary">
                          {appliedResult.title} · Mở màn hình C04 để kiểm tra nội dung và lịch sử phiên bản mới.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() =>
                          onNavigate(ROUTES.COACH.PLANS, {
                            classId: activeRec.classId,
                            highlightPlanId: appliedResult.planId,
                          })
                        }
                      >
                        MỞ KẾ HOẠCH TẬP (C04) →
                      </Button>
                    </div>
                  )}

                  {/* Exercise Review Cards */}
                  <div className="flex flex-col gap-[12px]">
                    {editableExercises.length === 0 ? (
                      <div className="rounded-[4px] border border-dashed border-border-default p-[20px] text-center font-sans text-[13px] text-text-muted">
                        Không còn bài tập nào trong danh sách. Bấm <strong>+ Thêm bài tập</strong> hoặc tạo gợi ý mới.
                      </div>
                    ) : (
                      editableExercises.map((ex, idx) => {
                        const isEditing = editingExerciseId === ex.id
                        return (
                          <div
                            key={ex.id}
                            className={[
                              'rounded-[6px] border p-[14px] transition-colors',
                              ex.selected
                                ? 'border-border-default bg-bg-surface'
                                : 'border-border-default/50 bg-bg-surface/40 opacity-65',
                            ].join(' ')}
                          >
                            {isEditing ? (
                              <div className="flex flex-col gap-[10px]">
                                <div className="flex items-center justify-between">
                                  <span className="font-sans text-[12px] font-semibold uppercase text-brand-orange">
                                    Chỉnh sửa bài tập #{idx + 1}
                                  </span>
                                  {editError && (
                                    <span className="font-sans text-[12px] text-error">
                                      {editError}
                                    </span>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-2">
                                  <label className="flex flex-col gap-[4px] sm:col-span-2">
                                    <span className="font-sans text-[11px] font-semibold uppercase text-text-muted">
                                      Tên bài tập (1–150 ký tự) *
                                    </span>
                                    <input
                                      type="text"
                                      maxLength={150}
                                      value={editDraft.name}
                                      onChange={(e) =>
                                        setEditDraft((prev) => ({ ...prev, name: e.target.value }))
                                      }
                                      className="h-[38px] rounded-[4px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                                    />
                                  </label>
                                  <label className="flex flex-col gap-[4px]">
                                    <span className="font-sans text-[11px] font-semibold uppercase text-text-muted">
                                      Số hiệp / Thời lượng (≤ 50 ký tự) *
                                    </span>
                                    <input
                                      type="text"
                                      maxLength={50}
                                      value={editDraft.setsOrDuration}
                                      onChange={(e) =>
                                        setEditDraft((prev) => ({
                                          ...prev,
                                          setsOrDuration: e.target.value,
                                        }))
                                      }
                                      className="h-[38px] rounded-[4px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                                    />
                                  </label>
                                  <label className="flex flex-col gap-[4px]">
                                    <span className="font-sans text-[11px] font-semibold uppercase text-text-muted">
                                      Mức độ *
                                    </span>
                                    <select
                                      value={editDraft.difficulty}
                                      onChange={(e) =>
                                        setEditDraft((prev) => ({
                                          ...prev,
                                          difficulty: e.target.value as ExerciseDifficulty,
                                        }))
                                      }
                                      className="h-[38px] rounded-[4px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                                    >
                                      <option value={EXERCISE_DIFFICULTY.Easy}>Dễ</option>
                                      <option value={EXERCISE_DIFFICULTY.Medium}>Trung bình</option>
                                      <option value={EXERCISE_DIFFICULTY.Hard}>Khó</option>
                                    </select>
                                  </label>
                                  <label className="flex flex-col gap-[4px] sm:col-span-2">
                                    <span className="font-sans text-[11px] font-semibold uppercase text-text-muted">
                                      Lý do gợi ý (≤ 2.000 ký tự)
                                    </span>
                                    <textarea
                                      rows={2}
                                      maxLength={2000}
                                      value={editDraft.reason}
                                      onChange={(e) =>
                                        setEditDraft((prev) => ({
                                          ...prev,
                                          reason: e.target.value,
                                        }))
                                      }
                                      className="rounded-[4px] border border-border-default bg-bg-elevated p-[8px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                                    />
                                  </label>
                                </div>
                                <div className="flex justify-end gap-[8px]">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => {
                                      setEditingExerciseId(null)
                                      setEditError(null)
                                    }}
                                  >
                                    HỦY
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="primary"
                                    onClick={handleSaveEditExercise}
                                  >
                                    LƯU CHỈNH SỬA
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-start justify-between gap-[12px]">
                                <label className="flex flex-1 cursor-pointer items-start gap-[12px]">
                                  <input
                                    type="checkbox"
                                    checked={ex.selected}
                                    onChange={() => handleToggleExercise(ex.id)}
                                    className="mt-[3px] h-[16px] w-[16px] accent-brand-orange"
                                  />
                                  <div className="flex flex-col gap-[4px]">
                                    <div className="flex flex-wrap items-center gap-[8px]">
                                      <span className="font-sans text-[14px] font-semibold text-text-primary">
                                        {idx + 1}. {ex.name}
                                      </span>
                                      <span className="rounded-[4px] border border-border-default bg-bg-elevated px-[8px] py-[2px] font-sans text-[11px] font-semibold text-text-secondary">
                                        {ex.setsOrDuration}
                                      </span>
                                      <span
                                        className={[
                                          'rounded-[4px] border px-[8px] py-[2px] font-sans text-[11px] font-semibold',
                                          difficultyBadgeClass(ex.difficulty),
                                        ].join(' ')}
                                      >
                                        {difficultyLabel(ex.difficulty)}
                                      </span>
                                    </div>
                                    <p className="font-sans text-[12px] leading-[1.5] text-text-secondary">
                                      Lý do: {ex.reason || 'Không có ghi chú.'}
                                    </p>
                                  </div>
                                </label>
                                <div className="flex shrink-0 items-center gap-[6px]">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditExercise(ex)}
                                    className="rounded-[4px] border border-border-default bg-bg-elevated px-[10px] py-[5px] font-sans text-[11px] font-semibold text-text-secondary transition-colors hover:border-brand-orange hover:text-text-primary"
                                  >
                                    SỬA
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteExercise(ex.id)}
                                    className="rounded-[4px] border border-error/30 bg-error/5 px-[10px] py-[5px] font-sans text-[11px] font-semibold text-error transition-colors hover:bg-error/15"
                                  >
                                    XÓA
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Apply to Training Plan Panel */}
                <div className="flex flex-col gap-[14px] rounded-[6px] border border-brand-orange/30 bg-bg-elevated p-[20px]">
                  <div className="flex flex-wrap items-center justify-between gap-[8px]">
                    <h3 className="font-display text-[18px] font-bold uppercase text-text-primary">
                      3. ĐƯA VÀO KẾ HOẠCH TẬP (TRAINING_PLANS)
                    </h3>
                    <span className="font-sans text-[12px] text-text-muted">
                      Đã chọn {selectedExercisesCount} bài tập để lưu
                    </span>
                  </div>

                  {isActiveClassClosed && (
                    <InlineBanner
                      variant="warning"
                      title="Lớp đã kết thúc hoặc đã hủy"
                      description="Không thể tạo hoặc cập nhật kế hoạch tập cho lớp ở trạng thái FINISHED / CANCELLED (UC44)."
                    />
                  )}

                  {applyError && (
                    <InlineBanner
                      variant="error"
                      title="Không thể đưa vào kế hoạch"
                      description={applyError}
                    />
                  )}

                  <div className="grid grid-cols-1 gap-[12px] md:grid-cols-2">
                    <label className="flex flex-col gap-[6px] md:col-span-2">
                      <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                        Kế hoạch đích (Cập nhật phiên bản mới hoặc tạo mới)
                      </span>
                      <select
                        value={targetPlanId}
                        disabled={isActiveClassClosed}
                        onChange={(e) => {
                          const nextId = e.target.value
                          setTargetPlanId(nextId)
                          const chosen = matchingTargetPlans.find((p) => p.id === nextId)
                          if (chosen) {
                            setPlanTitle(chosen.title)
                          }
                        }}
                        className="h-[42px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                      >
                        {matchingTargetPlans.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            Cập nhật: {plan.title} (v{plan.versionNo} → v{plan.versionNo + 1})
                          </option>
                        ))}
                        <option value="">+ Tạo kế hoạch tập mới (v1)</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-[6px] md:col-span-2">
                      <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                        Tiêu đề kế hoạch *
                      </span>
                      <input
                        type="text"
                        value={planTitle}
                        disabled={isActiveClassClosed}
                        onChange={(e) => setPlanTitle(e.target.value)}
                        placeholder="Nhập tiêu đề kế hoạch tập..."
                        className="h-[42px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                      />
                    </label>

                    <label className="flex flex-col gap-[6px]">
                      <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                        Hiệu lực từ ngày *
                        {activeRecClass?.startDate && activeRecClass?.endDate
                          ? ` (${formatDateVn(activeRecClass.startDate)} – ${formatDateVn(activeRecClass.endDate)})`
                          : ''}
                      </span>
                      <input
                        type="date"
                        value={effectiveDate}
                        min={activeRecClass?.startDate}
                        max={activeRecClass?.endDate}
                        disabled={isActiveClassClosed}
                        onChange={(e) => setEffectiveDate(e.target.value)}
                        className="h-[42px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                      />
                    </label>

                    <label className="flex flex-col gap-[6px]">
                      <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                        Đến ngày (tùy chọn)
                      </span>
                      <input
                        type="date"
                        value={effectiveTo}
                        min={effectiveDate || activeRecClass?.startDate}
                        max={activeRecClass?.endDate}
                        disabled={isActiveClassClosed}
                        onChange={(e) => setEffectiveTo(e.target.value)}
                        className="h-[42px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-[12px] pt-[4px]">
                    <p className="font-sans text-[12px] text-text-muted">
                      Chỉ các bài đã tick chọn và chỉnh sửa ở trên mới được ghi vào phiên bản kế hoạch tập mới (FR-5.4).
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      disabled={isActiveClassClosed}
                      isLoading={isApplying}
                      loadingText="ĐANG LƯU KẾ HOẠCH..."
                      onClick={() => {
                        void handleApplyToPlan()
                      }}
                    >
                      ĐƯA VÀO KẾ HOẠCH TẬP ({selectedExercisesCount} BÀI)
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Tab 2: History of AI Recommendations */
        <div className="flex flex-col gap-[16px]">
          <div className="flex flex-wrap items-center justify-between gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[16px]">
            <div className="flex flex-wrap items-center gap-[10px]">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                Lọc theo lớp:
              </span>
              <select
                value={historyFilterClassId}
                onChange={(e) => setHistoryFilterClassId(e.target.value)}
                className="h-[38px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              >
                <option value="">Tất cả lớp phụ trách ({historyItems.length})</option>
                {coachClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
            <span className="font-sans text-[12px] text-text-muted">
              Mỗi lần gợi ý đều được lưu để đối chiếu (FR-5.5). Lần lỗi không bị trừ lượt.
            </span>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="rounded-[6px] border border-dashed border-border-default bg-bg-elevated p-[32px] text-center font-sans text-[14px] text-text-muted">
              Chưa có lịch sử gợi ý AI nào cho bộ lọc này.
            </div>
          ) : (
            <div className="flex flex-col gap-[12px]">
              {filteredHistory.map((item) => {
                const statusTone =
                  item.status === AI_RECOMMENDATION_STATUS.Completed
                    ? 'success'
                    : item.status === AI_RECOMMENDATION_STATUS.Pending
                      ? 'warning'
                      : 'danger'
                const statusText =
                  item.status === AI_RECOMMENDATION_STATUS.Completed
                    ? 'XONG'
                    : item.status === AI_RECOMMENDATION_STATUS.Pending
                      ? 'ĐANG XỬ LÝ'
                      : 'LỖI'
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-[16px] rounded-[6px] border border-border-default bg-bg-elevated p-[16px]"
                  >
                    <div className="flex flex-col gap-[6px]">
                      <div className="flex flex-wrap items-center gap-[10px]">
                        <StatusDot tone={statusTone} label={statusText} />
                        <span className="font-sans text-[14px] font-semibold text-text-primary">
                          {item.className}
                        </span>
                        <span className="rounded-[4px] border border-border-default bg-bg-surface px-[8px] py-[2px] font-sans text-[11px] text-text-secondary">
                          {item.scope === AI_RECOMMENDATION_SCOPE.Class
                            ? 'Cả lớp'
                            : `Học viên: ${item.memberName ?? item.memberId}`}
                        </span>
                        {item.appliedPlanVersion && (
                          <span className="rounded-[4px] border border-success/40 bg-success/10 px-[8px] py-[2px] font-sans text-[11px] font-semibold text-success">
                            Đã áp dụng → v{item.appliedPlanVersion}
                          </span>
                        )}
                      </div>
                      <p className="font-sans text-[12px] text-text-secondary">
                        Thời điểm: {formatDateTimeVn(item.createdAt)} ·{' '}
                        {item.status === AI_RECOMMENDATION_STATUS.Completed
                          ? `${item.exercises.length} bài tập đề xuất`
                          : item.errorMessage ?? 'Đang chờ kết quả từ dịch vụ AI'}
                      </p>
                      {item.extraPrompt && (
                        <p className="font-sans text-[12px] text-text-muted">
                          Yêu cầu thêm: “{item.extraPrompt}”
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-[8px]">
                      {item.appliedPlanId && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() =>
                            onNavigate(ROUTES.COACH.PLANS, {
                              classId: item.classId,
                              highlightPlanId: item.appliedPlanId ?? '',
                            })
                          }
                        >
                          {item.appliedPlanVersion ? `XEM C04 (v${item.appliedPlanVersion})` : 'XEM C04'}
                        </Button>
                      )}
                      {item.status === AI_RECOMMENDATION_STATUS.Completed && (
                        <Button
                          type="button"
                          variant="primary"
                          onClick={() => openRecommendationForReview(item)}
                        >
                          MỞ XEM & DUYỆT
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </CoachPortalLayout>
  )
}
