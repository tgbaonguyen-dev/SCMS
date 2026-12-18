import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, BookOpen, Check, Info, Pencil, Plus, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { AiContextTrace, AiThinkingPanel } from '@/components/ai/AiThinkingPanel'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { ListRowsSkeleton, Skeleton } from '@/components/ui/Skeleton'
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
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'
import { Checkbox } from '@/components/ui/Checkbox'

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

function splitReasonCitation(reason: string): { main: string; citation: string | null } {
  const trimmed = reason.trim()
  if (!trimmed) return { main: '', citation: null }
  const match = trimmed.match(/^(.*?)\s*\(([^()]{4,})\)\s*\.?$/)
  if (!match || !match[1].trim()) {
    return { main: trimmed, citation: null }
  }
  return { main: match[1].trim(), citation: match[2].trim() }
}

const FLOW_STEPS = [
  { title: 'Gửi yêu cầu', hint: 'Chọn lớp, phạm vi và nhờ AI soạn danh sách bài tập.' },
  { title: 'Duyệt gợi ý', hint: 'Giữ, sửa hoặc xóa từng bài. AI không tự lưu gì.' },
  { title: 'Đưa vào kế hoạch', hint: 'Lưu các bài đã chọn thành kế hoạch tập của lớp.' },
] as const

