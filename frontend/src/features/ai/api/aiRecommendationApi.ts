import { env } from '@/config/env'
import { ApiError, httpRequest } from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import { formatDateVn, todayIso } from '@/utils/date'
import {
  AI_RECOMMENDATION_SCOPE,
  AI_RECOMMENDATION_STATUS,
  EXERCISE_DIFFICULTY,
  type AiQuotaResponse,
  type AiRecommendationDetail,
  type AiRecommendationStatus,
  type ApplyAiRecommendationRequest,
  type ApplyAiRecommendationResponse,
  type CoachClassOption,
  type CoachTrainingPlan,
  type CoachTrainingPlanVersion,
  type CreateAiRecommendationRequest,
  type ExerciseDifficulty,
  type PagedAiRecommendationsResponse,
} from '../types/aiRecommendation.types'

/* --- Backend DTO Contracts (SCMS.Business.Services.Training.Extended & Core & Scheduling) --- */

interface BackendAiExerciseSuggestion {
  name: string
  setsReps: string
  difficulty: string
  notes: string
  sourceReference?: string
  targetAudience?: string
  suitabilityReason?: string
}

interface BackendAiRecommendationDto {
  id: number
  coachId: number
  classId: number
  memberId?: number | null
  extraPrompt?: string | null
  status: string
  exercises: BackendAiExerciseSuggestion[]
  skippedUnconsentedCount?: number
  errorMessage?: string | null
  createdAt: string
  completedAt?: string | null
  /** Set by backend v1.3 once the recommendation was applied to a training plan. */
  appliedPlanId?: number | null
  appliedAt?: string | null
}

interface BackendTrainingPlanDto {
  id: number
  classId: number
  scope: string
  memberId?: number | null
  memberName?: string | null
  currentVersionNo: number
  title: string
  content: string
  effectiveDate: string
  effectiveTo: string
  createdAt: string
  updatedAt?: string
}

interface BackendTrainingPlanVersionDto {
  id: number
  versionNo: number
  title: string
  content: string
  effectiveFrom: string
  effectiveTo: string
  createdBy: number
  createdAt: string
}

interface BackendClassListItemDto {
  id: number
  name: string
  courseName: string
  sportName: string
  level?: string | null
  coachId: number
  coachName: string
  status: string
  startDate?: string
  endDate?: string
}

interface BackendClassRosterItemDto {
  enrollmentId: number
  memberId: number
  memberName: string
  memberCode?: string | null
  status: string
  trainingGoal?: string | null
  injuryNote?: string | null
  aiConsent?: boolean | null
}

/** Course level codes (SCMS.Domain/Enums CourseLevel) -> Vietnamese label. */
function courseLevelLabel(code?: string | null): string {
  switch ((code ?? '').trim().toUpperCase()) {
    case 'BASIC':
      return 'Cơ bản'
    case 'INTERMEDIATE':
      return 'Trung cấp'
    case 'ADVANCED':
      return 'Nâng cao'
    default:
      return 'Chưa xác định'
  }
}

interface BackendClassDetailDto extends BackendClassListItemDto {
  syllabus?: string | null
  startDate?: string
  endDate?: string
  roster: BackendClassRosterItemDto[]
}

/* --- Seeded Fallback Data (used only when VITE_USE_MOCK_API=true) --- */

const STORAGE_KEYS = {
  RECOMMENDATIONS: 'scms_ai_recommendations_v1',
  PLANS: 'scms_coach_training_plans_v1',
  QUOTA: 'scms_ai_quota_v1',
} as const

const DAILY_LIMIT = 20

