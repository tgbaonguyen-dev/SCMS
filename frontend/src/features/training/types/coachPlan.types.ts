export const TRAINING_PLAN_SCOPE = {
  Class: 'CLASS',
  Member: 'MEMBER',
} as const

export type TrainingPlanScope = (typeof TRAINING_PLAN_SCOPE)[keyof typeof TRAINING_PLAN_SCOPE]

export interface CoachClassMemberOption {
  memberId: string
  memberCode: string
  fullName: string
  goal: string
  level: string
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
  source: 'MANUAL'
}

export interface CoachTrainingPlan {
  id: string
  classId: string
  className: string
  scope: TrainingPlanScope
  memberId?: string
  memberName?: string
  title: string
  content: string
  effectiveDate: string
  effectiveTo?: string
  versionNo: number
  updatedAt: string
  lastSource: 'MANUAL'
  versions: CoachTrainingPlanVersion[]
}
