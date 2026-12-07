import type {
  BackendBodyMeasurementDto,
  SaveBodyMeasurementRequestDto,
} from '@/features/training/api/trainingApi'

/**
 * Single definition of the 14 editable body metrics (UC50) with the same ranges as
 * SaveBodyMeasurementRequestValidator. PUT /api/body-measurements/{id} replaces the whole record,
 * so every form that edits a measurement must carry all of these fields; otherwise the ones the
 * form does not show are silently erased.
 */
export type MeasurementFieldKey =
  | 'weightKg'
  | 'heightCm'
  | 'bodyFatPct'
  | 'skeletalMuscleKg'
  | 'visceralFatLevel'
  | 'bmrKcal'
  | 'waistCm'
  | 'hipCm'
  | 'chestCm'
  | 'armCm'
  | 'thighCm'
  | 'restingHr'
  | 'bpSystolic'
  | 'bpDiastolic'

export interface MeasurementFieldDef {
  key: MeasurementFieldKey
  label: string
  unit: string
  min: number
  max: number
  /** Whole numbers only (backend `short`). */
  integer?: boolean
}

export const MEASUREMENT_FIELDS: readonly MeasurementFieldDef[] = [
  { key: 'weightKg', label: 'Cân nặng', unit: 'kg', min: 20, max: 300 },
  { key: 'heightCm', label: 'Chiều cao', unit: 'cm', min: 100, max: 250 },
  { key: 'bodyFatPct', label: 'Mỡ cơ thể', unit: '%', min: 3, max: 70 },
  { key: 'skeletalMuscleKg', label: 'Khối lượng cơ xương', unit: 'kg', min: 5, max: 100 },
  { key: 'visceralFatLevel', label: 'Mỡ nội tạng', unit: 'mức', min: 1, max: 30, integer: true },
  { key: 'bmrKcal', label: 'Trao đổi chất cơ bản', unit: 'kcal', min: 500, max: 5000, integer: true },
  { key: 'waistCm', label: 'Vòng eo', unit: 'cm', min: 40, max: 200 },
  { key: 'hipCm', label: 'Vòng hông', unit: 'cm', min: 50, max: 200 },
  { key: 'chestCm', label: 'Vòng ngực', unit: 'cm', min: 50, max: 200 },
  { key: 'armCm', label: 'Vòng tay', unit: 'cm', min: 10, max: 80 },
  { key: 'thighCm', label: 'Vòng đùi', unit: 'cm', min: 20, max: 120 },
  { key: 'restingHr', label: 'Nhịp tim nghỉ', unit: 'lần/phút', min: 30, max: 220, integer: true },
  { key: 'bpSystolic', label: 'Huyết áp tâm thu', unit: 'mmHg', min: 60, max: 260, integer: true },
  { key: 'bpDiastolic', label: 'Huyết áp tâm trương', unit: 'mmHg', min: 30, max: 160, integer: true },
]

export const MEASUREMENT_NOTE_MAX = 500

export type MeasurementFormValues = Record<MeasurementFieldKey, string> & {
  measuredOn: string
  method: string
  note: string
}

export function emptyMeasurementForm(measuredOn: string): MeasurementFormValues {
  const values = { measuredOn, method: 'BODY_COMPOSITION', note: '' } as MeasurementFormValues
  for (const f of MEASUREMENT_FIELDS) values[f.key] = ''
  return values
}

/** Seed the form from a stored record: every field is carried over, none is dropped. */
export function measurementFormFrom(m: BackendBodyMeasurementDto): MeasurementFormValues {
  const values = emptyMeasurementForm(m.measuredOn)
  values.method = m.method ?? 'BODY_COMPOSITION'
  values.note = m.note ?? ''
  for (const f of MEASUREMENT_FIELDS) {
    const raw = m[f.key]
    values[f.key] = raw === null || raw === undefined ? '' : String(raw)
  }
  return values
}

export interface MeasurementBuildResult {
  payload: SaveBodyMeasurementRequestDto | null
  errors: Partial<Record<MeasurementFieldKey | 'form', string>>
}

export function buildMeasurementPayload(values: MeasurementFormValues): MeasurementBuildResult {
  const errors: MeasurementBuildResult['errors'] = {}
  const payload: Record<string, unknown> = {
    measuredOn: values.measuredOn,
    method: values.method || undefined,
    note: values.note.trim() || undefined,
  }
  let filled = 0

  for (const f of MEASUREMENT_FIELDS) {
    const raw = values[f.key].trim().replace(',', '.')
    if (raw === '') continue
    const n = Number(raw)
    if (!Number.isFinite(n)) {
      errors[f.key] = `${f.label} phải là số.`
    } else if (f.integer && !Number.isInteger(n)) {
      errors[f.key] = `${f.label} phải là số nguyên.`
    } else if (n < f.min || n > f.max) {
      errors[f.key] = `${f.label} phải từ ${f.min} đến ${f.max} ${f.unit}.`
    } else {
      payload[f.key] = n
      filled += 1
    }
  }

  if (!values.measuredOn) errors.form = 'Chọn ngày đo.'
  if (values.note.trim().length > MEASUREMENT_NOTE_MAX) {
    errors.form = `Ghi chú tối đa ${MEASUREMENT_NOTE_MAX} ký tự.`
  }
  const hasSys = typeof payload.bpSystolic === 'number'
  const hasDia = typeof payload.bpDiastolic === 'number'
  if (hasSys !== hasDia && !errors.bpSystolic && !errors.bpDiastolic) {
    errors.bpSystolic = 'Nhập đủ cả huyết áp tâm thu và tâm trương.'
  } else if (hasSys && hasDia && (payload.bpDiastolic as number) >= (payload.bpSystolic as number)) {
    errors.bpDiastolic = 'Huyết áp tâm trương phải thấp hơn tâm thu.'
  }
  if (filled === 0 && Object.keys(errors).length === 0) {
    errors.form = 'Nhập ít nhất một chỉ số cơ thể.'
  }

  return {
    payload: Object.keys(errors).length === 0 ? (payload as unknown as SaveBodyMeasurementRequestDto) : null,
    errors,
  }
}