export const MOCK_COACH_CLASSES: CoachClassOption[] = [
  {
    id: 'cls-boxing-k12',
    code: 'BOX-K12',
    name: 'Boxing Nền Tảng — K12',
    sportName: 'Boxing',
    level: 'Cơ bản – Trung cấp',
    syllabusSummary:
      'Kỹ thuật di chuyển chân, combo 1-2-3, phòng thủ slip/roll và thể lực 3 hiệp × 3 phút.',
    members: [
      {
        memberId: 'mock-member-001',
        memberCode: 'M000123',
        fullName: 'Nguyễn Minh Khôi',
        goal: 'Giảm mỡ & tăng sức bền tim mạch',
        level: 'Trung cấp',
        aiConsent: true,
        latestMetricsSummary: '71.2 kg · BMI 23.2 · Mỡ 17.5% · Vòng eo 80 cm',
      },
      {
        memberId: 'mock-member-004',
        memberCode: 'M000175',
        fullName: 'Đặng Hoàng Nam',
        goal: 'Tập luyện giảm căng thẳng sau giờ làm',
        level: 'Cơ bản',
        aiConsent: false,
      },
    ],
  },
]

const pendingTimers = new Map<string, number>()

/* --- Helpers & Mappers --- */

function parseBackendDifficulty(raw?: string | null): ExerciseDifficulty {
  const lower = (raw ?? '').trim().toLowerCase()
  if (lower === 'easy' || lower.includes('dễ')) return EXERCISE_DIFFICULTY.Easy
  if (lower === 'hard' || lower.includes('khó')) return EXERCISE_DIFFICULTY.Hard
  return EXERCISE_DIFFICULTY.Medium
}

function formatDifficultyLabel(difficulty: ExerciseDifficulty): string {
  switch (difficulty) {
    case EXERCISE_DIFFICULTY.Easy:
      return 'Dễ'
    case EXERCISE_DIFFICULTY.Hard:
      return 'Khó'
    default:
      return 'Trung bình'
  }
}

function normalizeAiStatus(status: string): AiRecommendationStatus {
  const upper = status.trim().toUpperCase()
  if (upper === 'COMPLETED' || upper === 'DONE') return AI_RECOMMENDATION_STATUS.Completed
  if (upper === 'FAILED' || upper === 'ERROR') return AI_RECOMMENDATION_STATUS.Failed
  return AI_RECOMMENDATION_STATUS.Pending
}

function mapBackendRecommendationToUi(
  dto: BackendAiRecommendationDto,
  classesLookup?: CoachClassOption[],
): AiRecommendationDetail {
  const cls = classesLookup?.find((c) => c.id === String(dto.classId))
  const member =
    dto.memberId && cls
      ? cls.members.find((m) => m.memberId === String(dto.memberId))
      : undefined

  return {
    id: String(dto.id),
    classId: String(dto.classId),
    className: cls?.name ?? `Lớp #${dto.classId}`,
    scope: dto.memberId ? AI_RECOMMENDATION_SCOPE.Member : AI_RECOMMENDATION_SCOPE.Class,
    memberId: dto.memberId ? String(dto.memberId) : undefined,
    memberName: member?.fullName ?? (dto.memberId ? `Học viên #${dto.memberId}` : undefined),
    extraPrompt: dto.extraPrompt ?? undefined,
    status: normalizeAiStatus(dto.status),
    createdAt: dto.createdAt,
    completedAt: dto.completedAt ?? undefined,
    errorMessage: dto.errorMessage ?? undefined,
    appliedPlanId: dto.appliedPlanId ? String(dto.appliedPlanId) : undefined,
    appliedAt: dto.appliedAt ?? undefined,
    anonymizedContextSummary:
      'Ngữ cảnh đã được ẩn danh tự động phía máy chủ (loại bỏ tên, email, SĐT, khai báo PAR-Q+ và sinh hiệu).',
    skippedUnconsentedCount: dto.skippedUnconsentedCount ?? 0,
    exercises: (dto.exercises ?? []).map((ex, idx) => ({
      id: `ex-${dto.id}-${idx + 1}`,
      name: ex.name,
      setsOrDuration: ex.setsReps,
      difficulty: parseBackendDifficulty(ex.difficulty),
      reason: ex.sourceReference ? `${ex.notes} (${ex.sourceReference})` : ex.notes,
      targetAudience: ex.targetAudience?.trim() || undefined,
      suitabilityReason: ex.suitabilityReason?.trim() || undefined,
      selected: true,
    })),
  }
}

