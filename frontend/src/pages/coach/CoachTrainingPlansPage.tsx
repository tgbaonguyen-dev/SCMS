import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import {
  ArrowDown,
  ArrowUp,
  FileText,
  ListOrdered,
  Plus,
  Trash2,
} from 'lucide-react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot } from '@/components/domain/StatusDot'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { CardGridSkeleton, ListRowsSkeleton } from '@/components/ui/Skeleton'
import { ROUTES } from '@/config/routes'
import {
  getClassTrainingPlansStrictApi,
  getTrainingPlanVersionsApi,
  listCoachClassesApi,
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
  deleteTrainingPlanApi,
  updateTrainingPlanApi,
} from '@/features/training/api/staffTrainingApi'
import { TrainingPlanContentView } from '@/features/training/components/TrainingPlanContentView'
import { validateEffectiveRange } from '@/features/training/utils/effectiveRange'
import { ApiError } from '@/lib/http/httpClient'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { formatDateTimeVn, formatDateVn, todayIso } from '@/utils/date'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

export interface CoachTrainingPlansPageProps {
  initialClassId?: string
  highlightPlanId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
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

type PlanScopeTab = 'ALL' | 'CLASS' | 'MEMBER'

const TITLE_MAX_LENGTH = 150
const CONTENT_MAX_LENGTH = 10000
/** Backend rejects plan changes for these class statuses (EnsureClassAllowsPlanChanges). */
const READ_ONLY_CLASS_STATUSES = new Set(['FINISHED', 'CANCELLED'])

function formatEffectiveRange(from: string, to?: string): string {
  return to ? `${formatDateVn(from)} – ${formatDateVn(to)}` : `từ ${formatDateVn(from)}`
}

type PlanEditorMode = 'TABLE' | 'RAW'
type ExerciseIntensity = 'Nhẹ' | 'Trung bình' | 'Cao'

interface ExerciseStep {
  id: string
  name: string
  sets: string
  durationOrReps: string
  intensity: ExerciseIntensity
  note: string
}

const INTENSITY_OPTIONS: readonly ExerciseIntensity[] = ['Nhẹ', 'Trung bình', 'Cao']

let stepIdCounter = 0
function createEmptyStep(partial?: Partial<Omit<ExerciseStep, 'id'>>): ExerciseStep {
  stepIdCounter += 1
  return {
    id: `plan-step-${stepIdCounter}`,
    name: partial?.name ?? '',
    sets: partial?.sets ?? '',
    durationOrReps: partial?.durationOrReps ?? '',
    intensity: partial?.intensity ?? 'Trung bình',
    note: partial?.note ?? '',
  }
}

function isStepNonEmpty(step: ExerciseStep): boolean {
  return Boolean(
    step.name.trim() || step.sets.trim() || step.durationOrReps.trim() || step.note.trim(),
  )
}

function normalizeIntensity(token: string): ExerciseIntensity | null {
  const lower = token.trim().toLowerCase()
  if (lower === 'nhẹ') return 'Nhẹ'
  if (lower === 'trung bình') return 'Trung bình'
  if (lower === 'cao') return 'Cao'
  return null
}

function serializeStepsToContent(steps: ExerciseStep[]): string {
  const filled = steps.filter(isStepNonEmpty)
  if (filled.length === 0) return ''
  return filled
    .map((step, index) => {
      const name = step.name.trim() || `Bài tập ${index + 1}`
      const meta = [step.sets.trim(), step.durationOrReps.trim(), step.intensity].filter(Boolean)
      const firstLine = `${index + 1}. ${name} — ${meta.join(' · ')}`
      const note = step.note.trim()
      return note ? `${firstLine}\n   Lưu ý: ${note}` : firstLine
    })
    .join('\n')
}

function parseContentToSteps(raw: string): ExerciseStep[] {
  const lines = raw.split(/\r?\n/)
  const steps: ExerciseStep[] = []

  for (const line of lines) {
    if (!line.trim()) continue

    const headerMatch =
      line.match(/^\s*\d+\.\s+(.+)$/) ?? line.match(/^\s*Bước\s+\d+\s*[:.-]\s*(.+)$/i)

    if (headerMatch) {
      const rest = headerMatch[1].trim()
      const dashMatch = rest.match(/^(.*?)\s+[—–-]\s+(.+)$/)
      let name = rest
      let sets = ''
      let durationOrReps = ''
      let intensity: ExerciseIntensity = 'Trung bình'

      if (dashMatch) {
        name = dashMatch[1].trim()
        const tokens = dashMatch[2]
          .split(/\s*[·•|]\s*/)
          .map((t) => t.trim())
          .filter(Boolean)
        const remaining: string[] = []
        for (const token of tokens) {
          const parsedIntensity = normalizeIntensity(token)
          if (parsedIntensity) {
            intensity = parsedIntensity
          } else {
            remaining.push(token)
          }
        }
        if (remaining.length >= 2) {
          sets = remaining[0]
          durationOrReps = remaining.slice(1).join(' · ')
        } else if (remaining.length === 1) {
          if (/hiệp|set|vòng|lượt/i.test(remaining[0])) {
            sets = remaining[0]
          } else {
            durationOrReps = remaining[0]
          }
        }
      }

      steps.push(createEmptyStep({ name, sets, durationOrReps, intensity }))
      continue
    }

    const noteMatch = line.match(/^\s*(?:Lưu ý|Ghi chú)\s*:\s*(.*)$/i)
    if (noteMatch && steps.length > 0) {
      const last = steps[steps.length - 1]
      const noteText = noteMatch[1].trim()
      if (noteText) {
        last.note = last.note ? `${last.note} ${noteText}` : noteText
      }
      continue
    }

    // Any unrecognized non-empty line -> bail out so raw text is preserved verbatim.
    return []
  }

  return steps
}

function initEditorFromContent(
  raw: string,
  defaultTableWhenEmpty: boolean,
): { mode: PlanEditorMode; steps: ExerciseStep[] } {
  if (!raw.trim()) {
    return {
      mode: defaultTableWhenEmpty ? 'TABLE' : 'RAW',
      steps: [createEmptyStep()],
    }
  }
  const parsed = parseContentToSteps(raw)
  if (parsed.length >= 1) {
    return { mode: 'TABLE', steps: parsed }
  }
  return { mode: 'RAW', steps: [createEmptyStep()] }
}

interface TrainingPlanContentEditorProps {
  idPrefix: string
  content: string
  mode: PlanEditorMode
  steps: ExerciseStep[]
  onModeChange: (nextMode: PlanEditorMode) => void
  onStepsChange: (nextSteps: ExerciseStep[]) => void
  onRawChange: (nextContent: string) => void
}

function TrainingPlanContentEditor({
  idPrefix,
  content,
  mode,
  steps,
  onModeChange,
  onStepsChange,
  onRawChange,
}: TrainingPlanContentEditorProps) {
  const isOverLimit = content.length > CONTENT_MAX_LENGTH
  const rawInputId = `${idPrefix}-raw-content`

  const updateStepField = <K extends keyof Omit<ExerciseStep, 'id'>>(
    index: number,
    field: K,
    value: ExerciseStep[K],
  ) => {
    const next = steps.map((step, i) => (i === index ? { ...step, [field]: value } : step))
    onStepsChange(next)
  }

  const moveStep = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= steps.length) return
    const next = [...steps]
    const [moved] = next.splice(index, 1)
    next.splice(targetIndex, 0, moved)
    onStepsChange(next)
  }

  const insertStepBelow = (index: number) => {
    const next = [...steps]
    next.splice(index + 1, 0, createEmptyStep())
    onStepsChange(next)
  }

  const removeStep = (index: number) => {
    if (steps.length <= 1) {
      onStepsChange([createEmptyStep()])
      return
    }
    onStepsChange(steps.filter((_, i) => i !== index))
  }

  const addStep = () => {
    onStepsChange([...steps, createEmptyStep()])
  }

  return (
    <div className="flex flex-col gap-[8px]">
      <div className="flex flex-wrap items-center justify-between gap-[8px]">
        <label
          htmlFor={mode === 'RAW' ? rawInputId : undefined}
          className="font-sans text-[12px] font-semibold text-text-secondary"
        >
          Nội dung kế hoạch tập luyện *{' '}
          <span className={isOverLimit ? 'tabular-nums text-status-danger' : 'tabular-nums'}>
            ({content.length}/{CONTENT_MAX_LENGTH})
          </span>
        </label>

        <div
          role="group"
          aria-label="Chế độ nhập nội dung kế hoạch"
          className="inline-flex items-center rounded-[6px] border border-white/[0.1] bg-[#0b0d12] p-[2px]"
        >
          <button
            type="button"
            aria-pressed={mode === 'TABLE'}
            onClick={() => onModeChange('TABLE')}
            className={[
              'inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-[4px] px-[9px] font-sans text-[11px] transition-colors',
              mode === 'TABLE'
                ? 'bg-[#ff7a00] font-semibold text-[#090a0f]'
                : 'font-medium text-text-secondary hover:text-text-primary',
            ].join(' ')}
          >
            <ListOrdered className="h-[12px] w-[12px]" aria-hidden="true" />
            Bảng bài tập
          </button>
          <button
            type="button"
            aria-pressed={mode === 'RAW'}
            onClick={() => onModeChange('RAW')}
            className={[
              'inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-[4px] px-[9px] font-sans text-[11px] transition-colors',
              mode === 'RAW'
                ? 'bg-[#ff7a00] font-semibold text-[#090a0f]'
                : 'font-medium text-text-secondary hover:text-text-primary',
            ].join(' ')}
          >
            <FileText className="h-[12px] w-[12px]" aria-hidden="true" />
            Văn bản thuần
          </button>
        </div>
      </div>

      {mode === 'TABLE' ? (
        <div className="flex flex-col gap-[8px] rounded-[8px] border border-white/[0.08] bg-[#0b0d12]/70 p-[10px]">
          <div className="flex flex-col gap-[8px]">
            {steps.map((step, index) => {
              const canDelete = steps.length > 1 || isStepNonEmpty(step)
              return (
                <div
                  key={step.id}
                  className="flex flex-col gap-[8px] rounded-[6px] border border-white/[0.08] bg-[#12141b] p-[10px] transition-colors focus-within:border-[#ff7a00]/50"
                >
                  <div className="flex items-center gap-[8px]">
                    <span className="inline-flex h-[24px] min-w-[30px] shrink-0 items-center justify-center rounded-[4px] border border-[#ff7a00]/30 bg-[#ff7a00]/12 px-[6px] font-display text-[11px] font-bold tabular-nums text-[#ff7a00]">
                      B{index + 1}
                    </span>
                    <input
                      type="text"
                      value={step.name}
                      onChange={(e) => updateStepField(index, 'name', e.target.value)}
                      placeholder="Tên bài tập (VD: Khởi động xoay khớp, Squat...)"
                      aria-label={`Bước ${index + 1}: Tên bài tập`}
                      className="h-[34px] min-w-0 flex-1 rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[10px] font-sans text-[13px] font-medium text-text-primary placeholder:text-text-muted/65 focus:border-[#ff7a00] focus:outline-none"
                    />
                    <div className="flex shrink-0 items-center gap-[3px]">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveStep(index, -1)}
                        aria-label={`Di chuyển bước ${index + 1} lên`}
                        title="Di chuyển lên"
                        className="inline-flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[4px] border border-white/[0.08] bg-[#0b0d12] text-text-secondary transition-colors hover:border-white/[0.18] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowUp className="h-[13px] w-[13px]" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={index === steps.length - 1}
                        onClick={() => moveStep(index, 1)}
                        aria-label={`Di chuyển bước ${index + 1} xuống`}
                        title="Di chuyển xuống"
                        className="inline-flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[4px] border border-white/[0.08] bg-[#0b0d12] text-text-secondary transition-colors hover:border-white/[0.18] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowDown className="h-[13px] w-[13px]" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertStepBelow(index)}
                        aria-label={`Chèn bước bên dưới bước ${index + 1}`}
                        title="Chèn bước bên dưới"
                        className="inline-flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[4px] border border-white/[0.08] bg-[#0b0d12] text-text-secondary transition-colors hover:border-[#ff7a00]/60 hover:text-[#ff7a00]"
                      >
                        <Plus className="h-[13px] w-[13px]" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() => removeStep(index)}
                        aria-label={`Xóa bước ${index + 1}`}
                        title="Xóa bước"
                        className="inline-flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[4px] border border-white/[0.08] bg-[#0b0d12] text-text-secondary transition-colors hover:border-status-danger/60 hover:text-status-danger disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Trash2 className="h-[13px] w-[13px]" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-[8px] sm:grid-cols-3">
                    <label className="flex flex-col gap-[3px]">
                      <span className="font-sans text-[11px] text-text-muted">Số hiệp</span>
                      <input
                        type="text"
                        value={step.sets}
                        onChange={(e) => updateStepField(index, 'sets', e.target.value)}
                        placeholder="VD: 3 hiệp"
                        aria-label={`Bước ${index + 1}: Số hiệp`}
                        className="h-[32px] w-full rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[9px] font-sans text-[12px] text-text-primary placeholder:text-text-muted/55 focus:border-[#ff7a00] focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-[3px]">
                      <span className="font-sans text-[11px] text-text-muted">
                        Thời lượng / Số lần
                      </span>
                      <input
                        type="text"
                        value={step.durationOrReps}
                        onChange={(e) => updateStepField(index, 'durationOrReps', e.target.value)}
                        placeholder="VD: 12 lần hoặc 5 phút"
                        aria-label={`Bước ${index + 1}: Thời lượng / Số lần`}
                        className="h-[32px] w-full rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[9px] font-sans text-[12px] text-text-primary placeholder:text-text-muted/55 focus:border-[#ff7a00] focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-[3px]">
                      <span className="font-sans text-[11px] text-text-muted">Cường độ</span>
                      <Select
                        value={step.intensity}
                        onChange={(e) =>
                          updateStepField(index, 'intensity', e.target.value as ExerciseIntensity)
                        }
                        aria-label={`Bước ${index + 1}: Cường độ`}
                        className="h-[32px] w-full rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[9px] font-sans text-[12px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                      >
                        {INTENSITY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </Select>
                    </label>
                  </div>

                  <input
                    type="text"
                    value={step.note}
                    onChange={(e) => updateStepField(index, 'note', e.target.value)}
                    placeholder="Ghi chú kỹ thuật (tùy chọn): tư thế, nhịp thở, thời gian nghỉ..."
                    aria-label={`Bước ${index + 1}: Ghi chú kỹ thuật`}
                    className="h-[32px] w-full rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[9px] font-sans text-[12px] text-text-secondary placeholder:text-text-muted/55 focus:border-[#ff7a00] focus:text-text-primary focus:outline-none"
                  />
                </div>
              )
            })}
          </div>

          <button
            type="button"
            onClick={addStep}
            className="inline-flex h-[36px] w-full cursor-pointer items-center justify-center gap-[6px] rounded-[6px] border border-dashed border-white/[0.14] bg-[#12141b]/80 font-sans text-[12px] font-semibold text-[#ff7a00] transition-colors hover:border-[#ff7a00]/60 hover:bg-[#ff7a00]/[0.06]"
          >
            <Plus className="h-[14px] w-[14px]" aria-hidden="true" />
            Thêm bài tập
          </button>
        </div>
      ) : (
        <textarea
          id={rawInputId}
          rows={7}
          value={content}
          maxLength={CONTENT_MAX_LENGTH}
          onChange={(e) => onRawChange(e.target.value)}
          placeholder="Mô tả chi tiết bài tập, số hiệp, thời lượng, lưu ý kỹ thuật và hồi phục..."
          className="w-full rounded-[6px] border border-white/[0.08] bg-[#0b0d12] p-[12px] font-sans text-[13px] leading-[1.6] text-text-primary placeholder:text-text-muted/60 focus:border-[#ff7a00] focus:outline-none"
        />
      )}
    </div>
  )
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
  const [classesError, setClassesError] = useState<string | null>(null)
  const [classesReloadTick, setClassesReloadTick] = useState(0)
  const plansRequestRef = useRef(0)
  const latestRef = useRef<{ classId: string; classes: CoachClassOption[]; loaded: boolean }>({
    classId: '',
    classes: [],
    loaded: false,
  })
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId ?? '')
  const [plans, setPlans] = useState<CoachTrainingPlan[]>([])
  const [plansLoading, setPlansLoading] = useState(true)
  const [plansError, setPlansError] = useState<string | null>(null)
  const [scopeTab, setScopeTab] = useState<PlanScopeTab>('ALL')
  const [memberFilterId, setMemberFilterId] = useState('')
  const [deletingPlan, setDeletingPlan] = useState<CoachTrainingPlan | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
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
  const [createEditorMode, setCreateEditorMode] = useState<PlanEditorMode>('TABLE')
  const [createSteps, setCreateSteps] = useState<ExerciseStep[]>(() => [createEmptyStep()])
  const [createContentTouched, setCreateContentTouched] = useState(false)
  const [createEffectiveDate, setCreateEffectiveDate] = useState('')
  const [createEffectiveTo, setCreateEffectiveTo] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)

  // Edit modal state
  const [editingPlan, setEditingPlan] = useState<CoachTrainingPlan | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editContent, setEditContent] = useState('')
  const [editEditorMode, setEditEditorMode] = useState<PlanEditorMode>('TABLE')
  const [editSteps, setEditSteps] = useState<ExerciseStep[]>(() => [createEmptyStep()])
  const [editEffectiveDate, setEditEffectiveDate] = useState('')
  const [editEffectiveTo, setEditEffectiveTo] = useState('')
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
            setClassesError(null)
            setClassesLoaded(true)
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setCoachClasses([])
            setClassesError(
              err instanceof Error ? err.message : 'Không tải được danh sách lớp phụ trách.',
            )
            setClassesLoaded(true)
          }
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [session, classesReloadTick])

  // Always read the CURRENT selection: handlers created before a class switch must not reload the old class.
  useEffect(() => {
    latestRef.current = { classId: selectedClassId, classes: coachClasses, loaded: classesLoaded }
  })

  const loadPlans = useCallback(async (signal?: AbortSignal) => {
    const { classId, classes, loaded } = latestRef.current
    if (!loaded) return
    const token = plansRequestRef.current + 1
    plansRequestRef.current = token
    setPlansLoading(true)
    setPlansError(null)
    try {
      const ids = classId ? [classId] : classes.map((c) => c.id)
      // Strict: a failed class must surface as an error with retry, not as an empty list.
      const lists = await Promise.all(
        ids.map((id) => getClassTrainingPlansStrictApi(id, classes, signal)),
      )
      if (plansRequestRef.current !== token) return
      setPlans(lists.flat())
      setPlansLoading(false)
    } catch (err) {
      if (plansRequestRef.current !== token || signal?.aborted) return
      setPlans([])
      setPlansError(
        err instanceof Error ? err.message : 'Không tải được danh sách kế hoạch tập luyện.',
      )
      setPlansLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadPlans(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadPlans, selectedClassId, coachClasses, classesLoaded])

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

  const { hasPermission } = usePortalPermissionCheck()
  const isCoachUser = session?.user.role === USER_ROLE.Coach
  const canManagePlans = isCoachUser && hasPermission('plan.manage')
  const canUseAi = isCoachUser && hasPermission('ai.recommend')

  /** Mutations are Coach-only (manager is read-only) and blocked on finished/cancelled classes. */
  const canMutatePlan = useCallback(
    (plan: CoachTrainingPlan): boolean => {
      if (!canManagePlans) return false
      const cls = coachClasses.find((c) => c.id === plan.classId)
      if (!cls) return false
      return !READ_ONLY_CLASS_STATUSES.has((cls.status ?? '').toUpperCase())
    },
    [canManagePlans, coachClasses],
  )

  const classPlans = useMemo(
    () => sortedPlans.filter((p) => p.scope === AI_RECOMMENDATION_SCOPE.Class),
    [sortedPlans],
  )
  const memberPlansAll = useMemo(
    () => sortedPlans.filter((p) => p.scope === AI_RECOMMENDATION_SCOPE.Member),
    [sortedPlans],
  )
  const memberFilterOptions = useMemo(() => {
    const seen = new Map<string, string>()
    for (const p of memberPlansAll) {
      if (p.memberId) seen.set(p.memberId, p.memberName ?? `Học viên #${p.memberId}`)
    }
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi'))
  }, [memberPlansAll])
  const memberPlans = useMemo(
    () =>
      memberFilterId
        ? memberPlansAll.filter((p) => p.memberId === memberFilterId)
        : memberPlansAll,
    [memberFilterId, memberPlansAll],
  )
  // Counts come from the full unpaginated list returned per class (the API has no paging).
  const totalCount = classPlans.length + memberPlans.length

  const createClassObj = useMemo(
    () => coachClasses.find((c) => c.id === createClassId) ?? null,
    [coachClasses, createClassId],
  )

  const editClassObj = useMemo(
    () => (editingPlan ? coachClasses.find((c) => c.id === editingPlan.classId) ?? null : null),
    [coachClasses, editingPlan],
  )

  const switchEditorMode = (
    nextMode: PlanEditorMode,
    currentContent: string,
    currentSteps: ExerciseStep[],
    setMode: (mode: PlanEditorMode) => void,
    setSteps: (steps: ExerciseStep[]) => void,
  ) => {
    if (nextMode === 'RAW') {
      setMode('RAW')
      return
    }
    const trimmed = currentContent.trim()
    if (!trimmed) {
      setSteps(currentSteps.length > 0 ? currentSteps : [createEmptyStep()])
      setMode('TABLE')
      return
    }
    const parsed = parseContentToSteps(currentContent)
    if (parsed.length >= 1) {
      setSteps(parsed)
      setMode('TABLE')
      return
    }
    if (
      currentSteps.some(isStepNonEmpty) &&
      serializeStepsToContent(currentSteps) === trimmed
    ) {
      setMode('TABLE')
      return
    }
    const fallbackSteps = currentContent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => createEmptyStep({ name: line }))
    setSteps(fallbackSteps.length > 0 ? fallbackSteps : [createEmptyStep()])
    setMode('TABLE')
  }

  const openCreateModal = () => {
    const defaultClassId = selectedClassId || coachClasses[0]?.id || ''
    const cls = coachClasses.find((c) => c.id === defaultClassId)
    const defaultScope: 'CLASS' | 'MEMBER' = scopeTab === 'MEMBER' ? 'MEMBER' : 'CLASS'
    const initialContent = defaultScope === 'CLASS' ? (cls?.syllabus ?? '') : ''
    const editorInit = initEditorFromContent(initialContent, true)
    setCreateClassId(defaultClassId)
    setCreateScope(defaultScope)
    setCreateMemberId(
      (memberFilterId && cls?.members.some((m) => m.memberId === memberFilterId)
        ? memberFilterId
        : cls?.members[0]?.memberId) ?? '',
    )
    setCreateTitle('')
    setCreateContent(initialContent)
    setCreateEditorMode(editorInit.mode)
    setCreateSteps(editorInit.steps)
    setCreateContentTouched(false)
    setCreateEffectiveDate(clampDateToClass(todayIso(), cls))
    setCreateEffectiveTo(cls?.endDate?.slice(0, 10) ?? '')
    setCreateError(null)
    setCreateOpen(true)
  }

  const handleCreateClassChange = (nextClassId: string) => {
    setCreateClassId(nextClassId)
    const cls = coachClasses.find((c) => c.id === nextClassId)
    setCreateMemberId(cls?.members[0]?.memberId ?? '')
    if (!createContentTouched && createScope === 'CLASS') {
      const nextContent = cls?.syllabus ?? ''
      const editorInit = initEditorFromContent(nextContent, true)
      setCreateContent(nextContent)
      setCreateEditorMode(editorInit.mode)
      setCreateSteps(editorInit.steps)
    }
    setCreateEffectiveDate(clampDateToClass(todayIso(), cls))
    setCreateEffectiveTo(cls?.endDate?.slice(0, 10) ?? '')
  }

  const handleCreateStepsChange = (nextSteps: ExerciseStep[]) => {
    setCreateContentTouched(true)
    setCreateSteps(nextSteps)
    setCreateContent(serializeStepsToContent(nextSteps))
  }

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (isCreating) return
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
    if (createContent.length > CONTENT_MAX_LENGTH) {
      setCreateError('Nội dung kế hoạch không được vượt quá 10.000 ký tự.')
      return
    }
    const createRangeError = validateEffectiveRange({
      effectiveFrom: createEffectiveDate,
      effectiveTo: createEffectiveTo,
      classStart: createClassObj?.startDate,
      classEnd: createClassObj?.endDate,
    })
    if (createRangeError) {
      setCreateError(createRangeError)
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
        effectiveTo: createEffectiveTo,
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
    const editorInit = initEditorFromContent(plan.content, true)
    setEditingPlan(plan)
    setEditTitle(plan.title)
    setEditContent(plan.content)
    setEditEditorMode(editorInit.mode)
    setEditSteps(editorInit.steps)
    setEditEffectiveDate(plan.effectiveDate.slice(0, 10))
    // Keep the plan's stored end date; only fall back to the class end for legacy rows without one.
    setEditEffectiveTo((plan.effectiveTo ?? cls?.endDate ?? '').slice(0, 10))
    setEditError(null)
  }

  const handleEditStepsChange = (nextSteps: ExerciseStep[]) => {
    setEditSteps(nextSteps)
    setEditContent(serializeStepsToContent(nextSteps))
  }

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingPlan || isUpdating) return
    if (!editTitle.trim() || !editContent.trim()) {
      setEditError('Tiêu đề và nội dung kế hoạch không được để trống.')
      return
    }
    if (editContent.length > CONTENT_MAX_LENGTH) {
      setEditError('Nội dung kế hoạch không được vượt quá 10.000 ký tự.')
      return
    }
    const editRangeError = validateEffectiveRange({
      effectiveFrom: editEffectiveDate,
      effectiveTo: editEffectiveTo,
      classStart: editClassObj?.startDate,
      classEnd: editClassObj?.endDate,
    })
    if (editRangeError) {
      setEditError(editRangeError)
      return
    }

    setIsUpdating(true)
    setEditError(null)
    try {
      const updated = await updateTrainingPlanApi(editingPlan.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
        effectiveDate: editEffectiveDate,
        effectiveTo: editEffectiveTo,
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

  const handleDeleteConfirm = async () => {
    if (!deletingPlan || isDeleting) return
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await deleteTrainingPlanApi(deletingPlan.id)
      showToast({ variant: 'success', title: 'Đã xóa kế hoạch tập luyện' })
      const removedId = deletingPlan.id
      setDeletingPlan(null)
      setExpandedHistoryPlanId((cur) => (cur === removedId ? null : cur))
      await loadPlans()
    } catch (err) {
      const gone = err instanceof ApiError && err.status === 404
      if (gone) {
        setDeletingPlan(null)
        showToast({ variant: 'error', title: 'Kế hoạch đã được xóa trước đó' })
        await loadPlans()
      } else {
        setDeleteError(err instanceof Error ? err.message : 'Không thể xóa kế hoạch tập luyện.')
      }
    } finally {
      setIsDeleting(false)
    }
  }

  const toggleVersionContent = (key: string) => {
    setExpandedVersionKeys((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const renderPlanCard = (plan: CoachTrainingPlan) => {
    const isHighlighted = plan.id === highlightPlanId
    const isHistoryOpen = expandedHistoryPlanId === plan.id
    const loadedVersions = versionsByPlanId[plan.id]
    const versions = loadedVersions ?? plan.versions
    const isVersionsLoading = Boolean(loadingVersionsByPlanId[plan.id])
    const versionsError = versionErrorByPlanId[plan.id]
    return (
              <motion.article
                key={plan.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24 }}
                className={[
                  'flex flex-col gap-3.5 rounded-xl border bg-[#0e0e12]/90 p-5 backdrop-blur-md transition-colors',
                  isHighlighted
                    ? 'border-[#ff7a00]/70'
                    : 'border-white/[0.08] hover:border-white/[0.14]',
                ].join(' ')}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="inline-flex items-center rounded-md border border-[#ff7a00]/30 bg-[#ff7a00]/12 px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tabular-nums text-[#ff7a00]">
                        V{plan.versionNo}
                      </span>
                      <span aria-hidden="true" className="text-white/20">
                        ·
                      </span>
                      <span className="font-sans text-[12px] font-medium text-text-secondary">
                        {plan.className}
                      </span>
                      <span aria-hidden="true" className="text-white/20">
                        ·
                      </span>
                      <span className="font-sans text-[12px] text-text-muted">
                        {plan.scope === AI_RECOMMENDATION_SCOPE.Class
                          ? 'Cả lớp'
                          : `Học viên: ${plan.memberName ?? plan.memberId}`}
                      </span>
                      {isHighlighted && (
                        <>
                          <span aria-hidden="true" className="text-white/20">
                            ·
                          </span>
                          <StatusDot tone="success" label="CẬP NHẬT TỪ GỢI Ý AI" />
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-[18px] font-bold leading-snug tracking-[-0.01em] text-text-primary">
                      {plan.title}
                    </h2>
                    <p className="font-sans text-[12px] text-text-muted">
                      Hiệu lực:{' '}
                      <strong className="whitespace-nowrap font-medium tabular-nums text-text-secondary">
                        {formatEffectiveRange(plan.effectiveDate, plan.effectiveTo)}
                      </strong>{' '}
                      · Cập nhật{' '}
                      <span className="whitespace-nowrap tabular-nums">
                        {formatDateTimeVn(plan.updatedAt)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {canMutatePlan(plan) && (
                      <Button
                        type="button"
                        variant="primary"
                        className="rounded-lg px-3 py-2 text-[11px]"
                        onClick={() => openEditModal(plan)}
                      >
                        CHỈNH SỬA (TẠO v{plan.versionNo + 1})
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      className="rounded-lg border-white/[0.1] bg-white/[0.03] px-3 py-2 text-[11px] hover:border-white/[0.2] hover:bg-white/[0.06]"
                      onClick={() =>
                        setExpandedHistoryPlanId(isHistoryOpen ? null : plan.id)
                      }
                    >
                      {isHistoryOpen
                        ? `ẨN LỊCH SỬ (${versions.length})`
                        : 'LỊCH SỬ PHIÊN BẢN'}
                    </Button>
                    {canUseAi && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="rounded-lg border-white/[0.1] bg-white/[0.03] px-3 py-2 text-[11px] hover:border-white/[0.2] hover:bg-white/[0.06]"
                        onClick={() =>
                          onNavigate(ROUTES.COACH.AI_RECOMMENDATIONS, { classId: plan.classId })
                        }
                      >
                        GỢI Ý AI THÊM
                      </Button>
                    )}
                    {canMutatePlan(plan) && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="rounded-lg border-status-danger/40 bg-transparent px-3 py-2 text-[11px] text-status-danger hover:border-status-danger hover:bg-status-danger/10"
                        onClick={() => {
                          setDeleteError(null)
                          setDeletingPlan(plan)
                        }}
                      >
                        XÓA
                      </Button>
                    )}
                  </div>
                </div>

                <TrainingPlanContentView content={plan.content} />

                {isHistoryOpen && (
                  <div className="flex flex-col gap-2.5 border-t border-white/[0.07] pt-3.5">
                    <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.04em] text-text-secondary">
                      Lịch sử các phiên bản
                    </h3>
                    {isVersionsLoading ? (
                      <ListRowsSkeleton rows={3} label="Đang tải lịch sử phiên bản..." />
                    ) : versionsError ? (
                      <p className="font-sans text-[12px] text-status-danger">{versionsError}</p>
                    ) : versions.length === 0 ? (
                      <p className="font-sans text-[12px] text-text-muted">
                        Chưa có bản ghi lịch sử phiên bản cho kế hoạch này.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {versions.map((ver) => {
                          const verKey = `${plan.id}-v${ver.versionNo}`
                          const isContentOpen = Boolean(expandedVersionKeys[verKey])
                          return (
                            <div
                              key={verKey}
                              className="flex flex-col gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="whitespace-nowrap font-display text-[13px] font-bold text-[#ff7a00]">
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
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <span className="whitespace-nowrap font-sans text-[11px] tabular-nums text-text-muted">
                                    Hiệu lực {formatEffectiveRange(ver.effectiveDate, ver.effectiveTo)} ·{' '}
                                    {formatDateTimeVn(ver.createdAt)}
                                  </span>
                                  {ver.content && (
                                    <button
                                      type="button"
                                      onClick={() => toggleVersionContent(verKey)}
                                      className="cursor-pointer whitespace-nowrap font-sans text-[11px] font-semibold text-[#ff7a00] hover:underline"
                                    >
                                      {isContentOpen ? 'Ẩn nội dung' : 'Xem nội dung'}
                                    </button>
                                  )}
                                </div>
                              </div>
                              {isContentOpen && ver.content && (
                                <TrainingPlanContentView content={ver.content} compact />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </motion.article>
    )
  }

  return (
    <CoachPortalLayout
      activeNav="plans"
      title="Kế Hoạch Tập"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <div className="flex flex-wrap items-center gap-2">
          {canManagePlans && (
            <Button
              type="button"
              variant="primary"
              disabled={coachClasses.length === 0}
              onClick={openCreateModal}
            >
              + TẠO KẾ HOẠCH MỚI
            </Button>
          )}
          {canUseAi && (
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                onNavigate(ROUTES.COACH.AI_RECOMMENDATIONS, {
                  classId: selectedClassId || coachClasses[0]?.id || '',
                })
              }
            >
              GỢI Ý BÀI TẬP AI
            </Button>
          )}
        </div>
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-sans text-[12px] font-medium text-text-secondary">
            Lọc theo lớp:
          </span>
          <Select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value)
              // The member filter belongs to the previous class's members.
              setMemberFilterId('')
            }}
            className="h-[38px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
          >
            <option value="">Tất cả lớp phụ trách ({coachClasses.length})</option>
            {coachClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </Select>
        </div>
        <span className="font-sans text-[12px] text-text-muted">
          Tổng số kế hoạch:{' '}
          <strong className="font-display text-[14px] tabular-nums text-text-primary">
            {totalCount}
          </strong>
        </span>
      </div>

      {classesError && (
        <div
          role="alert"
          className="mb-5 flex flex-col items-start gap-3 rounded-xl border border-status-danger/50 bg-[#0e0e12]/90 p-5 backdrop-blur-md"
        >
          <p className="font-sans text-[14px] text-text-primary">{classesError}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setClassesError(null)
              setClassesLoaded(false)
              setClassesReloadTick((t) => t + 1)
            }}
          >
            THỬ LẠI
          </Button>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Lọc theo phạm vi kế hoạch"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] p-1"
        >
          {(
            [
              ['ALL', `Tất cả (${totalCount})`],
              ['CLASS', `Cả lớp (${classPlans.length})`],
              ['MEMBER', `Cá nhân (${memberPlans.length})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={scopeTab === value}
              onClick={() => setScopeTab(value)}
              className={[
                'inline-flex min-h-[34px] cursor-pointer items-center whitespace-nowrap rounded-md px-3.5 font-sans text-[12px] font-semibold tabular-nums transition-colors',
                scopeTab === value
                  ? 'bg-[#ff7a00] text-[#090a0f]'
                  : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>
        {scopeTab !== 'CLASS' && memberFilterOptions.length > 0 && (
          <label className="flex items-center gap-2">
            <span className="font-sans text-[12px] font-medium text-text-secondary">
              Học viên:
            </span>
            <Select
              value={memberFilterId}
              onChange={(e) => setMemberFilterId(e.target.value)}
              aria-label="Lọc kế hoạch cá nhân theo học viên"
              className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
            >
              <option value="">Tất cả học viên</option>
              {memberFilterOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>

      {plansLoading ? (
        <CardGridSkeleton count={2} columns={2} label="Đang tải kế hoạch tập luyện..." />
      ) : plansError ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-status-danger/50 bg-[#0e0e12]/90 p-5 backdrop-blur-md"
        >
          <p className="font-sans text-[14px] text-text-primary">{plansError}</p>
          <Button type="button" variant="secondary" onClick={() => void loadPlans()}>
            THỬ LẠI
          </Button>
        </div>
      ) : totalCount === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-white/[0.12] bg-[#0e0e12]/90 p-8 text-center backdrop-blur-md">
          <p className="font-sans text-[14px] text-text-muted">
            {memberFilterId || scopeTab !== 'ALL'
              ? 'Chưa có kế hoạch nào khớp bộ lọc hiện tại.'
              : 'Chưa có kế hoạch tập luyện nào cho lớp này.'}
          </p>
          {(memberFilterId || scopeTab !== 'ALL') && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setMemberFilterId('')
                setScopeTab('ALL')
              }}
            >
              XÓA BỘ LỌC
            </Button>
          )}
          {canManagePlans && coachClasses.length > 0 && (
            <Button type="button" variant="primary" onClick={openCreateModal}>
              + TẠO KẾ HOẠCH ĐẦU TIÊN
            </Button>
          )}
        </div>
      ) : (
        <motion.div
          key={scopeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col gap-7"
        >
          {scopeTab !== 'MEMBER' && (
            <section aria-labelledby="plans-class-heading" className="flex flex-col gap-4">
              <h2
                id="plans-class-heading"
                className="font-display text-[16px] font-bold tracking-[-0.01em] text-text-secondary"
              >
                Kế hoạch chung của lớp ({classPlans.length})
              </h2>
              {classPlans.length === 0 ? (
                <p className="font-sans text-[13px] text-text-muted">
                  Chưa có kế hoạch chung cho lớp.
                </p>
              ) : (
                classPlans.map(renderPlanCard)
              )}
            </section>
          )}
          {scopeTab !== 'CLASS' && (
            <section aria-labelledby="plans-member-heading" className="flex flex-col gap-4">
              <h2
                id="plans-member-heading"
                className="font-display text-[16px] font-bold tracking-[-0.01em] text-text-secondary"
              >
                Kế hoạch riêng theo học viên ({memberPlans.length})
              </h2>
              {memberPlans.length === 0 ? (
                <p className="font-sans text-[13px] text-text-muted">
                  Chưa có kế hoạch riêng cho học viên nào.
                </p>
              ) : (
                memberPlans.map(renderPlanCard)
              )}
            </section>
          )}
        </motion.div>
      )}

      <ConfirmDestructiveModal
        open={deletingPlan !== null}
        title="Xóa kế hoạch tập luyện"
        description={
          deletingPlan
            ? `Kế hoạch "${deletingPlan.title}" sẽ bị gỡ khỏi lớp ${deletingPlan.className}${
                deletingPlan.scope === AI_RECOMMENDATION_SCOPE.Member
                  ? ` và khỏi học viên ${deletingPlan.memberName ?? ''}`
                  : ' và học viên không còn thấy kế hoạch này'
              }. Hành động này không thể hoàn tác từ giao diện.`
            : ''
        }
        warningNote={deleteError ?? undefined}
        confirmLabel={isDeleting ? 'ĐANG XÓA...' : 'XÓA KẾ HOẠCH'}
        cancelLabel="GIỮ LẠI"
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => {
          if (!isDeleting) setDeletingPlan(null)
        }}
      />

      {/* Create Training Plan Modal */}
      {createOpen && (
        <ManagementDialog
          title="Tạo kế hoạch tập luyện mới"
          onClose={() => {
            if (!isCreating) setCreateOpen(false)
          }}
        >
          <form
            onSubmit={(e) => {
              void handleCreateSubmit(e)
            }}
            className="flex flex-col gap-[14px]"
          >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Lớp học *
                  </span>
                  <Select
                    value={createClassId}
                    onChange={(e) => handleCreateClassChange(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                  >
                    {coachClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Phạm vi áp dụng *
                  </span>
                  <Select
                    value={createScope}
                    onChange={(e) => setCreateScope(e.target.value as 'CLASS' | 'MEMBER')}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                  >
                    <option value="CLASS">Cả lớp (CLASS)</option>
                    <option value="MEMBER">Cá nhân học viên (MEMBER)</option>
                  </Select>
                </label>
              </div>

              {createScope === 'MEMBER' && (
                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Học viên áp dụng *
                  </span>
                  <Select
                    value={createMemberId}
                    onChange={(e) => setCreateMemberId(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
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
                  </Select>
                </label>
              )}

              {createScope === 'MEMBER' &&
                (() => {
                  const member = createClassObj?.members.find((m) => m.memberId === createMemberId)
                  if (!member) return null
                  return (
                    <div
                      data-testid="plan-member-context"
                      className="flex flex-col gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12]/80 p-3 font-sans text-[13px] text-text-secondary"
                    >
                      <p>
                        Mục tiêu tập luyện:{' '}
                        <strong className="text-text-primary">{member.goal}</strong>
                      </p>
                      <p>
                        Chấn thương / lưu ý:{' '}
                        <strong className="text-text-primary">
                          {member.injuryNote ?? 'Không ghi nhận'}
                        </strong>
                      </p>
                    </div>
                  )
                })()}

              <label className="flex flex-col gap-1">
                <span className="font-sans text-[12px] font-semibold text-text-secondary">
                  Tiêu đề giáo án * ({createTitle.length}/{TITLE_MAX_LENGTH})
                </span>
                <input
                  type="text"
                  value={createTitle}
                  maxLength={TITLE_MAX_LENGTH}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder="Ví dụ: Giáo án tuần 3-4: Nâng sức bền và kỹ thuật thở"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Ngày hiệu lực *
                  </span>
                  <DatePicker
                    value={createEffectiveDate}
                    min={createClassObj?.startDate?.slice(0, 10)}
                    max={createClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setCreateEffectiveDate(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Hiệu lực đến ngày *
                  </span>
                  <DatePicker
                    value={createEffectiveTo}
                    required
                    min={createEffectiveDate || createClassObj?.startDate?.slice(0, 10)}
                    max={createClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setCreateEffectiveTo(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                  />
                </label>
              </div>

              <TrainingPlanContentEditor
                idPrefix="create-plan"
                content={createContent}
                mode={createEditorMode}
                steps={createSteps}
                onModeChange={(nextMode) =>
                  switchEditorMode(
                    nextMode,
                    createContent,
                    createSteps,
                    setCreateEditorMode,
                    setCreateSteps,
                  )
                }
                onStepsChange={handleCreateStepsChange}
                onRawChange={(nextContent) => {
                  setCreateContentTouched(true)
                  setCreateContent(nextContent)
                }}
              />

              {createError && <p className="font-sans text-[12px] text-status-danger">{createError}</p>}

              <div className="flex items-center justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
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
        </ManagementDialog>
      )}

      {/* Edit Training Plan Modal (creates next version snapshot) */}
      {editingPlan && (
        <ManagementDialog
          title="Chỉnh sửa kế hoạch tập luyện"
          onClose={() => {
            if (!isUpdating) setEditingPlan(null)
          }}
        >
          <form
            onSubmit={(e) => {
              void handleEditSubmit(e)
            }}
            className="flex flex-col gap-3.5"
          >
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.05em] text-[#ff7a00]">
              CẬP NHẬT PHIÊN BẢN v{editingPlan.versionNo} → v{editingPlan.versionNo + 1}
            </p>
              <label className="flex flex-col gap-1">
                <span className="font-sans text-[12px] font-semibold text-text-secondary">
                  Tiêu đề giáo án * ({editTitle.length}/{TITLE_MAX_LENGTH})
                </span>
                <input
                  type="text"
                  value={editTitle}
                  maxLength={TITLE_MAX_LENGTH}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Ngày hiệu lực *
                  </span>
                  <DatePicker
                    value={editEffectiveDate}
                    min={editClassObj?.startDate?.slice(0, 10)}
                    max={editClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setEditEffectiveDate(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Hiệu lực đến ngày *
                  </span>
                  <DatePicker
                    value={editEffectiveTo}
                    required
                    min={editEffectiveDate || editClassObj?.startDate?.slice(0, 10)}
                    max={editClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setEditEffectiveTo(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-[#ff7a00] focus:outline-none"
                  />
                </label>
              </div>

              <TrainingPlanContentEditor
                idPrefix="edit-plan"
                content={editContent}
                mode={editEditorMode}
                steps={editSteps}
                onModeChange={(nextMode) =>
                  switchEditorMode(
                    nextMode,
                    editContent,
                    editSteps,
                    setEditEditorMode,
                    setEditSteps,
                  )
                }
                onStepsChange={handleEditStepsChange}
                onRawChange={(nextContent) => setEditContent(nextContent)}
              />

              {editError && <p className="font-sans text-[12px] text-status-danger">{editError}</p>}

              <div className="flex items-center justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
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
        </ManagementDialog>
      )}
    </CoachPortalLayout>
  )
}
