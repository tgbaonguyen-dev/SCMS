import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CalendarRange,
  Eye,
  FileText,
  History,
  ListOrdered,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Users,
} from 'lucide-react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot } from '@/components/domain/StatusDot'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { ManagementTable, ManagementTableState, TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { PaginatedRows, type RowSort } from '@/components/management/PaginatedRows'
import { filterTab } from '@/components/ui/PortalFilters'
import { Button } from '@/components/ui/Button'
import { ListRowsSkeleton } from '@/components/ui/Skeleton'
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
import { summarizePlanContent } from '@/features/training/components/planContentParser'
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

const PLAN_COLUMNS = ['Kế hoạch', 'Lớp', 'Phạm vi', 'Bắt đầu hiệu lực', 'Kết thúc hiệu lực', 'Phiên bản', 'Cập nhật', { label: 'Thao tác', align: 'right' as const }]
// The default keeps the loaded order: the AI-updated plan first, then the latest update.
const PLAN_SORTS: RowSort<CoachTrainingPlan>[] = [
  { key: 'default', label: 'Cập nhật mới nhất', compare: () => 0 },
  { key: 'oldest', label: 'Cập nhật cũ nhất', compare: (a, b) => a.updatedAt.localeCompare(b.updatedAt) },
  { key: 'title', label: 'Tên kế hoạch A → Z', compare: (a, b) => a.title.localeCompare(b.title, 'vi') },
  { key: 'class', label: 'Lớp A → Z', compare: (a, b) => a.className.localeCompare(b.className, 'vi') },
  { key: 'effective', label: 'Hiệu lực: mới nhất trước', compare: (a, b) => b.effectiveDate.localeCompare(a.effectiveDate) },
]

const TITLE_MAX_LENGTH = 150
const CONTENT_MAX_LENGTH = 10000
/** Backend rejects plan changes for these class statuses (EnsureClassAllowsPlanChanges). */
const READ_ONLY_CLASS_STATUSES = new Set(['FINISHED', 'CANCELLED'])

function formatEffectiveRange(from: string, to?: string): string {
  return to ? `${formatDateVn(from)} – ${formatDateVn(to)}` : `từ ${formatDateVn(from)}`
}

