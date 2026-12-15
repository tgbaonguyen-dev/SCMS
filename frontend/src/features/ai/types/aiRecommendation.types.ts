export const AI_RECOMMENDATION_SCOPE = {
  Class: 'CLASS',
  Member: 'MEMBER',
} as const

export type AiRecommendationScope =
  (typeof AI_RECOMMENDATION_SCOPE)[keyof typeof AI_RECOMMENDATION_SCOPE]

export const AI_RECOMMENDATION_STATUS = {
  Pending: 'PENDING',
  Completed: 'COMPLETED',
  Failed: 'FAILED',
} as const

export type AiRecommendationStatus =
  (typeof AI_RECOMMENDATION_STATUS)[keyof typeof AI_RECOMMENDATION_STATUS]

export const EXERCISE_DIFFICULTY = {
  Easy: 'EASY',
  Medium: 'MEDIUM',
  Hard: 'HARD',
} as const

export type ExerciseDifficulty = (typeof EXERCISE_DIFFICULTY)[keyof typeof EXERCISE_DIFFICULTY]

export interface AiQuotaResponse {
  usedToday: number
  dailyLimit: number
  remaining: number
}

export interface AiExerciseItem {
  id: string
  name: string
  setsOrDuration: string
  difficulty: ExerciseDifficulty
  reason: string
  targetAudience?: string
  suitabilityReason?: string
  selected: boolean
}

export interface CreateAiRecommendationRequest {
  classId: string
  scope: AiRecommendationScope
  memberId?: string
  extraPrompt?: string
  targetLevel?: string
  ageGroup?: string
  timeSlot?: string
  sessionFocus?: string
  exerciseCount?: number
}

export interface CreateAiRecommendationResponse {
  id: string
  status: AiRecommendationStatus
  skippedUnconsentedCount?: number
}

export interface AiRecommendationDetail {
  id: string
  classId: string
  className: string
  scope: AiRecommendationScope
  memberId?: string
  memberName?: string
  extraPrompt?: string
  status: AiRecommendationStatus
  createdAt: string
  completedAt?: string
  errorMessage?: string
  anonymizedContextSummary: string
  skippedUnconsentedCount?: number
  exercises: AiExerciseItem[]
  appliedPlanId?: string
  /** Server-side timestamp of the application (AiRecommendationDto.appliedAt). */
  appliedAt?: string
  /** Only known in the current session right after applying; the server does not return it. */
  appliedPlanVersion?: number
}

export interface PagedAiRecommendationsResponse {
  items: AiRecommendationDetail[]
  page: number
  pageSize: number
  totalCount: number
}

export interface SelectedExercisePayload {
  name: string
  setsOrDuration: string
  difficulty: ExerciseDifficulty
  reason: string
}

export interface ApplyAiRecommendationRequest {
  selectedExercises: SelectedExercisePayload[]
  targetPlanId?: string
  title: string
  effectiveDate: string
  /** Required by the backend for both a new plan and an existing target plan. */
  effectiveTo: string
}

export interface ApplyAiRecommendationResponse {
  planId: string
  versionNo: number
  title: string
  effectiveDate: string
  updatedAt: string
}

export interface CoachClassMemberOption {
  memberId: string
  memberCode: string
  fullName: string
  goal: string
  level: string
  aiConsent: boolean
  /** Injury note from the class roster (only returned to the coach in charge and the manager). */
  injuryNote?: string
  latestMetricsSummary?: string
}

export interface CoachClassOption {
  id: string
  code: string
  name: string
  sportName: string
  level: string
  status?: string
  startDate?: string
  endDate?: string
  syllabusSummary: string
  /** Real course syllabus from GET /api/classes/{id}; absent when the class has none. */
  syllabus?: string
  members: CoachClassMemberOption[]
}

export interface CoachTrainingPlanVersion {
  versionNo: number
  title: string
  content: string
  effectiveDate: string
  effectiveTo?: string
  changeNote: string
  createdAt: string
  source: 'MANUAL' | 'AI_RECOMMENDATION'
}

export interface CoachTrainingPlan {
  id: string
  classId: string
  className: string
  scope: AiRecommendationScope
  memberId?: string
  memberName?: string
  title: string
  content: string
  effectiveDate: string
  effectiveTo?: string
  versionNo: number
  updatedAt: string
  lastSource: 'MANUAL' | 'AI_RECOMMENDATION'
  versions: CoachTrainingPlanVersion[]
}
