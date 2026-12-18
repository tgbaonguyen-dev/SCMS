import { env } from '@/config/env'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import { formatDateVn } from '@/utils/date'
import {
  TRAINING_PLAN_SCOPE,
  type CoachClassOption,
  type CoachTrainingPlan,
  type CoachTrainingPlanVersion,
} from '../types/coachPlan.types'

/* --- Backend DTO Contracts (SCMS.Business.Services.Training & Scheduling) --- */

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
  PLANS: 'scms_coach_training_plans_v1',
} as const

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
        latestMetricsSummary: '71.2 kg · BMI 23.2 · Mỡ 17.5% · Vòng eo 80 cm',
      },
      {
        memberId: 'mock-member-004',
        memberCode: 'M000175',
        fullName: 'Đặng Hoàng Nam',
        goal: 'Tập luyện giảm căng thẳng sau giờ làm',
        level: 'Cơ bản',
      },
    ],
  },
]

/* --- Helpers & Mappers --- */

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
        ? TRAINING_PLAN_SCOPE.Member
        : TRAINING_PLAN_SCOPE.Class,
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

function readStoredPlans(): CoachTrainingPlan[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.PLANS)
    return raw ? (JSON.parse(raw) as CoachTrainingPlan[]) : []
  } catch {
    return []
  }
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
        injuryNote: r.injuryNote?.trim() || undefined,
      })),
    }
  })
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