function mapBackendTrainingPlanToUi(
  dto: BackendTrainingPlanDto,
  classesLookup?: CoachClassOption[],
): CoachTrainingPlan {
  const cls = classesLookup?.find((c) => c.id === String(dto.classId))
  return {
    id: String(dto.id),
    classId: String(dto.classId),
    className: cls?.name ?? `Lớp #${dto.classId}`,
    scope:
      dto.scope.trim().toUpperCase() === 'MEMBER' || dto.memberId
        ? AI_RECOMMENDATION_SCOPE.Member
        : AI_RECOMMENDATION_SCOPE.Class,
    memberId: dto.memberId ? String(dto.memberId) : undefined,
    memberName: dto.memberName ?? undefined,
    title: dto.title,
    content: dto.content,
    effectiveDate: dto.effectiveDate,
    effectiveTo: dto.effectiveTo,
    versionNo: dto.currentVersionNo,
    updatedAt: dto.updatedAt ?? dto.createdAt,
    lastSource: 'MANUAL',
    versions: [],
  }
}

/* --- Mock Storage Helpers (only active when VITE_USE_MOCK_API=true) --- */

function readStoredRecommendations(): AiRecommendationDetail[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.RECOMMENDATIONS)
    return raw ? (JSON.parse(raw) as AiRecommendationDetail[]) : []
  } catch {
    return []
  }
}

function writeStoredRecommendations(items: AiRecommendationDetail[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.RECOMMENDATIONS, JSON.stringify(items))
  } catch {
    // ignore
  }
}

function readStoredPlans(): CoachTrainingPlan[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.PLANS)
    return raw ? (JSON.parse(raw) as CoachTrainingPlan[]) : []
  } catch {
    return []
  }
}

function writeStoredPlans(plans: CoachTrainingPlan[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.PLANS, JSON.stringify(plans))
  } catch {
    // ignore
  }
}

function readStoredQuota(): AiQuotaResponse {
  const today = todayIso()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.QUOTA)
    if (raw) {
      const parsed = JSON.parse(raw) as { date: string; usedToday: number }
      if (parsed.date === today) {
        return {
          usedToday: parsed.usedToday,
          dailyLimit: DAILY_LIMIT,
          remaining: Math.max(0, DAILY_LIMIT - parsed.usedToday),
        }
      }
    }
  } catch {
    // ignore
  }
  return { usedToday: 0, dailyLimit: DAILY_LIMIT, remaining: DAILY_LIMIT }
}

/* --- REST API Functions (Real Backend by Default) --- */

/** Fetch Coach's assigned classes & enrolled roster from GET /api/classes + GET /api/classes/{id} */
export async function listCoachClassesApi(
  coachId?: number | string,
  signal?: AbortSignal,
): Promise<CoachClassOption[]> {
  if (env.useMockApi) {
    return MOCK_COACH_CLASSES
  }

  // Every page: a screen opened for a given class (class management) must find it in this list.
  const baseItems: BackendClassListItemDto[] = []
  for (let page = 1; page <= 20; page += 1) {
    const listRes = await httpRequest<PagedResult<BackendClassListItemDto>>('/api/classes', {
      method: 'GET',
      auth: true,
      query: {
        coachId: coachId !== undefined && coachId !== '' ? Number(coachId) : undefined,
        page,
        pageSize: 50,
      },
      signal,
    })
    const items = listRes.items ?? []
    baseItems.push(...items)
    if (items.length < 50 || baseItems.length >= (listRes.totalCount ?? 0)) break
  }
  const detailed = await Promise.allSettled(
    baseItems.map((cls) =>
      httpRequest<BackendClassDetailDto>(`/api/classes/${cls.id}`, {
        method: 'GET',
        auth: true,
        signal,
      }),
    ),
  )

  return baseItems.map((cls, idx) => {
    const detailRes = detailed[idx]
    const detail = detailRes?.status === 'fulfilled' ? detailRes.value : null
    return {
      id: String(cls.id),
      code: `CLS-${cls.id}`,
      name: cls.name,
      sportName: cls.sportName,
      // The list endpoint does not carry the course level; only the class detail does.
      level: courseLevelLabel(detail?.level ?? cls.level),
      status: detail?.status ?? cls.status,
      startDate: detail?.startDate ?? cls.startDate,
      endDate: detail?.endDate ?? cls.endDate,
      syllabusSummary: detail?.syllabus ?? cls.courseName,
      syllabus: detail?.syllabus?.trim() || undefined,
      members: (detail?.roster ?? []).map((r) => ({
        memberId: String(r.memberId),
        memberCode: r.memberCode ?? `HV-${r.memberId}`,
        fullName: r.memberName,
        goal: r.trainingGoal?.trim() || 'Chưa cập nhật mục tiêu',
        level: courseLevelLabel(detail?.level ?? cls.level),
        aiConsent: Boolean(r.aiConsent),
        injuryNote: r.injuryNote?.trim() || undefined,
      })),
    }
  })
}

