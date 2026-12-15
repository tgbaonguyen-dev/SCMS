import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { reportAccessDenied } from '@/config/portalAccess'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  createBodyMeasurementApi,
  deleteBodyMeasurementApi,
  getBodyMeasurementsApi,
  updateBodyMeasurementApi,
  type BackendBodyMeasurementDto,
  type BackendMeasurementMethod,
  type SaveBodyMeasurementRequestDto,
} from '@/features/training/api/trainingApi'
import { CenterPolicyModal } from '@/features/policy/components/CenterPolicyModal'
import { HEALTH_PRIVACY_SCOPE, MEDICAL_DISCLAIMER } from '@/features/policy/centerPolicy'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { addDaysIso, formatDateVn, todayIso } from '@/utils/date'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

export interface HealthMetricsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type MeasurementMethod = 'InBody' | 'Cân thông thường' | 'Thước dây' | 'Khác'
type ChartMetricKey = 'weightKg' | 'bmi' | 'bodyFatPct' | 'skeletalMuscleKg' | 'waistCm'
type DateRangeKey = '30d' | '90d' | '180d' | 'all'

const DATE_RANGE_OPTIONS: ReadonlyArray<{ id: DateRangeKey; label: string; days?: number }> = [
  { id: '30d', label: '30N', days: 30 },
  { id: '90d', label: '90N', days: 90 },
  { id: '180d', label: '6T', days: 180 },
  { id: 'all', label: 'Tất cả' },
]

interface BodyMeasurementRecord {
  id: string
  measuredOn: string
  method: MeasurementMethod
  enteredBy: 'MEMBER' | 'COACH'
  enteredByName: string
  createdAtMs: number
  canEditFromApi?: boolean
  weightKg?: number
  heightCm?: number
  bmi?: number
  bodyFatPct?: number
  skeletalMuscleKg?: number
  visceralFat?: number
  bmrKcal?: number
  waistCm?: number
  hipCm?: number
  waistHipRatio?: number
  chestCm?: number
  bicepCm?: number
  thighCm?: number
  restingHr?: number
  systolicBp?: number
  diastolicBp?: number
  note?: string
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000

const INITIAL_MEASUREMENTS: BodyMeasurementRecord[] = [
  {
    id: 'bm-3',
    measuredOn: '2026-12-01',
    method: 'InBody',
    enteredBy: 'MEMBER',
    enteredByName: 'Nguyễn Minh Khôi',
    createdAtMs: Date.now() - 2 * 60 * 60 * 1000, // within 24h -> editable/deletable
    weightKg: 70.4,
    heightCm: 174,
    bmi: 23.3,
    bodyFatPct: 18.8,
    skeletalMuscleKg: 33.4,
    visceralFat: 6,
    bmrKcal: 1685,
    waistCm: 79.5,
    hipCm: 95.0,
    waistHipRatio: 0.84,
    restingHr: 64,
    systolicBp: 118,
    diastolicBp: 76,
    note: 'Đo buổi sáng trước khi ăn tại máy InBody tầng 1.',
  },
  {
    id: 'bm-2',
    measuredOn: '2026-11-15',
    method: 'InBody',
    enteredBy: 'COACH',
    enteredByName: 'Coach Nguyễn Minh Quân',
    createdAtMs: Date.now() - 16 * 24 * 60 * 60 * 1000, // Coach entered -> read-only
    weightKg: 71.8,
    heightCm: 174,
    bmi: 23.7,
    bodyFatPct: 20.1,
    skeletalMuscleKg: 32.9,
    visceralFat: 7,
    bmrKcal: 1660,
    waistCm: 81.5,
    hipCm: 95.5,
    waistHipRatio: 0.85,
    restingHr: 68,
    note: 'Đo giữa kỳ lớp Boxing Nền Tảng.',
  },
  {
    id: 'bm-1',
    measuredOn: '2026-10-25',
    method: 'Cân thông thường',
    enteredBy: 'MEMBER',
    enteredByName: 'Nguyễn Minh Khôi',
    createdAtMs: Date.now() - 37 * 24 * 60 * 60 * 1000, // > 24h -> read-only
    weightKg: 73.2,
    heightCm: 174,
    bmi: 24.2,
    bodyFatPct: 21.4,
    skeletalMuscleKg: 32.3,
    waistCm: 83.0,
    hipCm: 96.0,
    waistHipRatio: 0.86,
    note: 'Đo đầu tiên khi kích hoạt gói 90 ngày.',
  },
]

const CHART_METRICS: Array<{ key: ChartMetricKey; label: string; unit: string }> = [
  { key: 'weightKg', label: 'Cân nặng', unit: 'kg' },
  { key: 'bmi', label: 'BMI', unit: '' },
  { key: 'bodyFatPct', label: '% Mỡ cơ thể', unit: '%' },
  { key: 'skeletalMuscleKg', label: 'Cơ xương', unit: 'kg' },
  { key: 'waistCm', label: 'Vòng eo', unit: 'cm' },
]

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  const num = Number(trimmed)
  return Number.isFinite(num) ? num : Number.NaN
}

function computeBmi(weightKg?: number, heightCm?: number): number | undefined {
  if (!weightKg || !heightCm || heightCm <= 0) return undefined
  const m = heightCm / 100
  return Math.round((weightKg / (m * m)) * 10) / 10
}

function computeWhr(waistCm?: number, hipCm?: number): number | undefined {
  if (!waistCm || !hipCm || hipCm <= 0) return undefined
  return Math.round((waistCm / hipCm) * 100) / 100
}

interface MeasurementFormState {
  measuredOn: string
  method: MeasurementMethod
  weightKg: string
  heightCm: string
  bodyFatPct: string
  skeletalMuscleKg: string
  visceralFat: string
  bmrKcal: string
  waistCm: string
  hipCm: string
  chestCm: string
  bicepCm: string
  thighCm: string
  restingHr: string
  systolicBp: string
  diastolicBp: string
  note: string
}

