import { useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { managementControl } from '@/components/management/managementPresentation'
import { isPastOrTodayDate, isValidFullName } from '@/lib/validation/common'
import { isValidVietnamPhone } from '@/lib/validation/phone'
import { todayIso } from '@/utils/date'

export interface MemberProfileFields {
  fullName: string
  dateOfBirth: string
  gender: string
  phone: string
  trainingGoal: string
  emergencyContactName: string
  emergencyContactPhone: string
}

function validateProfile(fields: MemberProfileFields) {
  const errors: Partial<Record<keyof MemberProfileFields, string>> = {}
  if (!isValidFullName(fields.fullName)) errors.fullName = 'Nhập họ tên từ 2 đến 100 ký tự.'
  if (!isPastOrTodayDate(fields.dateOfBirth)) errors.dateOfBirth = 'Nhập ngày sinh hợp lệ.'
  if (!fields.gender) errors.gender = 'Chọn giới tính.'
  if (fields.phone && !isValidVietnamPhone(fields.phone)) errors.phone = 'Nhập 10 chữ số bắt đầu bằng 0.'
  if (fields.trainingGoal.trim().length > 2000) errors.trainingGoal = 'Tối đa 2.000 ký tự.'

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

export function MemberProfileForm({ profile }: { profile: MemberProfileFields }) {
  const [form, setForm] = useState(profile)
  const [errors, setErrors] = useState<ReturnType<typeof validateProfile>>({})
  const [submitted, setSubmitted] = useState(false)

  function change(field: keyof MemberProfileFields, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }))
    setErrors((previous) => ({ ...previous, [field]: undefined }))
    setSubmitted(false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = validateProfile(form)
    setErrors(nextErrors)
    setSubmitted(Object.keys(nextErrors).length === 0)
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <TextField label="Họ tên" required value={form.fullName} error={errors.fullName} onChange={(e) => change('fullName', e.target.value)} />
      <TextField label="Ngày sinh" type="date" required max={todayIso()} value={form.dateOfBirth} error={errors.dateOfBirth} onChange={(e) => change('dateOfBirth', e.target.value)} />
      <label className="grid gap-2 text-sm">
        Giới tính
        <select
          aria-invalid={Boolean(errors.gender)}
          aria-describedby={errors.gender ? 'scms-member-gender-error' : undefined}
          required
          className={managementControl}
          value={form.gender}
          onChange={(e) => change('gender', e.target.value)}
        >
          <option value="">Chọn giới tính</option>
          <option value="MALE">Nam</option>
          <option value="FEMALE">Nữ</option>
          <option value="OTHER">Khác</option>
        </select>
        {errors.gender && <span role="alert" id="scms-member-gender-error" className="text-xs text-status-danger">{errors.gender}</span>}
      </label>
      <TextField label="Số điện thoại" type="tel" value={form.phone} error={errors.phone} onChange={(e) => change('phone', e.target.value)} />
      <TextField label="Người liên hệ khẩn cấp" value={form.emergencyContactName} error={errors.emergencyContactName} onChange={(e) => change('emergencyContactName', e.target.value)} />
      <TextField label="SĐT người liên hệ khẩn cấp" type="tel" value={form.emergencyContactPhone} error={errors.emergencyContactPhone} onChange={(e) => change('emergencyContactPhone', e.target.value)} />
      <label className="grid gap-2 text-sm sm:col-span-2">
        Mục tiêu tập luyện
        <textarea
          maxLength={2000}
          rows={2}
          className={managementControl}
          value={form.trainingGoal}
          onChange={(e) => change('trainingGoal', e.target.value)}
        />
      </label>
      <div className="flex flex-col items-start gap-3 sm:col-span-2">
        <InlineBanner
          variant={submitted ? 'warning' : 'info'}
          title="Cập nhật hồ sơ chưa khả dụng"
          description="Backend chưa hỗ trợ lưu hồ sơ quản trị. Tải ảnh đại diện đang chờ hợp đồng API."
        />
        <Button type="submit">Lưu hồ sơ</Button>
      </div>
    </form>
  )
}