/** UC49 (C05) — GET /api/ai/recommendations/quota */
export async function getAiQuotaApi(signal?: AbortSignal): Promise<AiQuotaResponse> {
  if (env.useMockApi) {
    return readStoredQuota()
  }
  return httpRequest<AiQuotaResponse>('/api/ai/recommendations/quota', {
    method: 'GET',
    auth: true,
    signal,
  })
}

/** UC49 (C05) — GET /api/ai/recommendations */
export async function listAiRecommendationsApi(
  params?: {
    classId?: string
    page?: number
    pageSize?: number
    classesLookup?: CoachClassOption[]
  },
  signal?: AbortSignal,
): Promise<PagedAiRecommendationsResponse> {
  if (env.useMockApi) {
    const all = readStoredRecommendations()
    const filtered = params?.classId
      ? all.filter((item) => item.classId === params.classId)
      : all
    const page = params?.page ?? 1
    const pageSize = params?.pageSize ?? 20
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      totalCount: filtered.length,
    }
  }

  const raw = await httpRequest<PagedResult<BackendAiRecommendationDto>>('/api/ai/recommendations', {
    method: 'GET',
    auth: true,
    query: {
      classId: params?.classId ? Number(params.classId) : undefined,
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 20,
    },
    signal,
  })

  return {
    items: (raw.items ?? []).map((dto) =>
      mapBackendRecommendationToUi(dto, params?.classesLookup),
    ),
    page: raw.page,
    pageSize: raw.pageSize,
    totalCount: raw.totalCount,
  }
}

/** UC49 (C05) — POST /api/ai/recommendations (returns AiRecommendationDto with exercises when DONE) */
export async function createAiRecommendationApi(
  payload: CreateAiRecommendationRequest,
  classesLookup?: CoachClassOption[],
  signal?: AbortSignal,
): Promise<AiRecommendationDetail> {
  if (env.useMockApi) {
    const id = `ai-rec-${Date.now()}`
    const cls = classesLookup?.find((c) => c.id === payload.classId)
    const member =
      payload.memberId && cls
        ? cls.members.find((m) => m.memberId === payload.memberId)
        : undefined
    const skippedCount =
      payload.scope === AI_RECOMMENDATION_SCOPE.Class && cls
        ? cls.members.filter((m) => !m.aiConsent).length
        : 0
    const newRec: AiRecommendationDetail = {
      id,
      classId: payload.classId,
      className: cls?.name ?? payload.classId,
      scope: payload.scope,
      memberId: payload.memberId,
      memberName: member?.fullName,
      extraPrompt: payload.extraPrompt,
      status: AI_RECOMMENDATION_STATUS.Pending,
      createdAt: new Date().toISOString(),
      anonymizedContextSummary: 'Mock context',
      skippedUnconsentedCount: skippedCount,
      exercises: [],
    }
    writeStoredRecommendations([newRec, ...readStoredRecommendations()])
    pendingTimers.set(id, Date.now() + 1200)
    return newRec
  }

  const dto = await httpRequest<BackendAiRecommendationDto>('/api/ai/recommendations', {
    method: 'POST',
    auth: true,
    body: {
      classId: Number(payload.classId),
      scope: payload.scope,
      memberId:
        payload.scope === AI_RECOMMENDATION_SCOPE.Member && payload.memberId
          ? Number(payload.memberId)
          : undefined,
      extraPrompt: payload.extraPrompt?.trim() || undefined,
      targetLevel: payload.targetLevel || undefined,
      ageGroup: payload.ageGroup || undefined,
      timeSlot: payload.timeSlot || undefined,
      sessionFocus: payload.sessionFocus || undefined,
      exerciseCount: payload.exerciseCount,
    },
    signal,
  })

  return mapBackendRecommendationToUi(dto, classesLookup)
}

