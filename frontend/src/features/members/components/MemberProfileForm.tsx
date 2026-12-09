import { useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { managementControl } from '@/components/management/managementPresentation'
import { ApiError } from '@/lib/http/httpClient'
import { isPastOrTodayDate, isValidFullName } from '@/lib/validation/common'
import { isValidVietnamPhone } from '@/lib/validation/phone'
import {
  getMemberDobBounds,
  isValidMemberDob,
  MAX_MEMBER_AGE,
  MIN_MEMBER_AGE,
} from '@/features/members/schemas/memberProfileValidation'
import { todayIso } from '@/utils/date'
import { updateManagedMember } from '../api/memberManagementApi'
import { Select } from '@/components/ui/Select'

export interface MemberProfileFields {
  fullName: string
  dateOfBirth: string
  gender: string
  phone: string
  trainingGoal: string
  injuryNotes: string
  emergencyContactName: string
  emergencyContactPhone: string
}

function validateProfile(fields: MemberProfileFields) {
  const errors: Partial<Record<keyof MemberProfileFields, string>> = {}
  if (!isValidFullName(fields.fullName)) errors.fullName = 'Nhập họ tên từ 2 đến 100 ký tự.'
  if (!isPastOrTodayDate(fields.dateOfBirth)) errors.dateOfBirth = 'Nhập ngày sinh hợp lệ.'
  else if (!isValidMemberDob(fields.dateOfBirth)) errors.dateOfBirth = `Thành viên cần từ ${MIN_MEMBER_AGE} đến ${MAX_MEMBER_AGE} tuổi.`
  if (!fields.gender) errors.gender = 'Chọn giới tính.'
  if (fields.phone && !isValidVietnamPhone(fields.phone)) errors.phone = 'Nhập 10 chữ số bắt đầu bằng 0.'
  if (fields.trainingGoal.trim().length > 2000) errors.trainingGoal = 'Tối đa 2.000 ký tự.'
  if (fields.injuryNotes.trim().length > 2000) errors.injuryNotes = 'Tối đa 2.000 ký tự.'

  const today = todayIso()
  const cutoff = String(Number(today.slice(0, 4)) - 16) + today.slice(4)
  const needsContact = fields.dateOfBirth > cutoff
  if ((needsContact || fields.emergencyContactName) && !isValidFullName(fields.emergencyContactName)) {
    errors.emergencyContactName = needsContact && !fields.emergencyContactName.trim()
      ? 'Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp.'
      : 'Nhập họ tên từ 2 đến 100 ký tự.'
  }
  if ((needsContact || fields.emergencyContactPhone) && !isValidVietnamPhone(fields.emergencyContactPhone)) {
    errors.emergencyContactPhone = 'Nhập số liên hệ gồm 10 chữ số bắt đầu bằng 0.'
  }
  return errors
}

export function MemberProfileForm({
  memberId,
  profile,
  canEdit,
  canEditInjuryNotes,
  onSaved,
}: {
  memberId: number
  profile: MemberProfileFields
  canEdit: boolean
  canEditInjuryNotes: boolean
  onSaved?: () => void
}) {
  const [form, setForm] = useState(profile)
  const [errors, setErrors] = useState<ReturnType<typeof validateProfile>>({})
  const [saving, setSaving] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  function change(field: keyof MemberProfileFields, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }))
    setErrors((previous) => ({ ...previous, [field]: undefined }))
    setApiError(null)
    setSavedMsg(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit || saving) return
    const nextErrors = validateProfile(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    setApiError(null)
    setSavedMsg(null)
    try {
      await updateManagedMember(memberId, {
        fullName: form.fullName.trim(),
        dateOfBirth: form.dateOfBirth,
        gender: form.gender,
        phone: form.phone.trim() || undefined,
        trainingGoal: form.trainingGoal.trim() || undefined,
        injuryNotes: canEditInjuryNotes ? form.injuryNotes.trim() : undefined,
        emergencyContactName: form.emergencyContactName.trim() || undefined,
        emergencyContactPhone: form.emergencyContactPhone.trim() || undefined,
      })
      setSavedMsg('Đã cập nhật hồ sơ thành viên.')
      onSaved?.()
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : 'Không thể lưu hồ sơ thành viên. Vui lòng thử lại.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {apiError && (
        <div className="sm:col-span-2">
          <InlineBanner variant="error" title="Không thể cập nhật hồ sơ" description={apiError} />
        </div>
      )}
      {savedMsg && (
        <div className="sm:col-span-2">
          <InlineBanner variant="success" title="Thành công" description={savedMsg} />
        </div>
      )}
      <TextField label="Họ tên" required readOnly={!canEdit} value={form.fullName} error={errors.fullName} onChange={(e) => change('fullName', e.target.value)} />
      <TextField label="Ngày sinh" type="date" required readOnly={!canEdit} min={getMemberDobBounds().min} max={getMemberDobBounds().max} value={form.dateOfBirth} error={errors.dateOfBirth} onChange={(e) => {
        change('dateOfBirth', e.target.value)
        setErrors((prev) => ({ ...prev, emergencyContactName: undefined, emergencyContactPhone: undefined }))
      }} />
      <label className="grid gap-2 text-sm">
        Giới tính
        <Select
          aria-invalid={Boolean(errors.gender)}
          aria-describedby={errors.gender ? 'scms-member-gender-error' : undefined}
          required
          disabled={!canEdit}
          className={managementControl}
          value={form.gender}
          onChange={(e) => change('gender', e.target.value)}
        >
          <option value="">Chọn giới tính</option>
          <option value="MALE">Nam</option>
          <option value="FEMALE">Nữ</option>
          <option value="OTHER">Khác</option>
        </Select>
        {errors.gender && <span role="alert" id="scms-member-gender-error" className="text-xs text-status-danger">{errors.gender}</span>}
      </label>
      <TextField label="Số điện thoại" type="tel" readOnly={!canEdit} value={form.phone} error={errors.phone} onChange={(e) => change('phone', e.target.value)} />
      <TextField label="Người liên hệ khẩn cấp" readOnly={!canEdit} value={form.emergencyContactName} error={errors.emergencyContactName} onChange={(e) => change('emergencyContactName', e.target.value)} />
      <TextField label="SĐT người liên hệ khẩn cấp" type="tel" readOnly={!canEdit} value={form.emergencyContactPhone} error={errors.emergencyContactPhone} onChange={(e) => change('emergencyContactPhone', e.target.value)} />
      <label className="grid gap-2 text-sm sm:col-span-2">
        Mục tiêu tập luyện
        <textarea
          maxLength={2000}
          rows={2}
          readOnly={!canEdit}
          className={managementControl}
          value={form.trainingGoal}
          onChange={(e) => change('trainingGoal', e.target.value)}
        />
        {errors.trainingGoal && <span role="alert" className="text-xs text-status-danger">{errors.trainingGoal}</span>}
      </label>
      {canEditInjuryNotes && (
        <label className="grid gap-2 text-sm sm:col-span-2">
          Ghi chú chấn thương
          <textarea
            maxLength={2000}
            rows={2}
            readOnly={!canEdit}
            className={managementControl}
            value={form.injuryNotes}
            onChange={(e) => change('injuryNotes', e.target.value)}
          />
          {errors.injuryNotes && <span role="alert" className="text-xs text-status-danger">{errors.injuryNotes}</span>}
        </label>
      )}
      {canEdit && (
        <div className="flex flex-col items-start gap-3 sm:col-span-2">
          <Button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu hồ sơ'}</Button>
        </div>
      )}
    </form>
  )
}