function createEmptyForm(prefillHeight?: number): MeasurementFormState {
  return {
    measuredOn: todayIso(),
    method: 'InBody',
    weightKg: '',
    heightCm: prefillHeight !== undefined ? String(prefillHeight) : '',
    bodyFatPct: '',
    skeletalMuscleKg: '',
    visceralFat: '',
    bmrKcal: '',
    waistCm: '',
    hipCm: '',
    chestCm: '',
    bicepCm: '',
    thighCm: '',
    restingHr: '',
    systolicBp: '',
    diastolicBp: '',
    note: '',
  }
}

function recordToForm(record: BodyMeasurementRecord): MeasurementFormState {
  return {
    measuredOn: record.measuredOn,
    method: record.method,
    weightKg: record.weightKg !== undefined ? String(record.weightKg) : '',
    heightCm: record.heightCm !== undefined ? String(record.heightCm) : '',
    bodyFatPct: record.bodyFatPct !== undefined ? String(record.bodyFatPct) : '',
    skeletalMuscleKg: record.skeletalMuscleKg !== undefined ? String(record.skeletalMuscleKg) : '',
    visceralFat: record.visceralFat !== undefined ? String(record.visceralFat) : '',
    bmrKcal: record.bmrKcal !== undefined ? String(record.bmrKcal) : '',
    waistCm: record.waistCm !== undefined ? String(record.waistCm) : '',
    hipCm: record.hipCm !== undefined ? String(record.hipCm) : '',
    chestCm: record.chestCm !== undefined ? String(record.chestCm) : '',
    bicepCm: record.bicepCm !== undefined ? String(record.bicepCm) : '',
    thighCm: record.thighCm !== undefined ? String(record.thighCm) : '',
    restingHr: record.restingHr !== undefined ? String(record.restingHr) : '',
    systolicBp: record.systolicBp !== undefined ? String(record.systolicBp) : '',
    diastolicBp: record.diastolicBp !== undefined ? String(record.diastolicBp) : '',
    note: record.note ?? '',
  }
}

function toBackendMethod(method: MeasurementMethod): BackendMeasurementMethod {
  switch (method) {
    case 'InBody':
      return 'BODY_COMPOSITION'
    case 'Cân thông thường':
      return 'SCALE'
    case 'Thước dây':
      return 'TAPE'
    default:
      return 'OTHER'
  }
}

function fromBackendMethod(raw?: string | null): MeasurementMethod {
  switch ((raw ?? '').trim().toUpperCase()) {
    case 'BODY_COMPOSITION':
      return 'InBody'
    case 'SCALE':
      return 'Cân thông thường'
    case 'TAPE':
      return 'Thước dây'
    default:
      return 'Khác'
  }
}

function mapDtoToRecord(
  dto: BackendBodyMeasurementDto,
  currentUserId: string,
  currentUserName: string,
): BodyMeasurementRecord {
  const isSelf = String(dto.recordedBy) === currentUserId
  return {
    id: String(dto.id),
    measuredOn: dto.measuredOn,
    method: fromBackendMethod(dto.method),
    enteredBy: isSelf ? 'MEMBER' : 'COACH',
    enteredByName: isSelf ? currentUserName : 'Huấn luyện viên / Quản lý',
    createdAtMs: new Date(dto.createdAt).getTime(),
    canEditFromApi: dto.canEdit,
    weightKg: dto.weightKg ?? undefined,
    heightCm: dto.heightCm ?? undefined,
    bmi: dto.bmi ?? undefined,
    bodyFatPct: dto.bodyFatPct ?? undefined,
    skeletalMuscleKg: dto.skeletalMuscleKg ?? undefined,
    visceralFat: dto.visceralFatLevel ?? undefined,
    bmrKcal: dto.bmrKcal ?? undefined,
    waistCm: dto.waistCm ?? undefined,
    hipCm: dto.hipCm ?? undefined,
    waistHipRatio: dto.waistHipRatio ?? undefined,
    chestCm: dto.chestCm ?? undefined,
    bicepCm: dto.armCm ?? undefined,
    thighCm: dto.thighCm ?? undefined,
    restingHr: dto.restingHr ?? undefined,
    systolicBp: dto.bpSystolic ?? undefined,
    diastolicBp: dto.bpDiastolic ?? undefined,
    note: dto.note ?? undefined,
  }
}

/**
 * Screen: M13 · Sức khỏe & Chỉ số cơ thể (15 chỉ số, tự tính BMI & WHR, biểu đồ xu hướng)
 * UC50, FR-1.23, NFR-21 | Figma: 04 · Role — Member (66:29)
 */