/** UC49 (C05) — GET /api/ai/recommendations/{id} */
export async function getAiRecommendationByIdApi(
  id: string,
  classesLookup?: CoachClassOption[],
  signal?: AbortSignal,
): Promise<AiRecommendationDetail> {
  if (env.useMockApi) {
    const items = readStoredRecommendations()
    const record = items.find((item) => item.id === id)
    if (!record) {
      throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy lần gợi ý AI.' })
    }
    const readyAt = pendingTimers.get(id)
    if (record.status === AI_RECOMMENDATION_STATUS.Pending && readyAt !== undefined && Date.now() >= readyAt) {
      pendingTimers.delete(id)
      const completed: AiRecommendationDetail = {
        ...record,
        status: AI_RECOMMENDATION_STATUS.Completed,
        completedAt: new Date().toISOString(),
        exercises: [
          {
            id: `ex-${id}-1`,
            name: 'Shadow Boxing kết hợp di chuyển chân',
            setsOrDuration: '3 hiệp × 3 phút',
            difficulty: EXERCISE_DIFFICULTY.Easy,
            reason: 'Khởi động kỹ thuật cơ bản và nhịp thở.',
            selected: true,
          },
          {
            id: `ex-${id}-2`,
            name: 'Combo 1-2-3 + phòng thủ slip/roll trên bao cát',
            setsOrDuration: '4 hiệp × 2 phút',
            difficulty: EXERCISE_DIFFICULTY.Medium,
            reason: 'Tăng tốc độ ra đòn và phản xạ né đòn.',
            selected: true,
          },
        ],
      }
      writeStoredRecommendations(items.map((item) => (item.id === id ? completed : item)))
      const currentQuota = readStoredQuota()
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.QUOTA,
          JSON.stringify({
            date: todayIso(),
            usedToday: Math.min(DAILY_LIMIT, currentQuota.usedToday + 1),
          }),
        )
      } catch {
        // ignore
      }
      return completed
    }
    return record
  }

  const dto = await httpRequest<BackendAiRecommendationDto>(
    `/api/ai/recommendations/${encodeURIComponent(id)}`,
    {
      method: 'GET',
      auth: true,
      signal,
    },
  )
  return mapBackendRecommendationToUi(dto, classesLookup)
}