/** Whether a plan is live today, not yet started or already over. */
function EffectiveState({ from, to }: { from: string, to?: string }) {
  const today = todayIso()
  if (to && to.slice(0, 10) < today) return <StatusDot tone="muted" label="Đã hết hạn" />
  if (from.slice(0, 10) > today) return <StatusDot tone="info" label="Sắp áp dụng" />
  return <StatusDot tone="success" label="Đang áp dụng" />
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
          Nội dung kế hoạch tập luyện <span className="text-brand-orange">*</span>{' '}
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
              'inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-[4px] px-[9px] font-sans text-xs transition-colors',
              mode === 'TABLE'
                ? 'bg-brand-orange font-semibold text-text-inverse'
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
              'inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-[4px] px-[9px] font-sans text-xs transition-colors',
              mode === 'RAW'
                ? 'bg-brand-orange font-semibold text-text-inverse'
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
                  className="flex flex-col gap-[8px] rounded-[6px] border border-white/[0.08] bg-[#12141b] p-[10px] transition-colors focus-within:border-brand-orange/50"
                >
                  <div className="flex items-center gap-[8px]">
                    <span className="inline-flex h-[24px] min-w-[30px] shrink-0 items-center justify-center rounded-[4px] border border-brand-orange/30 bg-brand-orange/12 px-[6px] font-sans text-xs font-bold tabular-nums text-brand-orange">
                      B{index + 1}
                    </span>
                    <input
                      type="text"
                      value={step.name}
                      onChange={(e) => updateStepField(index, 'name', e.target.value)}
                      placeholder="Tên bài tập (VD: Khởi động xoay khớp, Squat...)"
                      aria-label={`Bước ${index + 1}: Tên bài tập`}
                      className="h-[34px] min-w-0 flex-1 rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[10px] font-sans text-[13px] font-medium text-text-primary placeholder:text-text-muted/65 focus:border-brand-orange focus:outline-none"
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
                        className="inline-flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[4px] border border-white/[0.08] bg-[#0b0d12] text-text-secondary transition-colors hover:border-brand-orange/60 hover:text-brand-orange"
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
                      <span className="font-sans text-xs text-text-muted">Số hiệp</span>
                      <input
                        type="text"
                        value={step.sets}
                        onChange={(e) => updateStepField(index, 'sets', e.target.value)}
                        placeholder="VD: 3 hiệp"
                        aria-label={`Bước ${index + 1}: Số hiệp`}
                        className="h-[32px] w-full rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[9px] font-sans text-[12px] text-text-primary placeholder:text-text-muted/55 focus:border-brand-orange focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-[3px]">
                      <span className="font-sans text-xs text-text-muted">
                        Thời lượng / Số lần
                      </span>
                      <input
                        type="text"
                        value={step.durationOrReps}
                        onChange={(e) => updateStepField(index, 'durationOrReps', e.target.value)}
                        placeholder="VD: 12 lần hoặc 5 phút"
                        aria-label={`Bước ${index + 1}: Thời lượng / Số lần`}
                        className="h-[32px] w-full rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[9px] font-sans text-[12px] text-text-primary placeholder:text-text-muted/55 focus:border-brand-orange focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-[3px]">
                      <span className="font-sans text-xs text-text-muted">Cường độ</span>
                      <Select
                        value={step.intensity}
                        onChange={(e) =>
                          updateStepField(index, 'intensity', e.target.value as ExerciseIntensity)
                        }
                        aria-label={`Bước ${index + 1}: Cường độ`}
                        className="h-[32px] w-full rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[9px] font-sans text-[12px] text-text-primary focus:border-brand-orange focus:outline-none"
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
                    className="h-[32px] w-full rounded-[4px] border border-white/[0.08] bg-[#0b0d12] px-[9px] font-sans text-[12px] text-text-secondary placeholder:text-text-muted/55 focus:border-brand-orange focus:text-text-primary focus:outline-none"
                  />
                </div>
              )
            })}
          </div>

          <button
            type="button"
            onClick={addStep}
            className="inline-flex h-[36px] w-full cursor-pointer items-center justify-center gap-[6px] rounded-[6px] border border-dashed border-white/[0.14] bg-[#12141b]/80 font-sans text-[12px] font-semibold text-brand-orange transition-colors hover:border-brand-orange/60 hover:bg-brand-orange/[0.06]"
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
          className="w-full rounded-[6px] border border-white/[0.08] bg-[#0b0d12] p-[12px] font-sans text-[13px] leading-[1.6] text-text-primary placeholder:text-text-muted/60 focus:border-brand-orange focus:outline-none"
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
  const [viewingVersionNo, setViewingVersionNo] = useState<number | null>(null)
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
  // The API returns every plan of a class unpaged, so search, sort and paging run on this list.
  const visiblePlans = useMemo(
    () => sortedPlans.filter((plan) =>
      plan.scope === AI_RECOMMENDATION_SCOPE.Class
        ? scopeTab !== 'MEMBER'
        : scopeTab !== 'CLASS' && (!memberFilterId || plan.memberId === memberFilterId)),
    [memberFilterId, scopeTab, sortedPlans],
  )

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

  const resetPlanTarget = (content: string) => {
    if ((createTitle.trim() || createContentTouched) &&
        !window.confirm('Đổi đối tượng sẽ xóa bản nháp hiện tại. Tiếp tục?')) return false
    const editor = initEditorFromContent(content, true)
    setCreateTitle('')
    setCreateContent(content)
    setCreateEditorMode(editor.mode)
    setCreateSteps(editor.steps)
    setCreateContentTouched(false)
    return true
  }

  const handleCreateClassChange = (nextClassId: string) => {
    const cls = coachClasses.find((c) => c.id === nextClassId)
    if (!resetPlanTarget(createScope === 'CLASS' ? cls?.syllabus ?? '' : '')) return
    setCreateClassId(nextClassId)
    setCreateMemberId(cls?.members[0]?.memberId ?? '')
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

  const renderPlanRow = (plan: CoachTrainingPlan) => {
    const isHighlighted = plan.id === highlightPlanId
    const mutable = canMutatePlan(plan)
    return (
      <tr key={plan.id} className={managementRow} aria-current={isHighlighted ? 'true' : undefined}>
        <td className={managementCell}>
          <div className="flex max-w-[340px] flex-wrap items-center gap-x-3 gap-y-1">
            <span className="break-words font-semibold text-text-primary">{plan.title}</span>
            {isHighlighted && <StatusDot tone="success" textClassName="text-text-secondary" label="Cập nhật từ gợi ý AI" />}
          </div>
        </td>
        <td className={`${managementCell} max-w-56 break-words`}>{plan.className}</td>
        <td className={managementCell}>
          {plan.scope === AI_RECOMMENDATION_SCOPE.Class ? 'Cả lớp' : `Học viên: ${plan.memberName ?? plan.memberId}`}
        </td>
        <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(plan.effectiveDate)}</td>
        <td className={`${managementCell} whitespace-nowrap tabular-nums`}>
          {plan.effectiveTo ? formatDateVn(plan.effectiveTo) : 'Hết lớp'}
        </td>
        <td className={`${managementCell} whitespace-nowrap tabular-nums`}>v{plan.versionNo}</td>
        <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateTimeVn(plan.updatedAt)}</td>
        <td className={`${managementCell} text-right`}>
          <TableActionGroup>
            <TableIconAction label={`Chi tiết kế hoạch ${plan.title}`}
              icon={<Eye className="h-4 w-4" aria-hidden="true" />}
              onClick={() => { setViewingVersionNo(null); setExpandedHistoryPlanId(plan.id) }} />
            {mutable && (
              <TableIconAction label={`Chỉnh sửa kế hoạch ${plan.title} (v${plan.versionNo + 1})`}
                icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                onClick={() => openEditModal(plan)} />
            )}
            {canUseAi && (
              <TableIconAction label={`Gợi ý AI thêm cho ${plan.className}`}
                icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                onClick={() => onNavigate(ROUTES.COACH.AI_RECOMMENDATIONS, { classId: plan.classId })} />
            )}
            {mutable && (
              <TableIconAction label={`Xóa kế hoạch ${plan.title}`} tone="danger"
                icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                onClick={() => {
                  setDeleteError(null)
                  setDeletingPlan(plan)
                }} />
            )}
          </TableActionGroup>
        </td>
      </tr>
    )
  }

  const detailPlan = plans.find((plan) => plan.id === expandedHistoryPlanId)
  const closeDetail = () => {
    setExpandedHistoryPlanId(null)
    setViewingVersionNo(null)
  }
  const renderPlanDetail = (plan: CoachTrainingPlan) => {
    const loadedVersions = versionsByPlanId[plan.id]
    const versions = loadedVersions ?? plan.versions
    const isVersionsLoading = Boolean(loadingVersionsByPlanId[plan.id])
    const versionsError = versionErrorByPlanId[plan.id]
    const viewedOld = viewingVersionNo !== null && viewingVersionNo !== plan.versionNo
      ? versions.find((ver) => ver.versionNo === viewingVersionNo)
      : undefined
    const shown = viewedOld
      ? {
          versionNo: viewedOld.versionNo,
          title: viewedOld.title,
          content: viewedOld.content,
          effectiveDate: viewedOld.effectiveDate,
          effectiveTo: viewedOld.effectiveTo,
          updatedAt: viewedOld.createdAt,
        }
      : plan
    const viewedVersion = versions.find((ver) => ver.versionNo === shown.versionNo)
    const summary = summarizePlanContent(shown.content)
    const scopeLabel = plan.scope === AI_RECOMMENDATION_SCOPE.Class ? 'Cả lớp' : (plan.memberName ?? plan.memberId)
    return (
      <ManagementDialog size="wide" title={shown.title} onClose={closeDetail}
        footer={(
          <div className="flex flex-wrap items-center justify-end gap-2">
            {viewedOld ? (
              <Button type="button" variant="primary" onClick={() => setViewingVersionNo(null)}>
                Quay lại bản hiện tại (v{plan.versionNo})
              </Button>
            ) : canMutatePlan(plan) && (
              <Button type="button" variant="primary" onClick={() => { closeDetail(); openEditModal(plan) }}>
                Chỉnh sửa (v{plan.versionNo + 1})
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={closeDetail}>Đóng</Button>
          </div>
        )}>
        <div className="flex flex-col gap-5">
          {/* Version switcher: every saved version is one pill, so history needs no separate list. */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {isVersionsLoading ? (
              <ListRowsSkeleton rows={1} label="Đang tải lịch sử phiên bản..." />
            ) : (
              <div role="group" aria-label="Phiên bản kế hoạch" className="flex flex-wrap items-center gap-1.5">
                {(versions.length > 0 ? versions : [{ versionNo: plan.versionNo, content: plan.content }]).map((ver) => {
                  const isCurrent = ver.versionNo === plan.versionNo
                  const isSelected = ver.versionNo === shown.versionNo
                  return (
                    <button key={`${plan.id}-v${ver.versionNo}`} type="button"
                      aria-pressed={isSelected}
                      aria-label={`Xem nội dung phiên bản v${ver.versionNo}`}
                      disabled={!ver.content}
                      onClick={() => setViewingVersionNo(isCurrent ? null : ver.versionNo)}
                      className={[
                        'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                        isSelected
                          ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                          : 'border-border-default bg-bg-card text-text-secondary hover:border-border-strong hover:text-text-primary',
                      ].join(' ')}>
                      v{ver.versionNo}
                      {isCurrent && <span className="font-medium text-status-success">Hiện tại</span>}
                    </button>
                  )
                })}
              </div>
            )}
            {viewedOld && <StatusDot tone="warning" textClassName="text-text-secondary" label="Phiên bản cũ, chỉ để xem" />}
          </div>
          {versionsError && <p role="alert" className="text-sm text-status-danger">{versionsError}</p>}

          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-xl border border-border-default bg-bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Lớp', icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />, value: plan.className },
              { label: 'Áp dụng cho', icon: <Target className="h-3.5 w-3.5" aria-hidden="true" />, value: scopeLabel },
              {
                label: 'Hiệu lực', icon: <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />,
                value: (
                  <span className="flex flex-col gap-1">
                    <span>{formatEffectiveRange(shown.effectiveDate, shown.effectiveTo)}</span>
                    {!viewedOld && <EffectiveState from={shown.effectiveDate} to={shown.effectiveTo} />}
                  </span>
                ),
              },
              { label: viewedOld ? 'Lưu lúc' : 'Cập nhật lần cuối', icon: <History className="h-3.5 w-3.5" aria-hidden="true" />, value: formatDateTimeVn(shown.updatedAt) },
            ].map((item) => (
              <div key={item.label} className="min-w-0">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-text-muted">{item.icon}{item.label}</dt>
                <dd className="mt-1 break-words text-sm font-semibold tabular-nums text-text-primary">{item.value}</dd>
              </div>
            ))}
          </dl>

          {viewedVersion?.changeNote && !viewedVersion.changeNote.includes(formatEffectiveRange(viewedVersion.effectiveDate, viewedVersion.effectiveTo)) && (
            <p className="rounded-lg border border-border-default bg-bg-elevated px-3.5 py-2.5 text-sm text-text-secondary">
              <span className="font-semibold text-text-primary">Ghi chú thay đổi: </span>{viewedVersion.changeNote}
            </p>
          )}

          <section className="flex flex-col gap-3" aria-label="Nội dung kế hoạch">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-text-primary">Nội dung buổi tập</h3>
              <p className="text-xs text-text-muted">
                {summary.exerciseCount} bài tập{summary.fullyTimed && summary.totalMinutes ? ` · tổng ${summary.totalMinutes} phút` : ''}
              </p>
            </div>
            <TrainingPlanContentView content={shown.content} timeline />
          </section>
        </div>
      </ManagementDialog>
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
              data-testid="create-training-plan"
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
      {classesError && (
        <div role="alert" className="mb-4 flex flex-col items-start gap-3 rounded-xl border border-status-danger/50 bg-[#0e0e12]/90 p-5 backdrop-blur-md">
          <p className="text-sm text-text-primary">{classesError}</p>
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

      <PaginatedRows rows={visiblePlans} resetKey={`${selectedClassId}|${scopeTab}|${memberFilterId}`} sorts={PLAN_SORTS}
        searchLabel="Tìm kế hoạch" searchPlaceholder="Tìm theo tên kế hoạch, lớp, học viên…"
        toolbarFrame
        extraFiltered={Boolean(selectedClassId || scopeTab !== 'ALL' || memberFilterId)}
        onClear={() => { setSelectedClassId(''); setScopeTab('ALL'); setMemberFilterId('') }}
        toolbarExtra={(
          <>
            <ToolbarField label="Lớp học">
              <Select aria-label="Lọc kế hoạch theo lớp" value={selectedClassId} className={managementControl}
                onChange={(e) => {
                  setSelectedClassId(e.target.value)
                  // The member filter belongs to the previous class's members.
                  setMemberFilterId('')
                }}>
                <option value="">Tất cả lớp phụ trách ({coachClasses.length})</option>
                {coachClasses.map((cls) => <option key={cls.id} value={cls.id}>{cls.name}</option>)}
              </Select>
            </ToolbarField>
            <ToolbarField label="Phạm vi">
              <div role="tablist" aria-label="Lọc theo phạm vi kế hoạch" className="flex flex-wrap gap-2">
                {(
                  [
                    ['ALL', `Tất cả (${classPlans.length + memberPlans.length})`],
                    ['CLASS', `Cả lớp (${classPlans.length})`],
                    ['MEMBER', `Cá nhân (${memberPlans.length})`],
                  ] as const
                ).map(([value, label]) => (
                  <button key={value} type="button" role="tab" data-testid={`plan-scope-${value}`}
                    aria-selected={scopeTab === value} onClick={() => setScopeTab(value)}
                    className={`${filterTab} grow tabular-nums`}>
                    {label}
                  </button>
                ))}
              </div>
            </ToolbarField>
            {scopeTab !== 'CLASS' && memberFilterOptions.length > 0 && (
              <ToolbarField label="Học viên">
                <Select value={memberFilterId} onChange={(e) => setMemberFilterId(e.target.value)}
                  aria-label="Lọc kế hoạch cá nhân theo học viên" className={managementControl}>
                  <option value="">Tất cả học viên</option>
                  {memberFilterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </Select>
              </ToolbarField>
            )}
          </>
        )}
        searchText={(plan) => `${plan.title} ${plan.className} ${plan.memberName ?? ''}`}>
        {(visible, pagination) => (
          <ManagementTable label="Danh sách kế hoạch tập luyện" headers={PLAN_COLUMNS}
            busy={plansLoading} footer={pagination}>
            {visible.length ? visible.map(renderPlanRow) : (
              <ManagementTableState columns={PLAN_COLUMNS.length}
                resource={plansLoading ? { status: 'loading' } : plansError ? { status: 'error', message: plansError } : { status: 'ready', data: [] }}
                unavailable="Danh sách kế hoạch chưa khả dụng." onRetry={() => void loadPlans()}
                empty={plans.length || memberFilterId || scopeTab !== 'ALL'
                  ? 'Chưa có kế hoạch nào khớp bộ lọc hiện tại.'
                  : 'Chưa có kế hoạch tập luyện nào cho lớp này.'}
                onClear={memberFilterId || scopeTab !== 'ALL' ? () => { setMemberFilterId(''); setScopeTab('ALL') } : undefined} />
            )}
          </ManagementTable>
        )}
      </PaginatedRows>

      {detailPlan && renderPlanDetail(detailPlan)}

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
          size="wide"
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
                    Lớp học <span className="text-brand-orange">*</span>
                  </span>
                  <Select
                    value={createClassId}
                    onChange={(e) => handleCreateClassChange(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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
                    Phạm vi áp dụng <span className="text-brand-orange">*</span>
                  </span>
                  <Select
                    data-testid="plan-create-scope"
                    value={createScope}
                    onChange={(e) => {
                      const scope = e.target.value === 'MEMBER' ? 'MEMBER' : 'CLASS'
                      if (resetPlanTarget(scope === 'CLASS' ? coachClasses.find(c => c.id === createClassId)?.syllabus ?? '' : '')) setCreateScope(scope)
                    }}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  >
                    <option value="CLASS">Cả lớp</option>
                    <option value="MEMBER">Cá nhân học viên</option>
                  </Select>
                </label>
              </div>

              {createScope === 'MEMBER' && (
                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Học viên áp dụng <span className="text-brand-orange">*</span>
                  </span>
                  <Select
                    value={createMemberId}
                    onChange={(e) => { if (resetPlanTarget('')) setCreateMemberId(e.target.value) }}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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
                  Tiêu đề giáo án <span className="text-brand-orange">*</span> ({createTitle.length}/{TITLE_MAX_LENGTH})
                </span>
                <input
                  type="text"
                  data-testid="plan-create-title"
                  value={createTitle}
                  maxLength={TITLE_MAX_LENGTH}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder="Ví dụ: Giáo án tuần 3-4: Nâng sức bền và kỹ thuật thở"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Ngày hiệu lực <span className="text-brand-orange">*</span>
                  </span>
                  <DatePicker
                    value={createEffectiveDate}
                    min={createClassObj?.startDate?.slice(0, 10)}
                    max={createClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setCreateEffectiveDate(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Hiệu lực đến ngày (tùy chọn)
                  </span>
                  <DatePicker
                    value={createEffectiveTo}
                    min={createEffectiveDate || createClassObj?.startDate?.slice(0, 10)}
                    max={createClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setCreateEffectiveTo(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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
          size="wide"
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
            <p className="font-sans text-xs font-semibold uppercase tracking-[0.05em] text-brand-orange">
              CẬP NHẬT PHIÊN BẢN v{editingPlan.versionNo} → v{editingPlan.versionNo + 1}
            </p>
              <label className="flex flex-col gap-1">
                <span className="font-sans text-[12px] font-semibold text-text-secondary">
                  Tiêu đề giáo án <span className="text-brand-orange">*</span> ({editTitle.length}/{TITLE_MAX_LENGTH})
                </span>
                <input
                  type="text"
                  value={editTitle}
                  maxLength={TITLE_MAX_LENGTH}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Ngày hiệu lực <span className="text-brand-orange">*</span>
                  </span>
                  <DatePicker
                    value={editEffectiveDate}
                    min={editClassObj?.startDate?.slice(0, 10)}
                    max={editClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setEditEffectiveDate(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-sans text-[12px] font-semibold text-text-secondary">
                    Hiệu lực đến ngày (tùy chọn)
                  </span>
                  <DatePicker
                    value={editEffectiveTo}
                    min={editEffectiveDate || editClassObj?.startDate?.slice(0, 10)}
                    max={editClassObj?.endDate?.slice(0, 10)}
                    onChange={(e) => setEditEffectiveTo(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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