export function HealthMetricsPage({ onNavigate, onLoggedOut }: HealthMetricsPageProps) {
  const { session } = useAuth()
  const { showToast } = useToast()
  const [policyOpen, setPolicyOpen] = useState(false)

  const [records, setRecords] = useState<BodyMeasurementRecord[]>(() =>
    env.useMockApi ? INITIAL_MEASUREMENTS : [],
  )
  const [selectedMetric, setSelectedMetric] = useState<ChartMetricKey>('weightKg')
  const [dateRange, setDateRange] = useState<DateRangeKey>('all')
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null)
  const [form, setForm] = useState<MeasurementFormState>(() =>
    createEmptyForm(env.useMockApi ? INITIAL_MEASUREMENTS[0]?.heightCm : undefined),
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [recordToDelete, setRecordToDelete] = useState<BodyMeasurementRecord | null>(null)
  const [referenceNowMs] = useState(() => Date.now())
  const formSectionRef = useRef<HTMLElement>(null)

  const rangeFromDate = useMemo(() => {
    const opt = DATE_RANGE_OPTIONS.find((o) => o.id === dateRange)
    if (!opt?.days) return undefined
    return addDaysIso(todayIso(), -opt.days)
  }, [dateRange])

  useEffect(() => {
    if (env.useMockApi || !session?.user.id) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getBodyMeasurementsApi(
        session.user.id,
        rangeFromDate ? { fromDate: rangeFromDate } : undefined,
        controller.signal,
      )
        .then((dtos) => {
          setRecords(
            (dtos ?? []).map((dto) =>
              mapDtoToRecord(dto, session.user.id, session.user.fullName),
            ),
          )
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          reportAccessDenied(error)
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [rangeFromDate, session?.user.fullName, session?.user.id])

  const sortedRecords = useMemo(() => {
    const filtered = rangeFromDate
      ? records.filter((r) => r.measuredOn >= rangeFromDate)
      : records
    return [...filtered].sort((a, b) => b.measuredOn.localeCompare(a.measuredOn))
  }, [rangeFromDate, records])
  const latest = sortedRecords[0]

  const liveBmi = useMemo(() => {
    const w = parseOptionalNumber(form.weightKg)
    const h = parseOptionalNumber(form.heightCm)
    return w !== undefined && !Number.isNaN(w) && h !== undefined && !Number.isNaN(h)
      ? computeBmi(w, h)
      : undefined
  }, [form.heightCm, form.weightKg])

  const liveWhr = useMemo(() => {
    const waist = parseOptionalNumber(form.waistCm)
    const hip = parseOptionalNumber(form.hipCm)
    return waist !== undefined && !Number.isNaN(waist) && hip !== undefined && !Number.isNaN(hip)
      ? computeWhr(waist, hip)
      : undefined
  }, [form.hipCm, form.waistCm])

  const chartPoints = useMemo(() => {
    const asc = [...sortedRecords].reverse()
    return asc
      .map((rec) => ({
        dateIso: rec.measuredOn,
        fullDateLabel: formatDateVn(rec.measuredOn),
        dateLabel: formatDateVn(rec.measuredOn).slice(0, 5),
        value: rec[selectedMetric],
      }))
      .filter(
        (
          p,
        ): p is { dateIso: string; fullDateLabel: string; dateLabel: string; value: number } =>
          typeof p.value === 'number',
      )
  }, [selectedMetric, sortedRecords])

  const activeMetricMeta =
    CHART_METRICS.find((m) => m.key === selectedMetric) ?? CHART_METRICS[0]

  const canModifyRecord = (rec: BodyMeasurementRecord): boolean =>
    typeof rec.canEditFromApi === 'boolean'
      ? rec.canEditFromApi
      : rec.enteredBy === 'MEMBER' && referenceNowMs - rec.createdAtMs <= TWENTY_FOUR_HOURS_MS

  const scrollToForm = () => {
    window.setTimeout(() => {
      formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      document.getElementById('bm-weight')?.focus()
    }, 60)
  }

  const openAddForm = () => {
    setEditingRecordId(null)
    setForm(createEmptyForm(latest?.heightCm))
    setFormError(null)
    setIsFormOpen(true)
    scrollToForm()
  }

  const openEditForm = (rec: BodyMeasurementRecord) => {
    setEditingRecordId(rec.id)
    setForm(recordToForm(rec))
    setFormError(null)
    setIsFormOpen(true)
    scrollToForm()
  }

  const handleSaveMeasurement = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    if (!form.measuredOn || form.measuredOn > todayIso()) {
      setFormError('Ngày đo không được ở tương lai.')
      return
    }

    const weightKg = parseOptionalNumber(form.weightKg)
    const heightCm = parseOptionalNumber(form.heightCm)
    const bodyFatPct = parseOptionalNumber(form.bodyFatPct)
    const skeletalMuscleKg = parseOptionalNumber(form.skeletalMuscleKg)
    const visceralFat = parseOptionalNumber(form.visceralFat)
    const bmrKcal = parseOptionalNumber(form.bmrKcal)
    const waistCm = parseOptionalNumber(form.waistCm)
    const hipCm = parseOptionalNumber(form.hipCm)
    const chestCm = parseOptionalNumber(form.chestCm)
    const bicepCm = parseOptionalNumber(form.bicepCm)
    const thighCm = parseOptionalNumber(form.thighCm)
    const restingHr = parseOptionalNumber(form.restingHr)
    const systolicBp = parseOptionalNumber(form.systolicBp)
    const diastolicBp = parseOptionalNumber(form.diastolicBp)

    const allNums = [
      weightKg,
      heightCm,
      bodyFatPct,
      skeletalMuscleKg,
      visceralFat,
      bmrKcal,
      waistCm,
      hipCm,
      chestCm,
      bicepCm,
      thighCm,
      restingHr,
      systolicBp,
      diastolicBp,
    ]

    if (allNums.some((n) => Number.isNaN(n))) {
      setFormError('Vui lòng nhập số hợp lệ cho các chỉ số.')
      return
    }
    if (allNums.every((n) => n === undefined)) {
      setFormError('Nhập ít nhất một chỉ số cơ thể trước khi lưu.')
      return
    }

    // Range validations for all 14 numeric input fields per UC50 data table
    if (weightKg !== undefined && (weightKg < 20 || weightKg > 300)) {
      setFormError('Cân nặng phải nằm trong khoảng 20 – 300 kg.')
      return
    }
    if (heightCm !== undefined && (heightCm < 100 || heightCm > 250)) {
      setFormError('Chiều cao phải nằm trong khoảng 100 – 250 cm.')
      return
    }
    if (bodyFatPct !== undefined && (bodyFatPct < 3 || bodyFatPct > 70)) {
      setFormError('% mỡ cơ thể phải nằm trong khoảng 3 – 70%.')
      return
    }
    if (skeletalMuscleKg !== undefined && (skeletalMuscleKg < 5 || skeletalMuscleKg > 100)) {
      setFormError('Khối cơ xương phải nằm trong khoảng 5 – 100 kg.')
      return
    }
    if (
      visceralFat !== undefined &&
      (!Number.isInteger(visceralFat) || visceralFat < 1 || visceralFat > 30)
    ) {
      setFormError('Mỡ nội tạng phải là số nguyên trong khoảng 1 – 30.')
      return
    }
    if (bmrKcal !== undefined && (!Number.isInteger(bmrKcal) || bmrKcal < 500 || bmrKcal > 5000)) {
      setFormError('BMR phải là số nguyên trong khoảng 500 – 5.000 kcal/ngày.')
      return
    }
    if (waistCm !== undefined && (waistCm < 40 || waistCm > 200)) {
      setFormError('Vòng eo phải nằm trong khoảng 40 – 200 cm.')
      return
    }
    if (hipCm !== undefined && (hipCm < 50 || hipCm > 200)) {
      setFormError('Vòng hông phải nằm trong khoảng 50 – 200 cm.')
      return
    }
    if (chestCm !== undefined && (chestCm < 50 || chestCm > 200)) {
      setFormError('Vòng ngực phải nằm trong khoảng 50 – 200 cm.')
      return
    }
    if (bicepCm !== undefined && (bicepCm < 10 || bicepCm > 80)) {
      setFormError('Vòng bắp tay phải nằm trong khoảng 10 – 80 cm.')
      return
    }
    if (thighCm !== undefined && (thighCm < 20 || thighCm > 120)) {
      setFormError('Vòng đùi phải nằm trong khoảng 20 – 120 cm.')
      return
    }
    if (
      restingHr !== undefined &&
      (!Number.isInteger(restingHr) || restingHr < 30 || restingHr > 220)
    ) {
      setFormError('Nhịp tim nghỉ phải là số nguyên trong khoảng 30 – 220 bpm.')
      return
    }
    if ((systolicBp !== undefined) !== (diastolicBp !== undefined)) {
      setFormError('Vui lòng nhập đồng thời cả huyết áp tâm thu và tâm trương.')
      return
    }
    if (
      systolicBp !== undefined &&
      diastolicBp !== undefined &&
      (!Number.isInteger(systolicBp) ||
        !Number.isInteger(diastolicBp) ||
        systolicBp < 60 ||
        systolicBp > 260 ||
        diastolicBp < 30 ||
        diastolicBp > 160 ||
        diastolicBp >= systolicBp)
    ) {
      setFormError('Huyết áp tâm trương phải nhỏ hơn tâm thu và nằm trong khoảng hợp lệ (60–260 / 30–160).')
      return
    }

    const bmi = computeBmi(weightKg, heightCm)
    const waistHipRatio = computeWhr(waistCm, hipCm)

    if (!env.useMockApi && session?.user.id) {
      const apiPayload: SaveBodyMeasurementRequestDto = {
        measuredOn: form.measuredOn,
        method: toBackendMethod(form.method),
        weightKg,
        heightCm,
        bodyFatPct,
        skeletalMuscleKg,
        visceralFatLevel: visceralFat,
        bmrKcal,
        waistCm,
        hipCm,
        chestCm,
        armCm: bicepCm,
        thighCm,
        restingHr,
        bpSystolic: systolicBp,
        bpDiastolic: diastolicBp,
        note: form.note.trim() || undefined,
      }

      const req = editingRecordId
        ? updateBodyMeasurementApi(editingRecordId, apiPayload)
        : createBodyMeasurementApi(session.user.id, apiPayload)

      void req
        .then((savedDto) => {
          const mapped = mapDtoToRecord(savedDto, session.user.id, session.user.fullName)
          setRecords((prev) =>
            editingRecordId
              ? prev.map((rec) => (rec.id === editingRecordId ? mapped : rec))
              : [mapped, ...prev],
          )
          showToast({
            variant: 'success',
            title: editingRecordId ? 'Đã cập nhật lần đo chỉ số' : 'Đã lưu chỉ số cơ thể',
            description: 'Biểu đồ xu hướng và lịch sử đo của bạn đã được đồng bộ với máy chủ.',
          })
          setIsFormOpen(false)
          setEditingRecordId(null)
        })
        .catch((error) => {
          setFormError(
            error instanceof ApiError
              ? error.message
              : 'Không thể lưu chỉ số cơ thể lên máy chủ, vui lòng thử lại.',
          )
        })
      return
    }

    if (editingRecordId) {
      setRecords((prev) =>
        prev.map((rec) =>
          rec.id === editingRecordId
            ? {
                ...rec,
                measuredOn: form.measuredOn,
                method: form.method,
                weightKg,
                heightCm,
                bmi,
                bodyFatPct,
                skeletalMuscleKg,
                visceralFat,
                bmrKcal,
                waistCm,
                hipCm,
                waistHipRatio,
                chestCm,
                bicepCm,
                thighCm,
                restingHr,
                systolicBp,
                diastolicBp,
                note: form.note.trim() || undefined,
              }
            : rec,
        ),
      )
      showToast({
        variant: 'success',
        title: 'Đã cập nhật lần đo chỉ số',
        description: 'BMI và tỷ lệ eo/hông đã được tính lại tự động.',
      })
    } else {
      const nextRecord: BodyMeasurementRecord = {
        id: `bm-${Date.now()}`,
        measuredOn: form.measuredOn,
        method: form.method,
        enteredBy: 'MEMBER',
        enteredByName: 'Nguyễn Minh Khôi',
        createdAtMs: Date.now(),
        weightKg,
        heightCm,
        bmi,
        bodyFatPct,
        skeletalMuscleKg,
        visceralFat,
        bmrKcal,
        waistCm,
        hipCm,
        waistHipRatio,
        chestCm,
        bicepCm,
        thighCm,
        restingHr,
        systolicBp,
        diastolicBp,
        note: form.note.trim() || undefined,
      }
      setRecords((prev) => [nextRecord, ...prev])
      showToast({
        variant: 'success',
        title: 'Đã lưu chỉ số cơ thể',
        description: 'Biểu đồ xu hướng và lịch sử đo của bạn đã được cập nhật.',
      })
    }

    setIsFormOpen(false)
    setEditingRecordId(null)
  }

  const handleConfirmDelete = () => {
    if (!recordToDelete) return
    const target = recordToDelete

    const applyDelete = () => {
      setRecords((prev) => prev.filter((r) => r.id !== target.id))
      showToast({
        variant: 'info',
        title: 'Đã xóa lần đo chỉ số',
        description: `Đã xóa bản ghi ngày ${formatDateVn(target.measuredOn)}.`,
      })
      setRecordToDelete(null)
    }

    if (env.useMockApi) {
      applyDelete()
      return
    }

    void deleteBodyMeasurementApi(target.id)
      .then(applyDelete)
      .catch((error) => {
        showToast({
          variant: 'error',
          title: 'Không thể xóa bản ghi',
          description: error instanceof ApiError ? error.message : 'Vui lòng thử lại sau.',
        })
        setRecordToDelete(null)
      })
  }

  // SVG Trend Chart Geometry (with Y-axis ticks & interactive tooltip)
  const svgWidth = 660
  const svgHeight = 220
  const padLeft = 56
  const padRight = 32
  const padTop = 30
  const padBottom = 30
  const rawMin = chartPoints.length > 0 ? Math.min(...chartPoints.map((p) => p.value)) : 0
  const rawMax = chartPoints.length > 0 ? Math.max(...chartPoints.map((p) => p.value)) : 100
  const minVal = rawMin === rawMax ? Math.max(0, rawMin - 1) : rawMin
  const maxVal = rawMin === rawMax ? rawMax + 1 : rawMax
  const midVal = (minVal + maxVal) / 2
  const span = Math.max(0.1, maxVal - minVal)

  const plotted = chartPoints.map((pt, idx) => {
    const x =
      chartPoints.length === 1
        ? padLeft + (svgWidth - padLeft - padRight) / 2
        : padLeft + (idx / (chartPoints.length - 1)) * (svgWidth - padLeft - padRight)
    const y =
      svgHeight - padBottom - ((pt.value - minVal) / span) * (svgHeight - padTop - padBottom)
    return { ...pt, x, y }
  })
  const polylinePoints = plotted.map((p) => `${p.x},${p.y}`).join(' ')
  const hoveredPoint =
    hoveredPointIdx !== null && plotted[hoveredPointIdx] ? plotted[hoveredPointIdx] : null

  return (
    <MemberPortalLayout
      activeNav="health"
      title="Sức Khỏe & Chỉ Số"
      subtitle=""
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <aside
        data-testid="health-disclaimer"
        aria-label="Miễn trừ y tế và quyền riêng tư"
        className="mb-4 flex flex-col gap-1.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 font-sans text-[12.5px] leading-[1.6] text-text-secondary"
      >
        <p>
          <strong className="text-text-primary">Miễn trừ y tế. </strong>
          {MEDICAL_DISCLAIMER}
        </p>
        <p>
          <strong className="text-text-primary">Quyền riêng tư. </strong>
          {HEALTH_PRIVACY_SCOPE}{' '}
          <button
            type="button"
            onClick={() => setPolicyOpen(true)}
            aria-haspopup="dialog"
            className="cursor-pointer text-brand-orange underline underline-offset-2"
          >
            Xem quy định và chính sách
          </button>
        </p>
      </aside>
      <CenterPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />

      {/* Unified Hairline Telemetry Strip */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="flex flex-col gap-1.5 px-6 py-5">
          <span className="whitespace-nowrap font-sans text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
            Cân nặng gần nhất
          </span>
          <p className="whitespace-nowrap font-display text-[28px] font-bold tabular-nums text-text-primary">
            {latest?.weightKg !== undefined ? (
              <AnimatedNumber value={latest.weightKg} decimals={1} suffix=" kg" />
            ) : (
              '—'
            )}
          </p>
          <span className="font-sans text-[12px] tabular-nums text-text-muted">
            {latest ? `Ngày ${formatDateVn(latest.measuredOn)} · ${latest.method}` : 'Chưa có dữ liệu'}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 px-6 py-5">
          <span className="whitespace-nowrap font-sans text-[11px] font-semibold tracking-[0.06em] text-brand-orange uppercase">
            Chỉ số BMI (tự tính)
          </span>
          <p className="whitespace-nowrap font-display text-[28px] font-bold tabular-nums text-brand-orange">
            {latest?.bmi !== undefined ? (
              <AnimatedNumber value={latest.bmi} decimals={1} />
            ) : (
              '—'
            )}
          </p>
          <span className="font-sans text-[12px] tabular-nums text-text-secondary">
            {latest?.heightCm ? `Chiều cao ${latest.heightCm} cm` : 'Cần cân nặng + chiều cao'}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 px-6 py-5">
          <span className="whitespace-nowrap font-sans text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
            % Mỡ cơ thể
          </span>
          <p className="whitespace-nowrap font-display text-[28px] font-bold tabular-nums text-text-primary">
            {latest?.bodyFatPct !== undefined ? (
              <AnimatedNumber value={latest.bodyFatPct} decimals={1} suffix="%" />
            ) : (
              '—'
            )}
          </p>
          <span className="font-sans text-[12px] tabular-nums text-text-secondary">
            {latest?.skeletalMuscleKg ? `Cơ xương: ${latest.skeletalMuscleKg} kg` : 'Không bắt buộc'}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 px-6 py-5">
          <span className="whitespace-nowrap font-sans text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
            Tỷ lệ Eo / Hông (WHR)
          </span>
          <p className="whitespace-nowrap font-display text-[28px] font-bold tabular-nums text-text-primary">
            {latest?.waistHipRatio !== undefined ? (
              <AnimatedNumber value={latest.waistHipRatio} decimals={2} />
            ) : (
              '—'
            )}
          </p>
          <span className="font-sans text-[12px] tabular-nums text-text-secondary">
            {latest?.waistCm && latest?.hipCm
              ? `Eo ${latest.waistCm} / Hông ${latest.hipCm} cm`
              : 'Cần vòng eo + vòng hông'}
          </span>
        </div>
      </motion.section>

      {/* Trend Chart + Add Button */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md"
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {CHART_METRICS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setSelectedMetric(m.key)
                  setHoveredPointIdx(null)
                }}
                className={`cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 font-sans text-[12px] font-semibold uppercase transition-colors ${
                  selectedMetric === m.key
                    ? 'border-brand-orange bg-brand-orange text-text-inverse'
                    : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:text-text-primary'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] p-1">
              {DATE_RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDateRange(opt.id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-sans text-[11px] font-semibold transition-colors ${
                    dateRange === opt.id
                      ? 'bg-brand-orange text-text-inverse'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <Button type="button" variant="primary" onClick={openAddForm}>
              + THÊM LẦN ĐO MỚI
            </Button>
          </div>
        </div>

        {plotted.length === 0 ? (
          <div className="rounded-lg border border-white/[0.07] bg-[#0b0d12] p-8 text-center">
            <p className="font-sans text-[14px] text-text-secondary">
              Chưa có dữ liệu cho chỉ số {activeMetricMeta.label} trong khoảng thời gian đã chọn.
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto rounded-lg border border-white/[0.07] bg-[#0b0d12] p-4">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="h-[230px] w-full min-w-[440px]"
              role="img"
              aria-label={`Biểu đồ ${activeMetricMeta.label}`}
              onMouseLeave={() => setHoveredPointIdx(null)}
            >
              {/* Y-axis gridlines & labels */}
              {[
                { val: maxVal, y: padTop },
                { val: midVal, y: padTop + (svgHeight - padTop - padBottom) / 2 },
                { val: minVal, y: svgHeight - padBottom },
              ].map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={tick.y}
                    x2={svgWidth - padRight}
                    y2={tick.y}
                    stroke="#262626"
                    strokeDasharray={idx === 2 ? undefined : '3 3'}
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    fill="#949494"
                    fontSize="10"
                  >
                    {Number.isInteger(tick.val) ? tick.val : tick.val.toFixed(1)}
                  </text>
                </g>
              ))}
              <line
                x1={padLeft}
                y1={padTop}
                x2={padLeft}
                y2={svgHeight - padBottom}
                stroke="#333333"
                strokeWidth="1"
              />
              {plotted.length > 1 ? (
                <polyline
                  fill="none"
                  stroke="#ff7a00"
                  strokeWidth="2.5"
                  points={polylinePoints}
                />
              ) : null}
              {plotted.map((pt, idx) => {
                const isHovered = hoveredPointIdx === idx
                return (
                  <g
                    key={`${pt.dateIso}-${idx}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredPointIdx(idx)}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 7 : 5}
                      fill="#ff7a00"
                      stroke="#080808"
                      strokeWidth="2"
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 12}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="11"
                      fontWeight="600"
                    >
                      {pt.value}
                      {activeMetricMeta.unit ? ` ${activeMetricMeta.unit}` : ''}
                    </text>
                    <text
                      x={pt.x}
                      y={svgHeight - 8}
                      textAnchor="middle"
                      fill="#949494"
                      fontSize="11"
                    >
                      {pt.dateLabel}
                    </text>
                  </g>
                )
              })}
              {hoveredPoint ? (
                <g pointerEvents="none">
                  <rect
                    x={Math.min(Math.max(hoveredPoint.x - 68, padLeft), svgWidth - padRight - 136)}
                    y={Math.max(4, hoveredPoint.y - 46)}
                    width="136"
                    height="28"
                    rx="4"
                    fill="#1a1a1a"
                    stroke="#ff7a00"
                    strokeWidth="1"
                  />
                  <text
                    x={
                      Math.min(Math.max(hoveredPoint.x - 68, padLeft), svgWidth - padRight - 136) +
                      68
                    }
                    y={Math.max(4, hoveredPoint.y - 46) + 18}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {hoveredPoint.fullDateLabel} · {hoveredPoint.value}
                    {activeMetricMeta.unit ? ` ${activeMetricMeta.unit}` : ''}
                  </text>
                </g>
              ) : null}
            </svg>
          </div>
        )}
      </motion.section>

      {/* Add / Edit Measurement Form (4 Groups, 15 Optional Metrics) */}
      {isFormOpen ? (
        <section
          ref={formSectionRef}
          className="flex flex-col gap-4 rounded-xl border border-brand-orange/40 bg-[#0e0e12]/90 p-6 backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-sans text-[11px] font-semibold tracking-[0.06em] text-brand-orange uppercase">
                Chia 4 nhóm · Mọi chỉ số không bắt buộc (nhập tối thiểu 1 chỉ số)
              </span>
              <h2 className="mt-0.5 font-display text-[20px] font-semibold text-text-primary">
                {editingRecordId ? 'Chỉnh sửa lần đo (trong 24h)' : 'Ghi nhận lần đo mới'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="cursor-pointer font-sans text-[18px] text-text-muted hover:text-text-primary"
            >
              ✕
            </button>
          </div>

          {formError ? (
            <InlineBanner variant="error" title="Dữ liệu chưa hợp lệ" description={formError} />
          ) : null}

          <form onSubmit={handleSaveMeasurement} className="flex flex-col gap-5" noValidate>
            {/* Group 1: Basic */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="bm-date" className="font-sans text-[12px] font-medium text-text-secondary">
                  Ngày đo <span className="text-brand-orange">*</span>
                </label>
                <DatePicker
                  id="bm-date"
                  max={todayIso()}
                  value={form.measuredOn}
                  onChange={(e) => setForm((f) => ({ ...f, measuredOn: e.target.value }))}
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="bm-method" className="font-sans text-[12px] font-medium text-text-secondary">
                  Phương pháp đo
                </label>
                <Select
                  id="bm-method"
                  value={form.method}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, method: e.target.value as MeasurementMethod }))
                  }
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value="InBody">InBody (Máy đo thành phần)</option>
                  <option value="Cân thông thường">Cân thông thường</option>
                  <option value="Thước dây">Thước dây</option>
                  <option value="Khác">Khác</option>
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="bm-weight" className="font-sans text-[12px] font-medium text-text-secondary">
                  Cân nặng (kg · 20–300)
                </label>
                <input
                  id="bm-weight"
                  type="number"
                  step="0.1"
                  value={form.weightKg}
                  onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
                  placeholder="VD: 69.8"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="bm-height" className="font-sans text-[12px] font-medium text-text-secondary">
                  Chiều cao (cm · 100–250)
                </label>
                <input
                  id="bm-height"
                  type="number"
                  step="0.1"
                  value={form.heightCm}
                  onChange={(e) => setForm((f) => ({ ...f, heightCm: e.target.value }))}
                  placeholder="VD: 174"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
            </div>

            {/* Group 2: Body Composition */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="bm-fat" className="font-sans text-[12px] font-medium text-text-secondary">
                  % Mỡ cơ thể (3–70)
                </label>
                <input
                  id="bm-fat"
                  type="number"
                  step="0.1"
                  value={form.bodyFatPct}
                  onChange={(e) => setForm((f) => ({ ...f, bodyFatPct: e.target.value }))}
                  placeholder="VD: 18.5"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="bm-muscle" className="font-sans text-[12px] font-medium text-text-secondary">
                  Cơ xương (kg · 5–100)
                </label>
                <input
                  id="bm-muscle"
                  type="number"
                  step="0.1"
                  value={form.skeletalMuscleKg}
                  onChange={(e) => setForm((f) => ({ ...f, skeletalMuscleKg: e.target.value }))}
                  placeholder="VD: 33.8"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="bm-visceral" className="font-sans text-[12px] font-medium text-text-secondary">
                  Mỡ nội tạng (1–30)
                </label>
                <input
                  id="bm-visceral"
                  type="number"
                  step="1"
                  value={form.visceralFat}
                  onChange={(e) => setForm((f) => ({ ...f, visceralFat: e.target.value }))}
                  placeholder="VD: 6"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="bm-bmr" className="font-sans text-[12px] font-medium text-text-secondary">
                  BMR (kcal/ngày)
                </label>
                <input
                  id="bm-bmr"
                  type="number"
                  step="1"
                  value={form.bmrKcal}
                  onChange={(e) => setForm((f) => ({ ...f, bmrKcal: e.target.value }))}
                  placeholder="VD: 1690"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
            </div>

            {/* Group 3: Circumferences */}
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
              {(
                [
                  { id: 'bm-waist', key: 'waistCm', label: 'Vòng eo (cm)' },
                  { id: 'bm-hip', key: 'hipCm', label: 'Vòng hông (cm)' },
                  { id: 'bm-chest', key: 'chestCm', label: 'Vòng ngực (cm)' },
                  { id: 'bm-bicep', key: 'bicepCm', label: 'Bắp tay (cm)' },
                  { id: 'bm-thigh', key: 'thighCm', label: 'Vòng đùi (cm)' },
                ] as const
              ).map((field) => (
                <div key={field.key} className="flex flex-col gap-1">
                  <label htmlFor={field.id} className="font-sans text-[12px] font-medium text-text-secondary">
                    {field.label}
                  </label>
                  <input
                    id={field.id}
                    type="number"
                    step="0.1"
                    value={form[field.key]}
                    onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.value }))}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {/* Group 4: Vitals (never sent to AI — FR-5.7) */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="bm-hr" className="font-sans text-[12px] font-medium text-text-secondary">
                  Nhịp tim nghỉ (bpm · không gửi AI)
                </label>
                <input
                  id="bm-hr"
                  type="number"
                  value={form.restingHr}
                  onChange={(e) => setForm((f) => ({ ...f, restingHr: e.target.value }))}
                  placeholder="VD: 64"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="bm-sys" className="font-sans text-[12px] font-medium text-text-secondary">
                  Huyết áp tâm thu (mmHg)
                </label>
                <input
                  id="bm-sys"
                  type="number"
                  value={form.systolicBp}
                  onChange={(e) => setForm((f) => ({ ...f, systolicBp: e.target.value }))}
                  placeholder="VD: 118"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="bm-dia" className="font-sans text-[12px] font-medium text-text-secondary">
                  Huyết áp tâm trương (mmHg)
                </label>
                <input
                  id="bm-dia"
                  type="number"
                  value={form.diastolicBp}
                  onChange={(e) => setForm((f) => ({ ...f, diastolicBp: e.target.value }))}
                  placeholder="VD: 76"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="bm-note" className="font-sans text-[12px] font-medium text-text-secondary">
                Ghi chú (tối đa 500 ký tự)
              </label>
              <input
                id="bm-note"
                type="text"
                maxLength={500}
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="VD: Đo buổi sáng trước khi ăn..."
                className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </div>

            {/* Live calculated BMI & WHR preview */}
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-white/[0.07] bg-white/[0.02] px-4 py-2.5 font-sans text-[12px] tabular-nums">
              <span className="text-text-muted">Tự động tính trực tiếp:</span>
              <span className="text-text-primary">
                BMI:{' '}
                <strong className="text-brand-orange">
                  {liveBmi !== undefined ? liveBmi.toFixed(1) : '—'}
                </strong>
              </span>
              <span className="text-text-primary">
                Tỷ lệ Eo/Hông (WHR):{' '}
                <strong className="text-brand-orange">
                  {liveWhr !== undefined ? liveWhr.toFixed(2) : '—'}
                </strong>
              </span>
            </div>

            <div className="flex items-center justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setIsFormOpen(false)}>
                HỦY
              </Button>
              <Button type="submit" variant="primary">
                {editingRecordId ? 'LƯU CHỈNH SỬA' : 'LƯU LẦN ĐO'}
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Measurement History Table (UC50) */}
      <section className="flex flex-col gap-3.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-text-primary">
            Lịch sử các lần đo ({sortedRecords.length})
          </h2>
          <span className="font-sans text-[12px] text-text-muted">
            Chỉ sửa/xóa được bản ghi tự nhập trong vòng 24 giờ
          </span>
        </div>

        <div className="flex flex-col divide-y divide-white/[0.06]">
          {sortedRecords.map((rec) => {
            const editable = canModifyRecord(rec)
            return (
              <div
                key={rec.id}
                className="flex flex-col justify-between gap-3 py-4 lg:flex-row lg:items-center"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-sans text-[14px] font-semibold tabular-nums text-brand-orange">
                      {formatDateVn(rec.measuredOn)}
                    </span>
                    <span className="rounded-md border border-white/[0.09] bg-[#0b0d12] px-2 py-0.5 font-sans text-[11px] text-text-secondary">
                      {rec.method}
                    </span>
                    <span className="font-sans text-[12px] text-text-muted">
                      Người nhập: {rec.enteredByName}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5 font-sans text-[12px] tabular-nums">
                    {rec.weightKg !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Cân nặng: <strong>{rec.weightKg} kg</strong>
                      </span>
                    )}
                    {rec.heightCm !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Chiều cao: <strong>{rec.heightCm} cm</strong>
                      </span>
                    )}
                    {rec.bmi !== undefined && (
                      <span className="rounded-md border border-brand-orange/30 bg-brand-orange/10 px-2 py-0.5 text-brand-orange">
                        BMI: <strong>{rec.bmi.toFixed(1)}</strong>
                      </span>
                    )}
                    {rec.bodyFatPct !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        % Mỡ: <strong>{rec.bodyFatPct}%</strong>
                      </span>
                    )}
                    {rec.skeletalMuscleKg !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Cơ xương: <strong>{rec.skeletalMuscleKg} kg</strong>
                      </span>
                    )}
                    {rec.visceralFat !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Mỡ nội tạng: <strong>{rec.visceralFat}</strong>
                      </span>
                    )}
                    {rec.bmrKcal !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        BMR: <strong>{rec.bmrKcal} kcal</strong>
                      </span>
                    )}
                    {rec.waistCm !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Eo: <strong>{rec.waistCm} cm</strong>
                      </span>
                    )}
                    {rec.hipCm !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Hông: <strong>{rec.hipCm} cm</strong>
                      </span>
                    )}
                    {rec.waistHipRatio !== undefined && (
                      <span className="rounded-md border border-brand-orange/30 bg-brand-orange/10 px-2 py-0.5 text-brand-orange">
                        WHR: <strong>{rec.waistHipRatio.toFixed(2)}</strong>
                      </span>
                    )}
                    {rec.chestCm !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Ngực: <strong>{rec.chestCm} cm</strong>
                      </span>
                    )}
                    {rec.bicepCm !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Bắp tay: <strong>{rec.bicepCm} cm</strong>
                      </span>
                    )}
                    {rec.thighCm !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Đùi: <strong>{rec.thighCm} cm</strong>
                      </span>
                    )}
                    {rec.restingHr !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Nhịp tim nghỉ: <strong>{rec.restingHr} bpm</strong>
                      </span>
                    )}
                    {rec.systolicBp !== undefined && rec.diastolicBp !== undefined && (
                      <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 text-text-primary">
                        Huyết áp: <strong>{rec.systolicBp}/{rec.diastolicBp} mmHg</strong>
                      </span>
                    )}
                  </div>
                  {rec.note ? (
                    <p className="font-sans text-[12px] text-text-muted">{rec.note}</p>
                  ) : null}
                </div>

                {editable ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button type="button" variant="secondary" onClick={() => openEditForm(rec)}>
                      SỬA
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setRecordToDelete(rec)}
                    >
                      XÓA
                    </Button>
                  </div>
                ) : (
                  <span className="font-sans text-[11px] text-text-muted">Chỉ xem</span>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <ConfirmDestructiveModal
        open={Boolean(recordToDelete)}
        title="Xóa bản ghi chỉ số cơ thể?"
        description={`Bạn có chắc muốn xóa lần đo ngày ${recordToDelete ? formatDateVn(recordToDelete.measuredOn) : ''}? Biểu đồ sẽ được tính lại theo các lần đo còn lại.`}
        confirmLabel="XÁC NHẬN XÓA"
        onConfirm={handleConfirmDelete}
        onCancel={() => setRecordToDelete(null)}
      />
    </MemberPortalLayout>
  )
}
