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
  getClassTrainingPlansStrictApi,
  listAiRecommendationsApi,
  listCoachClassesApi,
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
import { formatDateTimeVn, formatDateVn, todayIso } from '@/utils/date'

export interface CoachAiRecommendationPageProps {
  initialClassId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type ActiveTab = 'workspace' | 'history'

const HISTORY_PAGE_SIZE = 20

/** Keeps the server order, drops a record that appears twice (e.g. a new recommendation shifted the pages). */
function dedupeHistory(items: AiRecommendationDetail[]): AiRecommendationDetail[] {
  const seen = new Set<string | number>()
  return items.filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
}

/** Every class's plans, throwing if ANY class fails: an incomplete list must never be treated as "plan deleted". */
async function fetchAllPlansStrict(classes: CoachClassOption[]): Promise<CoachTrainingPlan[]> {
  const lists = await Promise.all(classes.map((c) => getClassTrainingPlansStrictApi(c.id, classes)))
  return lists.flat()
}

type TargetPlanState =
  | { status: 'idle' }
  | { status: 'loading'; planId: string }
  | { status: 'ready'; plan: CoachTrainingPlan }
  | { status: 'error'; planId: string; message: string }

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
      return 'border-status-success/40 bg-status-success/10 text-status-success'
    case EXERCISE_DIFFICULTY.Hard:
      return 'border-status-danger/40 bg-status-danger/10 text-status-danger'
    default:
      return 'border-brand-orange/40 bg-brand-orange/10 text-brand-orange'
  }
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
  /** FR-4.11: only the Coach may request or apply AI recommendations (backend: Coach-only). Manager keeps read-only history and details. */
  const isCoachUser = role === USER_ROLE.Coach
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
  const [historyTotal, setHistoryTotal] = useState(0)
  const [initialError, setInitialError] = useState<string | null>(null)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  /** A failed "load more": the pages already shown stay, the cursor is not advanced. */
  const [historyMoreError, setHistoryMoreError] = useState<string | null>(null)
  const historyFilterRef = useRef('')
  const historyRequestRef = useRef(0)
  const [confirmReplacePlan, setConfirmReplacePlan] = useState(false)
  const [existingPlans, setExistingPlans] = useState<CoachTrainingPlan[]>([])
  /** 'ready' only after a COMPLETE successful load; deletion is inferred from absence only in that state. */
  const [plansStatus, setPlansStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  // Request form state
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId ?? '')
  const [scope, setScope] = useState<AiRecommendationScope>(AI_RECOMMENDATION_SCOPE.Class)
  const [selectedMemberId, setSelectedMemberId] = useState<string>('')
  const [extraPrompt, setExtraPrompt] = useState<string>('')
  const [requestError, setRequestError] = useState<string | null>(null)
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false)

  // Active recommendation & polling state
  const [activeRec, setActiveRec] = useState<AiRecommendationDetail | null>(null)
  useEffect(() => {
    activeRecIdRef.current = activeRec?.id ?? null
  }, [activeRec?.id])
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
  /** Authoritative state of the plan being updated; dates come from here, never from form defaults. */
  const [targetPlan, setTargetPlan] = useState<TargetPlanState>({ status: 'idle' })
  const targetRequestRef = useRef(0)
  const applyLockRef = useRef(false)
  const [planTitle, setPlanTitle] = useState<string>('')
  const [effectiveDate, setEffectiveDate] = useState<string>(() => todayIso())
  const [effectiveTo, setEffectiveTo] = useState<string>('')
  const [applyError, setApplyError] = useState<string | null>(null)
  /** Id of the recommendation whose application request is in flight (the request belongs to THAT recommendation). */
  const [applyingRecId, setApplyingRecId] = useState<string | null>(null)
  const activeRecIdRef = useRef<string | null>(null)
  const [targetChanged, setTargetChanged] = useState<{ was: string; now: string } | null>(null)
  const isApplying = applyingRecId !== null && applyingRecId === activeRec?.id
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

  /** The backend skips members without AI consent, so block requests that would reach nobody. */
  const consentBlockReason = useMemo(() => {
    if (!selectedClass) return null
    if (scope === AI_RECOMMENDATION_SCOPE.Member) {
      const chosen = selectedClass.members.find((m) => m.memberId === selectedMemberId)
      if (chosen && !chosen.aiConsent) {
        return `${chosen.fullName} chưa đồng ý dùng AI nên không thể gửi gợi ý riêng cho học viên này.`
      }
      return null
    }
    if (selectedClass.members.length === 0) return 'Lớp chưa có học viên nên chưa thể gợi ý bài tập.'
    if (selectedClass.members.every((m) => !m.aiConsent)) {
      return 'Chưa có học viên nào trong lớp đồng ý dùng AI nên chưa thể gửi gợi ý cho cả lớp.'
    }
    return null
  }, [scope, selectedClass, selectedMemberId])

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

  /**
   * History = ONE dataset {items, totalCount, page cursor} that is only ever replaced or extended through the two
   * functions below, both guarded by `historyRequestRef`:
   *   - readHistoryFirstPage + applyHistoryPage REPLACE it with page 1 and reset the cursor to 1;
   *   - loadHistory({append:true}) EXTENDS it with page `cursor + 1` and moves the cursor only on success.
   * Every read takes a token when it STARTS; an answer is applied only while its token is still the latest, so a late
   * page can never be appended to a refreshed list or to another class filter, and a late refresh can never overwrite a
   * newer filter. The class filter is captured at read time, not when the answer arrives.
   */
  const readHistoryFirstPage = useCallback(async (classesLookup: CoachClassOption[]) => {
    const token = ++historyRequestRef.current
    const res = await listAiRecommendationsApi({
      page: 1,
      pageSize: HISTORY_PAGE_SIZE,
      classId: historyFilterRef.current || undefined,
      classesLookup,
    })
    return { res, token }
  }, [])

  const applyHistoryPage = useCallback(
    (read: { res: { items: AiRecommendationDetail[]; totalCount: number }; token: number }) => {
      if (historyRequestRef.current !== read.token) return
      setHistoryItems(dedupeHistory(read.res.items))
      setHistoryTotal(read.res.totalCount)
      setHistoryPage(1)
      setHistoryError(null)
      setHistoryMoreError(null)
      setHistoryLoading(false)
    },
    [],
  )

  const refreshPlans = useCallback(async (classes: CoachClassOption[]): Promise<CoachTrainingPlan[] | null> => {
    try {
      const plans = await fetchAllPlansStrict(classes)
      setExistingPlans(plans)
      setPlansStatus('ready')
      return plans
    } catch {
      setPlansStatus('error')
      return null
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

      // The plan list only qualifies the history (target choice, "plan deleted" flag). Its failure must not hide the
      // quota or the history, and must never be read as "no plans": it just leaves plansStatus = 'error'.
      const [quotaRes, historyRes, plansRes] = await Promise.all([
        getAiQuotaApi(),
        readHistoryFirstPage(classesList),
        fetchAllPlansStrict(classesList).catch(() => null),
      ])
      setQuota(quotaRes)
      applyHistoryPage(historyRes)
      if (plansRes) {
        setExistingPlans(plansRes)
        setPlansStatus('ready')
      } else {
        setPlansStatus('error')
      }
      setInitialError(null)
    } catch (err) {
      setInitialError(
        err instanceof Error ? err.message : 'Không tải được dữ liệu gợi ý AI. Hãy thử lại.',
      )
    }
  }, [applyHistoryPage, initialClassId, readHistoryFirstPage, role, userId])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInitialData()
    }, 0)
    return () => {
      window.clearTimeout(timer)
      stopPolling()
    }
  }, [loadInitialData, stopPolling])

  /** Re-reads the plan from the server so the applied dates are the stored ones. Late answers are dropped. */
  const loadTargetPlan = useCallback(
    async (planId: string, classId: string) => {
      const token = targetRequestRef.current + 1
      targetRequestRef.current = token
      setTargetPlan({ status: 'loading', planId })
      try {
        const plans = await getClassTrainingPlansStrictApi(classId, coachClasses)
        if (targetRequestRef.current !== token) return
        const plan = plans.find((p) => p.id === planId)
        if (!plan) {
          setTargetPlan({
            status: 'error',
            planId,
            message: 'Kế hoạch đích không còn tồn tại (có thể đã bị xóa). Hãy chọn kế hoạch khác.',
          })
          return
        }
        setTargetPlan({ status: 'ready', plan })
        setEffectiveDate(plan.effectiveDate.slice(0, 10))
        setEffectiveTo((plan.effectiveTo ?? '').slice(0, 10))
      } catch (err) {
        if (targetRequestRef.current !== token) return
        setTargetPlan({
          status: 'error',
          planId,
          message:
            err instanceof Error ? err.message : 'Không tải được kế hoạch đích. Hãy thử lại.',
        })
      }
    },
    [coachClasses],
  )

  /** Defaults that apply ONLY to a brand-new plan. An existing plan keeps its own dates. */
  const applyNewPlanDefaults = useCallback(
    (rec: AiRecommendationDetail, classesList: CoachClassOption[]) => {
      targetRequestRef.current += 1
      setTargetPlan({ status: 'idle' })
      setTargetPlanId('')
      setPlanTitle(
        rec.scope === AI_RECOMMENDATION_SCOPE.Member && rec.memberName
          ? `Kế hoạch tập cá nhân — ${rec.memberName}`
          : `Kế hoạch tập ${rec.className} (Gợi ý AI)`,
      )
      const cls = classesList.find((c) => c.id === rec.classId)
      setEffectiveDate(clampDateToRange(todayIso(), cls?.startDate, cls?.endDate))
      setEffectiveTo('')
    },
    [],
  )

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
        setConfirmReplacePlan(false)
        setTargetChanged(null)
        void loadTargetPlan(matching[0].id, rec.classId)
      } else {
        applyNewPlanDefaults(rec, classesList)
      }
      setApplyError(null)
    },
    [applyNewPlanDefaults, coachClasses, loadTargetPlan],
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
              const [quotaRes, historyRes] = await Promise.all([
                getAiQuotaApi(),
                readHistoryFirstPage(coachClasses),
              ])
              const plansRes = await refreshPlans(coachClasses)
              setQuota(quotaRes)
              applyHistoryPage(historyRes)
              hydrateApplyDefaults(detail, plansRes ?? existingPlans)
              showToast({
                variant: 'success',
                title: 'Gợi ý bài tập đã xong',
                description: `AI đã đề xuất ${detail.exercises.length} bài tập. Hãy xem, sửa hoặc bỏ bớt trước khi đưa vào kế hoạch.`,
              })
            } else if (detail.status === AI_RECOMMENDATION_STATUS.Failed) {
              stopPolling()
              const historyRes = await readHistoryFirstPage(coachClasses)
              applyHistoryPage(historyRes)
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
    [applyHistoryPage, coachClasses, existingPlans, hydrateApplyDefaults, readHistoryFirstPage, refreshPlans, showToast, stopPolling],
  )

  const handleClassChange = (nextClassId: string) => {
    setSelectedClassId(nextClassId)
    const cls = coachClasses.find((c) => c.id === nextClassId)
    setSelectedMemberId(cls?.members[0]?.memberId ?? '')
    setRequestError(null)
  }

  const handleCreateRecommendation = async (event: FormEvent) => {
    event.preventDefault()
    if (!isCoachUser) return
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

      const historyRes = await readHistoryFirstPage(coachClasses)
      applyHistoryPage(historyRes)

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
      void readHistoryFirstPage(coachClasses)
        .then((historyRes) => applyHistoryPage(historyRes))
        .catch(() => {
          // ignore secondary history refresh errors
        })
    } finally {
      setIsSubmittingRequest(false)
    }
  }

  const handleToggleExercise = (exerciseId: string) => {
    if (!isCoachUser) return
    setEditableExercises((prev) =>
      prev.map((ex) => (ex.id === exerciseId ? { ...ex, selected: !ex.selected } : ex)),
    )
    setApplyError(null)
  }

  const handleStartEditExercise = (ex: AiExerciseItem) => {
    if (!isCoachUser) return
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
    if (!isCoachUser) return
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
    if (!isCoachUser) return
    setEditableExercises((prev) => prev.filter((ex) => ex.id !== exerciseId))
    if (editingExerciseId === exerciseId) {
      setEditingExerciseId(null)
    }
    setApplyError(null)
  }

  const handleAddCustomExercise = () => {
    if (!isCoachUser) return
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
    if (!isCoachUser) return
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
    if (!isCoachUser || !activeRec || applyLockRef.current) return
    setApplyError(null)
    setTargetChanged(null)

    if (activeRec.appliedPlanId) {
      setApplyError(
        `Gợi ý này đã được áp dụng vào kế hoạch #${activeRec.appliedPlanId}. Hãy tạo gợi ý mới để áp dụng tiếp.`,
      )
      return
    }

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

    // Everything below is captured NOW: the request and its outcome belong to this recommendation and target.
    const recommendationId = activeRec.id
    const classId = activeRec.classId
    const stillActive = () => activeRecIdRef.current === recommendationId

    applyLockRef.current = true
    setApplyingRecId(recommendationId)
    try {
      let datesToSend: { effectiveDate: string; effectiveTo?: string }
      if (targetPlanId) {
        if (targetPlan.status !== 'ready' || targetPlan.plan.id !== targetPlanId) {
          setApplyError('Chưa tải xong kế hoạch đích. Hãy đợi hoặc bấm thử lại trước khi lưu.')
          return
        }
        // Another client may have changed the plan after the coach selected/confirmed it: read it again RIGHT before
        // submitting and ask for a new confirmation if anything relevant moved. (This narrows the window; the backend
        // offers no version/If-Match, so a change between this read and the POST cannot be detected from the browser.)
        let latest: CoachTrainingPlan | undefined
        try {
          latest = (await getClassTrainingPlansStrictApi(classId, coachClasses)).find((p) => p.id === targetPlanId)
        } catch {
          if (stillActive()) setApplyError('Không đọc lại được kế hoạch đích trước khi lưu. Bản nháp được giữ nguyên, hãy thử lại.')
          return
        }
        if (!stillActive()) return
        if (!latest) {
          setTargetPlan({ status: 'error', planId: targetPlanId, message: 'Kế hoạch đích không còn tồn tại (có thể đã bị xóa). Hãy chọn kế hoạch khác.' })
          setApplyError('Kế hoạch đích đã bị xóa. Chưa có gì được lưu.')
          return
        }
        const seen = targetPlan.plan
        const rangeOf = (p: CoachTrainingPlan) => `${formatDateVn(p.effectiveDate)} – ${p.effectiveTo ? formatDateVn(p.effectiveTo) : 'hết lớp'}`
        if (
          latest.versionNo !== seen.versionNo ||
          latest.effectiveDate.slice(0, 10) !== seen.effectiveDate.slice(0, 10) ||
          (latest.effectiveTo ?? '').slice(0, 10) !== (seen.effectiveTo ?? '').slice(0, 10)
        ) {
          setTargetChanged({ was: `${rangeOf(seen)} (v${seen.versionNo})`, now: `${rangeOf(latest)} (v${latest.versionNo})` })
          setTargetPlan({ status: 'ready', plan: latest })
          setEffectiveDate(latest.effectiveDate.slice(0, 10))
          setEffectiveTo((latest.effectiveTo ?? '').slice(0, 10))
          setConfirmReplacePlan(false)
          return
        }
        datesToSend = {
          effectiveDate: latest.effectiveDate.slice(0, 10),
          effectiveTo: latest.effectiveTo ? latest.effectiveTo.slice(0, 10) : undefined,
        }
      } else {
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
        datesToSend = { effectiveDate, effectiveTo: effectiveTo || undefined }
      }

      let result: Awaited<ReturnType<typeof applyAiRecommendationApi>>
      try {
        result = await applyAiRecommendationApi(recommendationId, {
          selectedExercises: selected.map((ex) => ({
            name: ex.name,
            setsOrDuration: ex.setsOrDuration,
            difficulty: ex.difficulty,
            reason: ex.reason,
          })),
          targetPlanId: targetPlanId || undefined,
          title: planTitle.trim(),
          effectiveDate: datesToSend.effectiveDate,
          effectiveTo: datesToSend.effectiveTo,
        })
      } catch (error) {
        // Nothing is marked as applied; the draft of the recommendation that started this request stays.
        const message = error instanceof ApiError ? error.message : 'Không thể lưu vào kế hoạch tập, vui lòng thử lại.'
        if (stillActive()) setApplyError(message)
        else showToast({ variant: 'error', title: `Không áp dụng được gợi ý #${recommendationId}`, description: message })
        return
      }

      // The server has applied it: that is true whichever recommendation is on screen now. Only the on-screen
      // banner is scoped to the recommendation that is still active.
      if (stillActive()) {
        setAppliedResult({ planId: result.planId, versionNo: result.versionNo, title: result.title })
      }
      setActiveRec((prev) =>
        prev && prev.id === recommendationId
          ? { ...prev, appliedPlanId: result.planId, appliedPlanVersion: result.versionNo }
          : prev,
      )
      showToast({
        variant: 'success',
        title: `Đã đưa vào kế hoạch tập (v${result.versionNo})`,
        description: `Gợi ý #${recommendationId}: đã lưu ${selected.length} bài tập đã duyệt vào "${result.title}".`,
      })

      // Re-read authoritative state. A failure here must not undo the success above.
      try {
        const [historyRes, fresh] = await Promise.all([
          readHistoryFirstPage(coachClasses),
          getAiRecommendationByIdApi(recommendationId, coachClasses),
        ])
        await refreshPlans(coachClasses)
        applyHistoryPage(historyRes)
        setActiveRec((prev) =>
          prev && prev.id === recommendationId
            ? { ...prev, appliedPlanId: fresh.appliedPlanId ?? prev.appliedPlanId, appliedAt: fresh.appliedAt ?? prev.appliedAt }
            : prev,
        )
      } catch {
        // The history tab refreshes on the next visit.
      }
    } finally {
      applyLockRef.current = false
      setApplyingRecId(null)
    }
  }

  /** Filter change / retry (append=false, page 1) or "load more" (append=true, page = cursor + 1). */
  const loadHistory = async (opts: { classId: string; page: number; append: boolean }) => {
    const token = ++historyRequestRef.current
    setHistoryLoading(true)
    if (opts.append) setHistoryMoreError(null)
    else {
      setHistoryError(null)
      setHistoryMoreError(null)
    }
    try {
      const res = await listAiRecommendationsApi({
        page: opts.page,
        pageSize: HISTORY_PAGE_SIZE,
        classId: opts.classId || undefined,
        classesLookup: coachClasses,
      })
      if (historyRequestRef.current !== token) return
      setHistoryItems((prev) => dedupeHistory(opts.append ? [...prev, ...res.items] : res.items))
      setHistoryTotal(res.totalCount)
      setHistoryPage(opts.page)
    } catch (err) {
      if (historyRequestRef.current !== token) return
      const message = err instanceof Error ? err.message : 'Không tải được lịch sử gợi ý. Hãy thử lại.'
      // A failed "load more" keeps what is shown and does not move the cursor.
      if (opts.append) setHistoryMoreError(message)
      else setHistoryError(message)
    } finally {
      if (historyRequestRef.current === token) setHistoryLoading(false)
    }
  }

  const handleHistoryFilterChange = (classId: string) => {
    historyFilterRef.current = classId
    setHistoryFilterClassId(classId)
    void loadHistory({ classId, page: 1, append: false })
  }

  const filteredHistory = historyItems
  // Based on the server page cursor, not on the item count (which a duplicate/shifted record could skew).
  const hasMoreHistory = historyPage * HISTORY_PAGE_SIZE < historyTotal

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
                ? 'border-status-danger/40 bg-status-danger/10 text-status-danger'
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
              ? 'bg-brand-orange text-text-inverse'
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
              ? 'bg-brand-orange text-text-inverse'
              : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary',
          ].join(' ')}
        >
          LỊCH SỬ GỢI Ý ({historyItems.length})
        </button>
      </div>

      {initialError && (
        <div
          role="alert"
          className="mb-[20px] flex flex-col items-start gap-[12px] rounded-[6px] border border-status-danger bg-bg-elevated p-[20px]"
        >
          <p className="font-sans text-[14px] text-text-primary">{initialError}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setInitialError(null)
              void loadInitialData()
            }}
          >
            THỬ LẠI
          </Button>
        </div>
      )}

      {activeTab === 'workspace' ? (
        <div className="grid grid-cols-1 gap-[24px] xl:grid-cols-[400px_1fr]">
          {/* Left Panel: Request Configuration */}
          {isCoachUser ? (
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
                    <p className="font-sans text-[12px] text-status-danger">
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
                    className="min-h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[10px] py-[4px] font-sans text-[12px] text-text-secondary transition-colors hover:border-brand-orange hover:text-text-primary"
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

            {consentBlockReason && (
              <p role="alert" data-testid="ai-consent-block" className="font-sans text-[12px] text-status-warning">
                {consentBlockReason}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={isSubmittingRequest}
              loadingText="ĐANG GỬI YÊU CẦU..."
              disabled={
                Boolean(consentBlockReason) ||
                isSubmittingRequest ||
                !selectedClassId ||
                (scope === AI_RECOMMENDATION_SCOPE.Member && !selectedMemberId) ||
                quota.remaining <= 0 ||
                activeRec?.status === AI_RECOMMENDATION_STATUS.Pending
              }
            >
              GỬI YÊU CẦU GỢI Ý AI ({quota.remaining}/{quota.dailyLimit})
            </Button>
          </form>
          ) : (
            <div
              data-testid="ai-readonly-request"
              className="self-start rounded-[6px] border border-border-default bg-bg-elevated p-[20px] font-sans text-[13px] leading-[1.6] text-text-secondary"
            >
              <h2 className="mb-[8px] font-display text-[18px] font-bold uppercase text-text-primary">Chế độ chỉ xem</h2>
              Chỉ Huấn luyện viên phụ trách mới được gửi yêu cầu gợi ý AI và đưa gợi ý vào kế hoạch tập. Bạn có thể xem lịch sử và chi tiết các gợi ý ở tab bên cạnh.
            </div>
          )}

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
              <div className="flex flex-col gap-[16px] rounded-[6px] border border-status-danger/40 bg-bg-elevated p-[24px]">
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
                    {isCoachUser && (
                      <div className="flex items-center gap-[8px]">
                        <Button type="button" variant="secondary" onClick={handleAddCustomExercise}>
                          + THÊM BÀI TẬP
                        </Button>
                        <Button type="button" variant="secondary" onClick={handleDiscardAll}>
                          BỎ TOÀN BỘ GỢI Ý
                        </Button>
                      </div>
                    )}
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
                    <div className="flex flex-wrap items-center justify-between gap-[12px] rounded-[4px] border border-status-success/40 bg-status-success/10 p-[14px]">
                      <div className="flex flex-col gap-[2px]">
                        <p className="font-sans text-[13px] font-semibold text-status-success">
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
                                    <span className="font-sans text-[12px] text-status-danger">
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
                                    disabled={!isCoachUser}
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
                                {isCoachUser && (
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
                                    className="rounded-[4px] border border-status-danger/30 bg-status-danger/5 px-[10px] py-[5px] font-sans text-[11px] font-semibold text-status-danger transition-colors hover:bg-status-danger/15"
                                  >
                                    XÓA
                                  </button>
                                </div>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Apply to Training Plan Panel (Coach only) */}
                {isCoachUser && (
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
                          setConfirmReplacePlan(false)
                          setApplyError(null)
                          setTargetChanged(null)
                          if (!nextId) {
                            if (activeRec) applyNewPlanDefaults(activeRec, coachClasses)
                            return
                          }
                          setTargetPlanId(nextId)
                          const chosen = matchingTargetPlans.find((p) => p.id === nextId)
                          if (chosen) setPlanTitle(chosen.title)
                          if (activeRec) void loadTargetPlan(nextId, activeRec.classId)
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

                    {targetPlanId ? (
                      <div
                        className="flex flex-col gap-[6px] md:col-span-2"
                        data-testid="ai-target-range"
                        aria-live="polite"
                      >
                        <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                          Hiệu lực của kế hoạch (giữ nguyên)
                        </span>
                        {targetPlan.status === 'loading' ? (
                          <p className="font-sans text-[13px] text-text-muted">
                            Đang tải khoảng hiệu lực của kế hoạch...
                          </p>
                        ) : targetPlan.status === 'error' ? (
                          <div className="flex flex-wrap items-center gap-[10px]">
                            <p role="alert" className="font-sans text-[13px] text-status-danger">
                              {targetPlan.message}
                            </p>
                            {activeRec && (
                              <Button
                                type="button"
                                variant="secondary"
                                onClick={() => void loadTargetPlan(targetPlanId, activeRec.classId)}
                              >
                                THỬ LẠI
                              </Button>
                            )}
                          </div>
                        ) : targetPlan.status === 'ready' ? (
                          <p className="font-sans text-[13px] text-text-primary">
                            {formatDateVn(targetPlan.plan.effectiveDate)} –{' '}
                            {targetPlan.plan.effectiveTo
                              ? formatDateVn(targetPlan.plan.effectiveTo)
                              : 'hết lớp'}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-[12px] pt-[4px]">
                    {applyingRecId !== null && applyingRecId !== activeRec.id && (
                      <p role="status" data-testid="ai-other-pending" className="basis-full font-sans text-[12px] text-text-muted">
                        Đang lưu một gợi ý khác (#{applyingRecId}). Hãy đợi hoàn tất trước khi lưu gợi ý này.
                      </p>
                    )}
                    {targetChanged && (
                      <p
                        role="alert"
                        data-testid="ai-target-changed"
                        className="basis-full rounded-[4px] border border-status-warning p-[10px] font-sans text-[12px] text-status-warning"
                      >
                        Kế hoạch đích đã được thay đổi ở nơi khác sau khi bạn chọn: trước đó {targetChanged.was}, hiện
                        tại {targetChanged.now}. Chưa có gì được lưu và bản nháp của bạn được giữ nguyên. Kiểm tra lại
                        rồi bấm lưu để xác nhận với dữ liệu mới.
                      </p>
                    )}
                    {activeRec.appliedPlanId && (
                      <p
                        role="status"
                        data-testid="ai-already-applied"
                        className="basis-full font-sans text-[13px] text-status-success"
                      >
                        Gợi ý này đã được áp dụng vào kế hoạch #{activeRec.appliedPlanId}
                        {activeRec.appliedAt ? ` lúc ${formatDateVn(activeRec.appliedAt)}` : ''}. Hãy tạo
                        gợi ý mới nếu muốn áp dụng tiếp.
                      </p>
                    )}
                    <p className="font-sans text-[12px] text-text-muted">
                      Chỉ các bài đã tick chọn và chỉnh sửa ở trên mới được ghi vào phiên bản kế hoạch tập mới (FR-5.4).
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      disabled={
                        isActiveClassClosed ||
                        Boolean(activeRec.appliedPlanId) ||
                        applyingRecId !== null ||
                        (Boolean(targetPlanId) && targetPlan.status !== 'ready')
                      }
                      isLoading={isApplying}
                      loadingText="ĐANG LƯU KẾ HOẠCH..."
                      onClick={() => {
                        if (isApplying) return
                        if (targetPlanId && !confirmReplacePlan) {
                          setConfirmReplacePlan(true)
                          return
                        }
                        setConfirmReplacePlan(false)
                        void handleApplyToPlan()
                      }}
                    >
                      ĐƯA VÀO KẾ HOẠCH TẬP ({selectedExercisesCount} BÀI)
                    </Button>
                    {confirmReplacePlan && targetPlanId && (
                      <p
                        role="alert"
                        data-testid="ai-replace-warning"
                        className="basis-full rounded-[4px] border border-status-warning p-[10px] font-sans text-[12px] text-status-warning"
                      >
                        Nội dung hiện tại của kế hoạch đã chọn sẽ được thay bằng các bài bạn đã duyệt
                        và lưu thành phiên bản mới; các phiên bản cũ vẫn xem được trong lịch sử.
                        Khoảng hiệu lực của kế hoạch được giữ nguyên. Bấm lại nút lưu để xác nhận.
                      </p>
                    )}
                  </div>
                </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        /* Tab 2: History of AI Recommendations */
        <div className="flex flex-col gap-[16px]">
          {plansStatus === 'error' && (
            <div
              role="alert"
              data-testid="ai-plans-unverified"
              className="flex flex-wrap items-center justify-between gap-[12px] rounded-[6px] border border-status-warning p-[12px] font-sans text-[12px] text-status-warning"
            >
              <span>
                Không tải được danh sách kế hoạch tập nên chưa thể kiểm tra các kế hoạch đã áp dụng. Lịch sử bên dưới
                vẫn đúng; bấm thử lại để kiểm tra.
              </span>
              <Button type="button" variant="secondary" onClick={() => void refreshPlans(coachClasses)}>
                THỬ LẠI
              </Button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[16px]">
            <div className="flex flex-wrap items-center gap-[10px]">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                Lọc theo lớp:
              </span>
              <select
                value={historyFilterClassId}
                onChange={(e) => handleHistoryFilterChange(e.target.value)}
                className="h-[38px] rounded-[4px] border border-border-default bg-bg-surface px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              >
                <option value="">Tất cả lớp phụ trách</option>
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

          {historyError ? (
            <div
              role="alert"
              className="flex flex-col items-start gap-[12px] rounded-[6px] border border-status-danger bg-bg-elevated p-[20px]"
            >
              <p className="font-sans text-[14px] text-text-primary">{historyError}</p>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  void loadHistory({ classId: historyFilterClassId, page: 1, append: false })
                }
              >
                THỬ LẠI
              </Button>
            </div>
          ) : historyLoading && filteredHistory.length === 0 ? (
            <p role="status" className="font-sans text-[14px] text-text-muted">
              Đang tải lịch sử gợi ý...
            </p>
          ) : filteredHistory.length === 0 ? (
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
                    data-testid="ai-history-item"
                    data-recommendation-id={item.id}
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
                        {item.appliedPlanId && (
                          <span
                            data-testid="ai-applied-badge"
                            className="rounded-[4px] border border-status-success/40 bg-status-success/10 px-[8px] py-[2px] font-sans text-[11px] font-semibold text-status-success"
                          >
                            Đã áp dụng vào kế hoạch #{item.appliedPlanId}
                            {item.appliedAt ? ` · ${formatDateVn(item.appliedAt)}` : ''}
                            {plansStatus === 'ready' && !existingPlans.some((p) => p.id === item.appliedPlanId)
                              ? ' (kế hoạch đã bị xóa)'
                              : plansStatus === 'error'
                                ? ' (chưa kiểm tra được kế hoạch)'
                                : ''}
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
                      {item.appliedPlanId &&
                        !(plansStatus === 'ready' && !existingPlans.some((p) => p.id === item.appliedPlanId)) && (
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

          {!historyError && hasMoreHistory && (
            <div className="flex flex-col items-center gap-[8px]">
              {historyMoreError && (
                <p role="alert" className="font-sans text-[13px] text-status-danger" data-testid="ai-history-more-error">
                  {historyMoreError.replace(/[.\s]+$/, '')}. Các gợi ý đã tải vẫn được giữ nguyên.
                </p>
              )}
              <Button
                type="button"
                variant="secondary"
                isLoading={historyLoading}
                loadingText="ĐANG TẢI..."
                onClick={() =>
                  void loadHistory({
                    classId: historyFilterClassId,
                    page: historyPage + 1,
                    append: true,
                  })
                }
              >
                {historyMoreError ? 'Thử tải lại trang tiếp theo' : `Tải thêm (${Math.max(historyTotal - historyItems.length, 0)} gợi ý nữa)`}
              </Button>
            </div>
          )}
        </div>
      )}
    </CoachPortalLayout>
  )
}