/** The three steps of the flow; `current` is 1–3, or 4 once every step is done. */
function AiFlowSteps({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <ol aria-label="Các bước gợi ý bài tập" className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
      {FLOW_STEPS.map((step, index) => {
        const number = index + 1
        const done = number < current
        const active = number === current
        return (
          <li
            key={step.title}
            aria-current={active ? 'step' : undefined}
            className={[
              'flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors',
              active
                ? 'border-brand-orange/50 bg-brand-orange/[0.07]'
                : 'border-border-default bg-bg-card',
            ].join(' ')}
          >
            <span
              className={[
                'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-sans text-[12px] font-bold tabular-nums',
                done
                  ? 'bg-status-success/20 text-status-success'
                  : active
                    ? 'bg-brand-orange text-text-inverse'
                    : 'bg-white/[0.06] text-text-muted',
              ].join(' ')}
            >
              {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : number}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className={['font-sans text-[13px] font-semibold', active || done ? 'text-text-primary' : 'text-text-secondary'].join(' ')}>
                {step.title}
              </span>
              <span className="font-sans text-[12px] leading-[1.45] text-text-muted">{step.hint}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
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
  const [submittingSeconds, setSubmittingSeconds] = useState(0)

  useEffect(() => {
    if (!isSubmittingRequest) return
    const timer = window.setInterval(() => {
      setSubmittingSeconds((prev) => prev + 1)
    }, 1000)
    return () => {
      window.clearInterval(timer)
    }
  }, [isSubmittingRequest])

  // Active recommendation & polling state
  const [activeRec, setActiveRec] = useState<AiRecommendationDetail | null>(null)
  useEffect(() => {
    activeRecIdRef.current = activeRec?.id ?? null
  }, [activeRec?.id])
  const [pollingSeconds, setPollingSeconds] = useState(0)
  const pollIntervalRef = useRef<number | null>(null)
  const elapsedIntervalRef = useRef<number | null>(null)

  // Editable exercises state (review/edit/delete/reorder/insert before applying)
  const [editableExercises, setEditableExercises] = useState<AiExerciseItem[]>([])
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null)
  const [draftNewExerciseId, setDraftNewExerciseId] = useState<string | null>(null)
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

  // 3D audience & session filters (optional — backend auto-detects when empty)
  const [targetLevel, setTargetLevel] = useState<string>('')
  const [ageGroup, setAgeGroup] = useState<string>('')
  const [timeSlot, setTimeSlot] = useState<string>('')
  const [sessionFocus, setSessionFocus] = useState<string>('BALANCED')
  const [exerciseCount, setExerciseCount] = useState<string>('5')
  const [openInfoIds, setOpenInfoIds] = useState<Record<string, boolean>>({})

  const toggleExerciseInfo = (exerciseId: string) => {
    setOpenInfoIds((prev) => ({ ...prev, [exerciseId]: !prev[exerciseId] }))
  }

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
      const firstActiveClass = classesList.find((c) => {
        const status = (c.status ?? '').toUpperCase()
        return status !== 'FINISHED' && status !== 'CANCELLED'
      })
      const defaultClass =
        (initialClassId ? classesList.find((c) => c.id === initialClassId) : undefined) ??
        firstActiveClass ??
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
      setDraftNewExerciseId(null)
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

    setSubmittingSeconds(0)
    setIsSubmittingRequest(true)
    try {
      const initialDetail = await createAiRecommendationApi(
        {
          classId: selectedClassId,
          scope,
          memberId: scope === AI_RECOMMENDATION_SCOPE.Member ? selectedMemberId : undefined,
          extraPrompt: extraPrompt.trim() || undefined,
          targetLevel: targetLevel || undefined,
          ageGroup: ageGroup || undefined,
          timeSlot: timeSlot || undefined,
          sessionFocus: sessionFocus || undefined,
          exerciseCount: Number(exerciseCount) || 5,
        },
        coachClasses,
      )

      setActiveRec(initialDetail)
      setEditableExercises([])
      setEditingExerciseId(null)
      setDraftNewExerciseId(null)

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
      setSubmittingSeconds(0)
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
    if (draftNewExerciseId && draftNewExerciseId !== ex.id) {
      setEditableExercises((prev) => prev.filter((item) => item.id !== draftNewExerciseId))
      setDraftNewExerciseId(null)
    }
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
      setEditError('Ghi chú / lý do gợi ý tối đa 2.000 ký tự.')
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
    setDraftNewExerciseId(null)
    setEditError(null)
    setApplyError(null)
  }

  const handleCancelEditExercise = () => {
    if (draftNewExerciseId && editingExerciseId === draftNewExerciseId) {
      setEditableExercises((prev) => prev.filter((ex) => ex.id !== draftNewExerciseId))
      setDraftNewExerciseId(null)
    }
    setEditingExerciseId(null)
    setEditError(null)
  }

  const handleDeleteExercise = (exerciseId: string) => {
    if (!isCoachUser) return
    setEditableExercises((prev) => prev.filter((ex) => ex.id !== exerciseId))
    if (editingExerciseId === exerciseId) {
      setEditingExerciseId(null)
    }
    if (draftNewExerciseId === exerciseId) {
      setDraftNewExerciseId(null)
    }
    setEditError(null)
    setApplyError(null)
  }

  const handleMoveExercise = (index: number, direction: 'up' | 'down') => {
    if (!isCoachUser) return
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    setEditableExercises((prev) => {
      if (targetIndex < 0 || targetIndex >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(targetIndex, 0, moved)
      return next
    })
    setApplyError(null)
  }

  const handleInsertExerciseAt = (insertIndex: number) => {
    if (!isCoachUser) return
    const newId = `ex-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const newItem: AiExerciseItem = {
      id: newId,
      name: '',
      setsOrDuration: '',
      difficulty: EXERCISE_DIFFICULTY.Medium,
      reason: '',
      selected: true,
    }
    setEditableExercises((prev) => {
      let adjustedIndex = insertIndex
      let base = prev
      if (draftNewExerciseId && editingExerciseId === draftNewExerciseId) {
        const removedIdx = prev.findIndex((ex) => ex.id === draftNewExerciseId)
        if (removedIdx !== -1) {
          base = prev.filter((ex) => ex.id !== draftNewExerciseId)
          if (removedIdx < adjustedIndex) {
            adjustedIndex -= 1
          }
        }
      }
      const safeIndex = Math.max(0, Math.min(adjustedIndex, base.length))
      const next = [...base]
      next.splice(safeIndex, 0, newItem)
      return next
    })
    setDraftNewExerciseId(newId)
    setEditingExerciseId(newId)
    setEditDraft({
      name: '',
      setsOrDuration: '',
      difficulty: EXERCISE_DIFFICULTY.Medium,
      reason: '',
    })
    setEditError(null)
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
    setDraftNewExerciseId(null)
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
      setApplyError('Lớp đã kết thúc hoặc đã hủy, không thể tạo hoặc cập nhật kế hoạch tập.')
      return
    }

    let currentExercises = editableExercises
    if (editingExerciseId !== null) {
      const name = editDraft.name.trim()
      const setsOrDuration = editDraft.setsOrDuration.trim()
      const reason = editDraft.reason.trim()
      if (!name || name.length > 150) {
        setEditError('Tên bài tập bắt buộc và tối đa 150 ký tự.')
        setApplyError('Vui lòng hoàn tất thông tin bước đang chỉnh sửa trước khi đưa vào kế hoạch.')
        return
      }
      if (!setsOrDuration || setsOrDuration.length > 50) {
        setEditError('Số hiệp hoặc thời lượng bắt buộc và tối đa 50 ký tự.')
        setApplyError('Vui lòng hoàn tất thông tin bước đang chỉnh sửa trước khi đưa vào kế hoạch.')
        return
      }
      if (reason.length > 2000) {
        setEditError('Ghi chú / lý do gợi ý tối đa 2.000 ký tự.')
        setApplyError('Vui lòng hoàn tất thông tin bước đang chỉnh sửa trước khi đưa vào kế hoạch.')
        return
      }
      currentExercises = editableExercises.map((ex) =>
        ex.id === editingExerciseId
          ? {
              ...ex,
              name,
              setsOrDuration,
              difficulty: editDraft.difficulty,
              reason,
            }
          : ex,
      )
      setEditableExercises(currentExercises)
      setEditingExerciseId(null)
      setDraftNewExerciseId(null)
      setEditError(null)
    }

    const selected = currentExercises.filter((ex) => ex.selected)
    if (selected.length === 0) {
      setApplyError('Chưa có bài nào được chọn.')
      return
    }
    if (selected.some((ex) => !ex.name.trim() || !ex.setsOrDuration.trim())) {
      setApplyError('Có bước đã chọn chưa nhập đủ tên bài tập hoặc số hiệp / thời lượng.')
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
  const flowStep: 1 | 2 | 3 | 4 =
    activeRec?.status === AI_RECOMMENDATION_STATUS.Completed ? (activeRec.appliedPlanId ? 4 : 2) : 1
  // Based on the server page cursor, not on the item count (which a duplicate/shifted record could skew).
  const hasMoreHistory = historyPage * HISTORY_PAGE_SIZE < historyTotal

  return (
    <CoachPortalLayout
      activeNav="ai"
      title="Gợi Ý Bài Tập AI"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={[
              'flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 backdrop-blur-md',
              quota.remaining === 0
                ? 'border-status-danger/40 bg-status-danger/10 text-status-danger'
                : quota.remaining <= 5
                  ? 'border-brand-orange/40 bg-brand-orange/10 text-brand-orange'
                  : 'border-border-default bg-bg-card text-text-primary',
            ].join(' ')}
          >
            <span className="font-sans text-[12px] text-text-secondary">Lượt hôm nay:</span>
            <span className="font-sans text-[16px] font-bold tabular-nums">
              <AnimatedNumber value={quota.remaining} />/{quota.dailyLimit}
            </span>
            <span className="font-sans text-xs text-text-muted">còn lại</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onNavigate(ROUTES.COACH.PLANS, { classId: selectedClassId })}
          >
            MỞ KẾ HOẠCH TẬP
          </Button>
        </div>
      }
    >
      {/* Top Tabs */}
      <div className="mb-5 inline-flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('workspace')}
          className={[
            'cursor-pointer whitespace-nowrap rounded-md px-3.5 py-2 font-sans text-[12px] font-semibold uppercase tracking-[0.03em] transition-colors',
            activeTab === 'workspace'
              ? 'bg-brand-orange text-text-inverse'
              : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary',
          ].join(' ')}
        >
          TẠO & DUYỆT GỢI Ý
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={[
            'cursor-pointer whitespace-nowrap rounded-md px-3.5 py-2 font-sans text-[12px] font-semibold uppercase tracking-[0.03em] tabular-nums transition-colors',
            activeTab === 'history'
              ? 'bg-brand-orange text-text-inverse'
              : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary',
          ].join(' ')}
        >
          LỊCH SỬ GỢI Ý ({historyItems.length})
        </button>
      </div>

      {initialError && (
        <div
          role="alert"
          className="mb-5 flex flex-col items-start gap-3 rounded-xl border border-status-danger/50 bg-[#0e0e12]/90 p-5 backdrop-blur-md"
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

      {activeTab === 'workspace' && <AiFlowSteps current={flowStep} />}

      {activeTab === 'workspace' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)] [&>*]:min-w-0 wrap-anywhere">
          {/* Left Panel: Request Configuration */}
          {isCoachUser ? (
          <form
            onSubmit={handleCreateRecommendation}
            className="flex flex-col gap-4 self-start rounded-xl border border-border-default bg-bg-card p-5 backdrop-blur-md"
          >
            <div className="flex flex-col gap-1">
              <h2 className="text-section-heading font-semibold text-text-primary">
                Yêu cầu gợi ý AI
              </h2>
              <p className="font-sans text-[13px] leading-[1.5] text-text-muted">
                Chọn lớp và đối tượng, AI sẽ soạn danh sách bài tập để bạn duyệt.
              </p>
            </div>

            {requestError && (
              <InlineBanner
                variant="error"
                title="Không thể tạo gợi ý"
                description={requestError}
              />
            )}

            {/* Class selector */}
            <label className="flex flex-col gap-1.5">
              <span className="font-sans text-[12px] font-medium text-text-secondary">
                Lớp phụ trách <span className="text-brand-orange">*</span>
              </span>
              <Select
                value={selectedClassId}
                onChange={(e) => handleClassChange(e.target.value)}
                className="h-[42px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
              >
                {coachClasses.length === 0 ? (
                  <option value="">Chưa có lớp phụ trách</option>
                ) : (
                  coachClasses.map((cls) => {
                    const st = (cls.status ?? '').toUpperCase()
                    const statusTag =
                      st === 'FINISHED'
                        ? ' · Đã kết thúc'
                        : st === 'CANCELLED'
                          ? ' · Đã hủy'
                          : ''
                    return (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({cls.members.length} HV{statusTag})
                      </option>
                    )
                  })
                )}
              </Select>
              {(() => {
                const st = (selectedClass?.status ?? '').toUpperCase()
                if (st !== 'FINISHED' && st !== 'CANCELLED') return null
                return (
                  <p className="font-sans text-[12px] leading-[1.45] text-status-warning">
                    Lớp này đã {st === 'FINISHED' ? 'kết thúc' : 'hủy'} — chỉ xem gợi ý tham khảo,
                    không thể lưu vào kế hoạch tập.
                  </p>
                )
              })()}
            </label>

            {/* Scope selector */}
            <div className="flex flex-col gap-1.5">
              <span className="font-sans text-[12px] font-medium text-text-secondary">
                Phạm vi gợi ý <span className="text-brand-orange">*</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScope(AI_RECOMMENDATION_SCOPE.Class)
                    setRequestError(null)
                  }}
                  className={[
                    'cursor-pointer rounded-lg border px-3 py-2.5 text-left font-sans text-[13px] font-semibold transition-colors',
                    scope === AI_RECOMMENDATION_SCOPE.Class
                      ? 'border-brand-orange bg-brand-orange text-text-inverse'
                      : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:border-white/[0.16] hover:text-text-primary',
                  ].join(' ')}
                >
                  Cả lớp
                  <span
                    className={[
                      'mt-0.5 block text-xs font-normal tabular-nums',
                      scope === AI_RECOMMENDATION_SCOPE.Class
                        ? 'text-[#090a0f]/80'
                        : 'text-text-muted',
                    ].join(' ')}
                  >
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
                    'cursor-pointer rounded-lg border px-3 py-2.5 text-left font-sans text-[13px] font-semibold transition-colors',
                    scope === AI_RECOMMENDATION_SCOPE.Member
                      ? 'border-brand-orange bg-brand-orange text-text-inverse'
                      : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:border-white/[0.16] hover:text-text-primary',
                  ].join(' ')}
                >
                  Một học viên
                  <span
                    className={[
                      'mt-0.5 block text-xs font-normal',
                      scope === AI_RECOMMENDATION_SCOPE.Member
                        ? 'text-[#090a0f]/80'
                        : 'text-text-muted',
                    ].join(' ')}
                  >
                    Cá nhân hóa mục tiêu
                  </span>
                </button>
              </div>
            </div>

            {/* Member selector when scope === MEMBER */}
            {scope === AI_RECOMMENDATION_SCOPE.Member ? (
              <label className="flex flex-col gap-1.5">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Chọn học viên trong lớp <span className="text-brand-orange">*</span>
                </span>
                <Select
                  value={selectedMemberId}
                  onChange={(e) => {
                    setSelectedMemberId(e.target.value)
                    setRequestError(null)
                  }}
                  className="h-[42px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  {(selectedClass?.members ?? []).map((member) => (
                    <option key={member.memberId} value={member.memberId}>
                      {member.fullName} ({member.memberCode}) —{' '}
                      {member.aiConsent ? 'Đã đồng ý AI' : 'Chưa đồng ý AI'}
                    </option>
                  ))}
                </Select>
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
                      Học viên này chưa bật đồng ý dùng dữ liệu cho AI. Gửi yêu cầu sẽ bị từ chối và không trừ lượt.
                    </p>
                  )
                })()}
              </label>
            ) : (
              unconsentedMembersCount > 0 && (
                <div className="rounded-lg border border-brand-orange/30 bg-brand-orange/[0.05] p-2.5 font-sans text-[12px] leading-[1.5] text-text-secondary">
                  <strong className="text-brand-orange">Lưu ý quyền riêng tư:</strong> Lớp có{' '}
                  {unconsentedMembersCount} học viên chưa đồng ý AI. Hệ thống sẽ chỉ gom ngữ cảnh của{' '}
                  {consentedMembersCount} học viên đã đồng ý và tự động bỏ qua phần còn lại.
                </div>
              )
            )}

            {/* 3D audience & session filters */}
            <div className="flex flex-col gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
              <span className="font-sans text-xs font-semibold uppercase tracking-[0.06em] text-text-muted">
                Tinh chỉnh buổi tập (không bắt buộc)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex min-w-0 flex-col gap-1">
                  <span className="font-sans text-xs font-medium text-text-secondary">Cấp độ</span>
                  <Select
                    aria-label="Cấp độ lớp"
                    value={targetLevel}
                    onChange={(e) => setTargetLevel(e.target.value)}
                    className="h-[36px] w-full min-w-0 rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                    options={[
                      { value: '', label: 'Theo khóa' },
                      { value: 'BASIC', label: 'Cơ bản' },
                      { value: 'INTERMEDIATE', label: 'Trung cấp' },
                      { value: 'ADVANCED', label: 'Nâng cao' },
                    ]}
                  />
                </label>

                <label className="flex min-w-0 flex-col gap-1">
                  <span className="font-sans text-xs font-medium text-text-secondary">Độ tuổi</span>
                  <Select
                    aria-label="Nhóm độ tuổi"
                    value={ageGroup}
                    onChange={(e) => setAgeGroup(e.target.value)}
                    className="h-[36px] w-full min-w-0 rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                    options={[
                      { value: '', label: 'Tự động' },
                      { value: 'YOUTH', label: 'Thiếu niên (<16)' },
                      { value: 'YOUNG_ADULT', label: 'Thanh niên (16–35)' },
                      { value: 'MIDDLE_AGED', label: 'Trung niên (36–55)' },
                      { value: 'SENIOR', label: 'Cao tuổi (>55)' },
                      { value: 'MIXED', label: 'Nhiều độ tuổi' },
                    ]}
                  />
                </label>

                <label className="flex min-w-0 flex-col gap-1">
                  <span className="font-sans text-xs font-medium text-text-secondary">Khung giờ</span>
                  <Select
                    aria-label="Khung giờ tập"
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="h-[36px] w-full min-w-0 rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                    options={[
                      { value: '', label: 'Theo giờ học' },
                      { value: 'MORNING', label: 'Ca sáng' },
                      { value: 'AFTERNOON', label: 'Ca chiều' },
                      { value: 'EVENING', label: 'Ca tối' },
                    ]}
                  />
                </label>

                <label className="flex min-w-0 flex-col gap-1">
                  <span className="font-sans text-xs font-medium text-text-secondary">Trọng tâm</span>
                  <Select
                    aria-label="Trọng tâm buổi tập"
                    value={sessionFocus}
                    onChange={(e) => setSessionFocus(e.target.value)}
                    className="h-[36px] w-full min-w-0 rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                    options={[
                      { value: 'BALANCED', label: 'Cân bằng' },
                      { value: 'TECHNIQUE', label: 'Kỹ thuật' },
                      { value: 'CONDITIONING', label: 'Thể lực' },
                      { value: 'RECOVERY', label: 'Phục hồi' },
                    ]}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span className="whitespace-nowrap font-sans text-xs font-medium text-text-secondary">Số bài tập</span>
                <div className="flex items-center gap-1">
                  {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
                    const active = exerciseCount === String(n)
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setExerciseCount(String(n))}
                        className={[
                          'h-7 w-7 cursor-pointer rounded-md border font-sans text-[12px] font-semibold transition-colors',
                          active
                            ? 'border-brand-orange bg-brand-orange text-text-inverse'
                            : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:border-brand-orange/50 hover:text-text-primary',
                        ].join(' ')}
                      >
                        {n}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Extra prompt */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ai-extra-prompt"
                  className="font-sans text-[12px] font-medium text-text-secondary"
                >
                  Yêu cầu thêm (tùy chọn)
                </label>
                <span className="font-sans text-xs tabular-nums text-text-muted">
                  {extraPrompt.length}/500
                </span>
              </div>
              <textarea
                id="ai-extra-prompt"
                rows={3}
                maxLength={500}
                value={extraPrompt}
                onChange={(e) => setExtraPrompt(e.target.value)}
                placeholder="Ví dụ: Ưu tiên bài tập không cần dụng cụ"
                className="rounded-lg border border-white/[0.09] bg-[#0b0d12] p-2.5 font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
              />
            </div>

            {/* Anonymization guarantee */}
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 font-sans text-[12px] leading-[1.5] text-text-muted">
              <span className="font-semibold text-text-secondary">Ẩn danh tự động:</span> Chỉ gửi mục tiêu, cấp độ, đề cương khóa, kết quả & chỉ số cơ thể gần nhất. Không gửi tên, SĐT, email, PAR-Q+ hay sinh hiệu.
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
              GỬI YÊU CẦU GỢI Ý AI
            </Button>
          </form>
          ) : (
            <div
              data-testid="ai-readonly-request"
              className="self-start rounded-xl border border-border-default bg-bg-card p-5 font-sans text-[13px] leading-[1.6] text-text-secondary backdrop-blur-md"
            >
              <h2 className="mb-2 text-section-heading font-semibold text-text-primary">
                Chế độ chỉ xem
              </h2>
              Chỉ Huấn luyện viên phụ trách mới được gửi yêu cầu gợi ý AI và đưa gợi ý vào kế hoạch tập. Bạn có thể xem lịch sử và chi tiết các gợi ý ở tab bên cạnh.
            </div>
          )}

          {/* Right Panel: Polling State + Review/Edit/Delete + Apply */}
          <div className="flex flex-col gap-5">
            {isSubmittingRequest || activeRec?.status === AI_RECOMMENDATION_STATUS.Pending ? (
              <AiThinkingPanel
                className={
                  isSubmittingRequest
                    ? (selectedClass?.name ?? activeRec?.className ?? 'Lớp đang chọn')
                    : (activeRec?.className ?? selectedClass?.name ?? '')
                }
                memberName={
                  isSubmittingRequest
                    ? scope === AI_RECOMMENDATION_SCOPE.Member
                      ? (selectedClass?.members.find((m) => m.memberId === selectedMemberId)
                          ?.fullName ?? null)
                      : null
                    : activeRec?.memberName
                }
                pollingSeconds={isSubmittingRequest ? submittingSeconds : pollingSeconds}
                anonymizedContextSummary={
                  isSubmittingRequest ? undefined : activeRec?.anonymizedContextSummary
                }
              />
            ) : !activeRec ? (
              <div className="flex flex-col gap-5 rounded-xl border border-dashed border-white/[0.12] bg-[#0e0e12]/70 p-6 backdrop-blur-md">
                <div className="flex flex-col gap-1">
                  <p className="text-section-heading font-semibold text-text-primary">
                    Bắt đầu bằng việc gửi một yêu cầu
                  </p>
                  <p className="max-w-[560px] font-sans text-[13px] leading-[1.6] text-text-secondary">
                    Kết quả của AI sẽ hiện ở đây để bạn duyệt. Bạn cũng có thể mở lại một kết quả cũ trong{' '}
                    <strong>Lịch sử gợi ý</strong>.
                  </p>
                </div>
                <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {[
                    ['AI gợi ý', 'Dựa trên mục tiêu, cấp độ và kết quả gần nhất của học viên, đã ẩn danh.'],
                    ['Bạn quyết định', 'Xem lý do và nguồn giáo trình của từng bài, rồi giữ, sửa hoặc xóa.'],
                    ['Lưu vào kế hoạch', 'Chỉ những bài bạn giữ lại mới được đưa vào kế hoạch tập.'],
                  ].map(([title, text]) => (
                    <li key={title} className="flex flex-col gap-1 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3.5">
                      <span className="font-sans text-[13px] font-semibold text-text-primary">{title}</span>
                      <span className="font-sans text-[12px] leading-[1.5] text-text-muted">{text}</span>
                    </li>
                  ))}
                </ul>
                {historyItems.some((item) => item.classId === selectedClassId && item.status === AI_RECOMMENDATION_STATUS.Completed) && (
                  <div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        const latestCompleted = historyItems.find(
                          (item) => item.classId === selectedClassId && item.status === AI_RECOMMENDATION_STATUS.Completed,
                        )
                        if (latestCompleted) openRecommendationForReview(latestCompleted)
                      }}
                    >
                      MỞ LẦN GỢI Ý GẦN NHẤT
                    </Button>
                  </div>
                )}
              </div>
            ) : activeRec.status === AI_RECOMMENDATION_STATUS.Failed ? (
              <div className="flex flex-col gap-4 rounded-xl border border-status-danger/40 bg-[#0e0e12]/90 p-6 backdrop-blur-md">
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
            ) : activeRec.appliedPlanId ? (
              <section className="flex min-w-0 flex-col gap-4 rounded-xl border border-status-success/30 bg-bg-card p-5 backdrop-blur-md">
                <h3 data-testid="ai-already-applied" className="text-section-heading font-semibold text-text-primary">
                  Đã áp dụng vào kế hoạch #{activeRec.appliedPlanId} · {activeRec.className}
                </h3>
                  {appliedResult && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-success/40 bg-status-success/10 p-3.5">
                      <div className="flex flex-col gap-0.5">
                        <p className="font-sans text-[13px] font-semibold text-status-success">
                          Đã cập nhật kế hoạch tập lên phiên bản v{appliedResult.versionNo}
                        </p>
                        <p className="font-sans text-[12px] text-text-secondary">
                          {appliedResult.title} · Xem nội dung và lịch sử phiên bản mới trong kế hoạch tập.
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
                        MỞ KẾ HOẠCH TẬP →
                      </Button>
                    </div>
                  )}

                <ol className="flex flex-col overflow-hidden rounded-lg border border-border-default">
                  {editableExercises.map((ex, index) => (
                    <li key={ex.id} className="flex items-center gap-3 border-b border-border-default px-4 py-2.5 font-sans text-[13px] last:border-b-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[12px] font-semibold tabular-nums text-text-secondary">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1 text-text-primary">{ex.name}</span>
                      <span className="shrink-0 text-text-muted">{ex.setsOrDuration}</span>
                    </li>
                  ))}
                </ol>
                <div>
                  <Button type="button" variant="secondary" onClick={() => setActiveRec(null)}>Tạo gợi ý mới</Button>
                </div>
              </section>
            ) : (
              <>
                {/* Completed Recommendation Header */}
                <div className="flex flex-col gap-3 rounded-xl border border-border-default bg-bg-card p-5 backdrop-blur-md">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusDot tone="success" label="HOÀN THÀNH" />
                        <span className="whitespace-nowrap font-sans text-[12px] tabular-nums text-text-muted">
                          {formatDateTimeVn(activeRec.completedAt ?? activeRec.createdAt)}
                        </span>
                        <span className="whitespace-nowrap rounded border border-white/[0.08] bg-[#121318] px-2 py-0.5 font-sans text-xs font-semibold text-text-secondary">
                          {activeRec.scope === AI_RECOMMENDATION_SCOPE.Class
                            ? 'Phạm vi: Cả lớp'
                            : `Học viên: ${activeRec.memberName}`}
                        </span>
                      </div>
                      <h2 className="text-section-heading font-semibold text-text-primary">
                        2. Duyệt, sửa hoặc xóa bài tập ({selectedExercisesCount}/{editableExercises.length} đã chọn)
                      </h2>
                    </div>
                    {isCoachUser && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" variant="secondary" onClick={handleAddCustomExercise}>
                          + THÊM BÀI TẬP
                        </Button>
                        <Button type="button" variant="secondary" onClick={handleDiscardAll}>
                          BỎ TOÀN BỘ GỢI Ý
                        </Button>
                      </div>
                    )}
                  </div>

                  {activeRec.anonymizedContextSummary && (
                    <AiContextTrace summary={activeRec.anonymizedContextSummary} />
                  )}

                  {activeRec.skippedUnconsentedCount && activeRec.skippedUnconsentedCount > 0 ? (
                    <InlineBanner
                      variant="info"
                      title={`Đã bỏ qua ${activeRec.skippedUnconsentedCount} học viên chưa đồng ý AI`}
                      description="Chỉ dữ liệu đã ẩn danh của các học viên bật đồng ý AI được sử dụng để tạo danh sách bài tập này."
                    />
                  ) : null}

                  {/* Exercise Review Cards */}
                  <div className="flex flex-col gap-3">
                    {editableExercises.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-white/[0.12] p-5 text-center font-sans text-[13px] text-text-muted">
                        Không còn bài tập nào trong danh sách. Bấm <strong>+ Thêm bước mới</strong> hoặc tạo gợi ý mới.
                      </div>
                    ) : (
                      editableExercises.map((ex, idx) => {
                        const isEditing = editingExerciseId === ex.id
                        const parsedReason = splitReasonCitation(ex.reason || '')
                        return (
                          <motion.div
                            key={ex.id}
                            layout="position"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22 }}
                            data-testid="ai-exercise-card"
                            className={[
                              'rounded-lg border p-3.5 transition-colors',
                              isEditing
                                ? 'border-brand-orange/60 bg-[#121318]/90'
                                : ex.selected
                                  ? 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.12]'
                                  : 'border-white/[0.05] bg-white/[0.01] opacity-60',
                            ].join(' ')}
                          >
                            {isEditing ? (
                              <div className="flex flex-col gap-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.04em] text-brand-orange">
                                    {draftNewExerciseId === ex.id
                                      ? `Thêm bước #${String(idx + 1).padStart(2, '0')}`
                                      : `Chỉnh sửa bước #${String(idx + 1).padStart(2, '0')}`}
                                  </span>
                                  {editError && (
                                    <span role="alert" className="font-sans text-[12px] text-status-danger">
                                      {editError}
                                    </span>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                  <label className="flex flex-col gap-1 sm:col-span-2">
                                    <span className="font-sans text-xs font-medium text-text-muted">
                                      Tên bài tập (1–150 ký tự) <span className="text-brand-orange">*</span>
                                    </span>
                                    <input
                                      type="text"
                                      autoFocus
                                      maxLength={150}
                                      placeholder="Ví dụ: Khởi động khớp vai & xoay hông"
                                      value={editDraft.name}
                                      onChange={(e) =>
                                        setEditDraft((prev) => ({ ...prev, name: e.target.value }))
                                      }
                                      className="h-[38px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                                    />
                                  </label>
                                  <label className="flex flex-col gap-1">
                                    <span className="font-sans text-xs font-medium text-text-muted">
                                      Số hiệp / Lần tập hoặc thời lượng (≤ 50 ký tự) <span className="text-brand-orange">*</span>
                                    </span>
                                    <input
                                      type="text"
                                      maxLength={50}
                                      placeholder="Ví dụ: 3 hiệp × 12 lần hoặc 10 phút"
                                      value={editDraft.setsOrDuration}
                                      onChange={(e) =>
                                        setEditDraft((prev) => ({
                                          ...prev,
                                          setsOrDuration: e.target.value,
                                        }))
                                      }
                                      className="h-[38px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                                    />
                                  </label>
                                  <label className="flex flex-col gap-1">
                                    <span className="font-sans text-xs font-medium text-text-muted">
                                      Cường độ / Mức độ <span className="text-brand-orange">*</span>
                                    </span>
                                    <Select
                                      value={editDraft.difficulty}
                                      onChange={(e) =>
                                        setEditDraft((prev) => ({
                                          ...prev,
                                          difficulty: e.target.value as ExerciseDifficulty,
                                        }))
                                      }
                                      className="h-[38px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                                    >
                                      <option value={EXERCISE_DIFFICULTY.Easy}>Dễ</option>
                                      <option value={EXERCISE_DIFFICULTY.Medium}>Trung bình</option>
                                      <option value={EXERCISE_DIFFICULTY.Hard}>Khó</option>
                                    </Select>
                                  </label>
                                  <label className="flex flex-col gap-1 sm:col-span-2">
                                    <span className="font-sans text-xs font-medium text-text-muted">
                                      Ghi chú / Lý do gợi ý (≤ 2.000 ký tự)
                                    </span>
                                    <textarea
                                      rows={2}
                                      maxLength={2000}
                                      placeholder="Ghi chú kỹ thuật, nhịp thở hoặc mục tiêu của bước tập..."
                                      value={editDraft.reason}
                                      onChange={(e) =>
                                        setEditDraft((prev) => ({
                                          ...prev,
                                          reason: e.target.value,
                                        }))
                                      }
                                      className="rounded-lg border border-white/[0.09] bg-[#0b0d12] p-2 font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                                    />
                                  </label>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-[8px]">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteExercise(ex.id)}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 font-sans text-[12px] font-medium text-text-muted transition-colors hover:bg-status-danger/15 hover:text-status-danger"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Xóa bước</span>
                                  </button>
                                  <div className="flex items-center gap-[8px]">
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      onClick={handleCancelEditExercise}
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
                              </div>
                            ) : (
                              <div className="flex items-start gap-[12px]">
                                <Checkbox
                                  aria-label={`Chọn bài tập ${ex.name}`}
                                  checked={ex.selected}
                                  disabled={!isCoachUser}
                                  onChange={() => handleToggleExercise(ex.id)}
                                  className="mt-[3px] h-[16px] w-[16px] shrink-0 cursor-pointer accent-brand-orange"
                                />
                                <div className="min-w-0 flex-1">
                                  {/* Row 1: Title + Actions */}
                                  <div className="flex items-start justify-between gap-3">
                                    <button
                                      type="button"
                                      disabled={!isCoachUser}
                                      onClick={() => handleToggleExercise(ex.id)}
                                      className="cursor-pointer text-left font-sans text-[14px] font-semibold leading-[1.4] text-text-primary disabled:cursor-default"
                                    >
                                      <span className="mr-1.5 font-sans text-[12px] tabular-nums text-text-muted">
                                        {String(idx + 1).padStart(2, '0')}
                                      </span>
                                      {ex.name}
                                    </button>
                                    {isCoachUser && (
                                      <TableActionGroup className="shrink-0">
                                        <TableIconAction
                                          label="Di chuyển lên"
                                          aria-label={`Di chuyển bước ${idx + 1} lên`}
                                          disabled={idx === 0}
                                          icon={<ArrowUp className="h-4 w-4" aria-hidden="true" />}
                                          onClick={() => handleMoveExercise(idx, 'up')}
                                        />
                                        <TableIconAction
                                          label="Di chuyển xuống"
                                          aria-label={`Di chuyển bước ${idx + 1} xuống`}
                                          disabled={idx === editableExercises.length - 1}
                                          icon={<ArrowDown className="h-4 w-4" aria-hidden="true" />}
                                          onClick={() => handleMoveExercise(idx, 'down')}
                                        />
                                        <TableIconAction
                                          label="Chèn bước bên dưới"
                                          aria-label={`Chèn bước bên dưới bước ${idx + 1}`}
                                          icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                                          onClick={() => handleInsertExerciseAt(idx + 1)}
                                        />
                                        <span
                                          className="mx-0.5 h-4 w-px bg-white/[0.08]"
                                          aria-hidden="true"
                                        />
                                        <TableIconAction
                                          label="SỬA"
                                          aria-label="SỬA"
                                          icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                                          onClick={() => handleStartEditExercise(ex)}
                                        />
                                        <TableIconAction
                                          label="XÓA"
                                          aria-label="XÓA"
                                          tone="danger"
                                          icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                                          onClick={() => handleDeleteExercise(ex.id)}
                                        />
                                      </TableActionGroup>
                                    )}
                                  </div>

                                  {/* Row 2: Dedicated metadata pills */}
                                  <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center rounded border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 font-sans text-xs font-medium text-text-secondary">
                                      {ex.setsOrDuration}
                                    </span>
                                    <span
                                      className={[
                                        'inline-flex items-center rounded border px-2 py-0.5 font-sans text-xs font-semibold',
                                        difficultyBadgeClass(ex.difficulty),
                                      ].join(' ')}
                                    >
                                      {difficultyLabel(ex.difficulty)}
                                    </span>
                                    {ex.targetAudience && (
                                      <span className="inline-flex items-center rounded border border-brand-orange/30 bg-brand-orange/[0.08] px-2 py-0.5 font-sans text-xs font-medium text-[#ff9a3c]">
                                        {ex.targetAudience}
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      aria-label={`Xem giải thích AI cho bước ${idx + 1}`}
                                      aria-expanded={Boolean(openInfoIds[ex.id])}
                                      onClick={() => toggleExerciseInfo(ex.id)}
                                      className={[
                                        'inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 font-sans text-xs font-medium transition-colors',
                                        openInfoIds[ex.id]
                                          ? 'border-brand-orange/60 bg-brand-orange/15 text-[#ff9a3c]'
                                          : 'border-white/[0.1] bg-white/[0.03] text-text-secondary hover:border-brand-orange/50 hover:text-text-primary',
                                      ].join(' ')}
                                    >
                                      <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                                      <span>Vì sao AI chọn?</span>
                                    </button>
                                  </div>

                                  {openInfoIds[ex.id] && (
                                    <div className="mt-2.5 flex flex-col gap-1.5 rounded-lg border border-brand-orange/25 bg-brand-orange/[0.05] p-3 font-sans text-[12px] leading-[1.55] text-text-secondary">
                                      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.05em] text-[#ff9a3c]">
                                        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        <span>Giải thích từ AI cho bước {String(idx + 1).padStart(2, '0')}</span>
                                      </div>
                                      {ex.targetAudience && (
                                        <p>
                                          <span className="font-semibold text-text-primary">Đối tượng phù hợp: </span>
                                          {ex.targetAudience}
                                        </p>
                                      )}
                                      <p>
                                        <span className="font-semibold text-text-primary">Lý do đề xuất: </span>
                                        {ex.suitabilityReason ||
                                          'Bài tập được chọn theo trình độ khóa học, lịch sử tập luyện gần nhất và giáo trình chuẩn của bộ môn.'}
                                      </p>
                                      {parsedReason.citation && (
                                        <p className="text-xs text-text-muted">
                                          <span className="font-semibold text-text-secondary">Nguồn tham khảo: </span>
                                          {parsedReason.citation}
                                        </p>
                                      )}
                                    </div>
                                  )}

                                  {/* Row 3: Reason */}
                                  <p className="mt-2 font-sans text-[13px] leading-[1.55] text-text-secondary">
                                    <span className="font-medium text-text-muted">Ghi chú: </span>
                                    {parsedReason.main || 'Không có ghi chú.'}
                                  </p>

                                  {/* Row 4: Source citation */}
                                  {parsedReason.citation && (
                                    <div className="mt-2 inline-flex max-w-full items-center gap-1.5 text-xs text-text-muted">
                                      <BookOpen
                                        className="h-3.5 w-3.5 shrink-0 text-brand-orange/80"
                                        aria-hidden="true"
                                      />
                                      <span className="truncate">{parsedReason.citation}</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </motion.div>
                        )
                      })
                    )}

                    {isCoachUser && (
                      <button
                        type="button"
                        onClick={() => handleInsertExerciseAt(editableExercises.length)}
                        className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-dashed border-white/[0.14] bg-white/[0.02] px-4 py-2.5 font-sans text-[13px] font-medium text-text-secondary transition-colors hover:border-brand-orange/60 hover:bg-brand-orange/[0.06] hover:text-brand-orange focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/70"
                      >
                        + Thêm bước mới
                      </button>
                    )}
                  </div>
                </div>

                {/* Apply to Training Plan Panel (Coach only) */}
                {isCoachUser && (
                <div className="flex flex-col gap-3.5 rounded-xl border border-brand-orange/30 bg-[#0e0e12]/90 p-5 backdrop-blur-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-section-heading font-semibold text-text-primary">
                      3. Đưa vào kế hoạch tập
                    </h3>
                    <span className="font-sans text-[12px] tabular-nums text-text-muted">
                      Đã chọn {selectedExercisesCount} bài tập để lưu
                    </span>
                  </div>

                  {isActiveClassClosed && (
                    <InlineBanner
                      variant="warning"
                      title="Lớp đã kết thúc hoặc đã hủy"
                      description="Không thể tạo hoặc cập nhật kế hoạch tập cho lớp đã kết thúc hoặc đã hủy."
                    />
                  )}

                  {applyError && (
                    <InlineBanner
                      variant="error"
                      title="Không thể đưa vào kế hoạch"
                      description={applyError}
                    />
                  )}

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <label className="flex flex-col gap-1.5 md:col-span-2">
                      <span className="font-sans text-[12px] font-medium text-text-secondary">
                        Kế hoạch đích (Cập nhật phiên bản mới hoặc tạo mới)
                      </span>
                      <Select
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
                        className="h-[42px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                      >
                        {matchingTargetPlans.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            Cập nhật: {plan.title} (v{plan.versionNo} → v{plan.versionNo + 1})
                          </option>
                        ))}
                        <option value="">+ Tạo kế hoạch tập mới (v1)</option>
                      </Select>
                    </label>

                    <label className="flex flex-col gap-1.5 md:col-span-2">
                      <span className="font-sans text-[12px] font-medium text-text-secondary">
                        Tiêu đề kế hoạch <span className="text-brand-orange">*</span>
                      </span>
                      <input
                        type="text"
                        value={planTitle}
                        disabled={isActiveClassClosed}
                        onChange={(e) => setPlanTitle(e.target.value)}
                        placeholder="Nhập tiêu đề kế hoạch tập..."
                        className="h-[42px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                      />
                    </label>

                    {targetPlanId ? (
                      <div
                        className="flex flex-col gap-1.5 md:col-span-2"
                        data-testid="ai-target-range"
                        aria-live="polite"
                      >
                        <span className="font-sans text-[12px] font-medium text-text-secondary">
                          Hiệu lực của kế hoạch (giữ nguyên)
                        </span>
                        {targetPlan.status === 'loading' ? (
                          <div role="status" className="py-1">
                            <span className="sr-only">Đang tải khoảng hiệu lực của kế hoạch...</span>
                            <Skeleton className="h-4 w-48" />
                          </div>
                        ) : targetPlan.status === 'error' ? (
                          <div className="flex flex-wrap items-center gap-2.5">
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
                          <p className="font-sans text-[13px] tabular-nums text-text-primary">
                            {formatDateVn(targetPlan.plan.effectiveDate)} –{' '}
                            {targetPlan.plan.effectiveTo
                              ? formatDateVn(targetPlan.plan.effectiveTo)
                              : 'hết lớp'}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-sans text-[12px] font-medium text-text-secondary">
                        Hiệu lực từ ngày <span className="text-brand-orange">*</span>
                        {activeRecClass?.startDate && activeRecClass?.endDate
                          ? ` (${formatDateVn(activeRecClass.startDate)} – ${formatDateVn(activeRecClass.endDate)})`
                          : ''}
                      </span>
                      <DatePicker
                        value={effectiveDate}
                        min={activeRecClass?.startDate}
                        max={activeRecClass?.endDate}
                        disabled={isActiveClassClosed}
                        onChange={(e) => setEffectiveDate(e.target.value)}
                        className="h-[42px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-sans text-[12px] font-medium text-text-secondary">
                        Đến ngày (tùy chọn)
                      </span>
                      <DatePicker
                        value={effectiveTo}
                        min={effectiveDate || activeRecClass?.startDate}
                        max={activeRecClass?.endDate}
                        disabled={isActiveClassClosed}
                        onChange={(e) => setEffectiveTo(e.target.value)}
                        className="h-[42px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-50"
                      />
                    </label>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {applyingRecId !== null && applyingRecId !== activeRec.id && (
                      <p role="status" data-testid="ai-other-pending" className="basis-full font-sans text-[12px] text-text-muted">
                        Đang lưu một gợi ý khác (#{applyingRecId}). Hãy đợi hoàn tất trước khi lưu gợi ý này.
                      </p>
                    )}
                    {targetChanged && (
                      <p
                        role="alert"
                        data-testid="ai-target-changed"
                        className="basis-full rounded-lg border border-status-warning/50 bg-[#121318]/90 p-2.5 font-sans text-[12px] text-status-warning"
                      >
                        Kế hoạch đích đã được thay đổi ở nơi khác sau khi bạn chọn: trước đó {targetChanged.was}, hiện
                        tại {targetChanged.now}. Chưa có gì được lưu và bản nháp của bạn được giữ nguyên. Kiểm tra lại
                        rồi bấm lưu để xác nhận với dữ liệu mới.
                      </p>
                    )}

                    <p className="font-sans text-[12px] text-text-muted">
                      Chỉ các bài đã chọn ở trên mới được ghi vào phiên bản kế hoạch tập mới.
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
                        className="basis-full rounded-lg border border-status-warning/50 bg-[#121318]/90 p-2.5 font-sans text-[12px] text-status-warning"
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
        <div className="flex flex-col gap-4">
          {plansStatus === 'error' && (
            <div
              role="alert"
              data-testid="ai-plans-unverified"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-warning/50 bg-[#0e0e12]/90 p-3.5 font-sans text-[12px] text-status-warning backdrop-blur-md"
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-bg-card p-4 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-sans text-[12px] font-medium text-text-secondary">
                Lọc theo lớp:
              </span>
              <Select
                value={historyFilterClassId}
                onChange={(e) => handleHistoryFilterChange(e.target.value)}
                className="h-[38px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              >
                <option value="">Tất cả lớp phụ trách</option>
                {coachClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </Select>
            </div>
            <span className="font-sans text-[12px] text-text-muted">
              Lần lỗi không bị trừ lượt.
            </span>
          </div>

          {historyError ? (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-xl border border-status-danger/50 bg-[#0e0e12]/90 p-5 backdrop-blur-md"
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
            <ListRowsSkeleton rows={4} label="Đang tải lịch sử gợi ý..." />
          ) : filteredHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.12] bg-[#0e0e12]/90 p-8 text-center font-sans text-[14px] text-text-muted backdrop-blur-md">
              Chưa có lịch sử gợi ý AI nào cho bộ lọc này.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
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
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-default bg-bg-card p-4 backdrop-blur-md transition-colors hover:border-white/[0.14]"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <StatusDot tone={statusTone} label={statusText} />
                        <span className="font-sans text-[14px] font-semibold text-text-primary">
                          {item.className}
                        </span>
                        <span className="whitespace-nowrap rounded border border-white/[0.08] bg-[#121318] px-2 py-0.5 font-sans text-xs text-text-secondary">
                          {item.scope === AI_RECOMMENDATION_SCOPE.Class
                            ? 'Cả lớp'
                            : `Học viên: ${item.memberName ?? item.memberId}`}
                        </span>
                        {item.appliedPlanId && (
                          <span
                            data-testid="ai-applied-badge"
                            className="rounded border border-status-success/40 bg-status-success/10 px-2 py-0.5 font-sans text-xs font-semibold text-status-success"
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
                        Thời điểm: <span className="tabular-nums">{formatDateTimeVn(item.createdAt)}</span> ·{' '}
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

                    <div className="flex flex-wrap items-center gap-[8px]">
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
                          {item.appliedPlanVersion ? `Xem kế hoạch tập (v${item.appliedPlanVersion})` : 'Xem kế hoạch tập'}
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
                {`Tải thêm (${Math.max(historyTotal - historyItems.length, 0)} gợi ý nữa)`}
              </Button>
            </div>
          )}
        </div>
      )}
    </CoachPortalLayout>
  )
}