/** UC49 (C05) — POST /api/ai/recommendations/{id}/apply -> returns TrainingPlanDto */
export async function applyAiRecommendationApi(
  id: string,
  payload: ApplyAiRecommendationRequest,
  signal?: AbortSignal,
): Promise<ApplyAiRecommendationResponse> {
  if (env.useMockApi) {
    const plans = readStoredPlans()
    const created: CoachTrainingPlan = {
      id: `plan-${Date.now()}`,
      classId: 'cls-boxing-k12',
      className: 'Boxing Nền Tảng — K12',
      scope: AI_RECOMMENDATION_SCOPE.Class,
      title: payload.title,
      content: payload.selectedExercises.map((e) => e.name).join('\n'),
      effectiveDate: payload.effectiveDate,
      versionNo: 1,
      updatedAt: new Date().toISOString(),
      lastSource: 'AI_RECOMMENDATION',
      versions: [],
    }
    writeStoredPlans([created, ...plans])
    return {
      planId: created.id,
      versionNo: 1,
      title: created.title,
      effectiveDate: created.effectiveDate,
      updatedAt: created.updatedAt,
    }
  }

  const planDto = await httpRequest<BackendTrainingPlanDto>(
    `/api/ai/recommendations/${encodeURIComponent(id)}/apply`,
    {
      method: 'POST',
      auth: true,
      body: {
        selectedExercises: payload.selectedExercises.map((ex) => ({
          name: ex.name,
          setsReps: ex.setsOrDuration,
          difficulty: formatDifficultyLabel(ex.difficulty),
          notes: ex.reason,
          sourceReference: '',
        })),
        targetPlanId: payload.targetPlanId ? Number(payload.targetPlanId) : undefined,
        title: payload.title.trim(),
        effectiveDate: payload.effectiveDate,
        effectiveTo: payload.effectiveTo || undefined,
      },
      signal,
    },
  )

  return {
    planId: String(planDto.id),
    versionNo: planDto.currentVersionNo,
    title: planDto.title,
    effectiveDate: planDto.effectiveDate,
    updatedAt: planDto.updatedAt ?? planDto.createdAt,
  }
}

/** UC44 (C04) — GET /api/classes/{classId}/training-plans */
export async function listCoachTrainingPlansApi(
  classIds: string[],
  classesLookup?: CoachClassOption[],
  signal?: AbortSignal,
): Promise<CoachTrainingPlan[]> {
  if (env.useMockApi) {
    return readStoredPlans()
  }

  const validIds = classIds.filter(Boolean)
  if (validIds.length === 0) return []

  const results = await Promise.allSettled(
    validIds.map((cid) =>
      httpRequest<BackendTrainingPlanDto[]>(
        `/api/classes/${encodeURIComponent(cid)}/training-plans`,
        {
          method: 'GET',
          auth: true,
          signal,
        },
      ),
    ),
  )

  const plans: CoachTrainingPlan[] = []
  for (const res of results) {
    if (res.status === 'fulfilled') {
      for (const dto of res.value ?? []) {
        plans.push(mapBackendTrainingPlanToUi(dto, classesLookup))
      }
    }
  }
  return plans
}

/**
 * GET /api/classes/{classId}/training-plans for one class, but unlike listCoachTrainingPlansApi it
 * throws on failure so callers can tell "plan no longer exists" apart from "request failed".
 */
export async function getClassTrainingPlansStrictApi(
  classId: string,
  classesLookup?: CoachClassOption[],
  signal?: AbortSignal,
): Promise<CoachTrainingPlan[]> {
  const dtos = await httpRequest<BackendTrainingPlanDto[]>(
    `/api/classes/${encodeURIComponent(classId)}/training-plans`,
    { method: 'GET', auth: true, signal },
  )
  return (dtos ?? []).map((dto) => mapBackendTrainingPlanToUi(dto, classesLookup))
}

/** UC44 (C04) — GET /api/training-plans/{id}/versions */
export async function getTrainingPlanVersionsApi(
  planId: string,
  signal?: AbortSignal,
): Promise<CoachTrainingPlanVersion[]> {
  if (env.useMockApi) return []

  const dtos = await httpRequest<BackendTrainingPlanVersionDto[]>(
    `/api/training-plans/${encodeURIComponent(planId)}/versions`,
    {
      method: 'GET',
      auth: true,
      signal,
    },
  )

  return (dtos ?? []).map((v) => ({
    versionNo: v.versionNo,
    title: v.title,
    content: v.content,
    effectiveDate: v.effectiveFrom,
    effectiveTo: v.effectiveTo,
    // Backend does not persist a change note; the validity range is the only per-version fact.
    changeNote: `Hiệu lực ${formatDateVn(v.effectiveFrom)} – ${formatDateVn(v.effectiveTo)}`,
    createdAt: v.createdAt,
    source: 'MANUAL',
  }))
}
