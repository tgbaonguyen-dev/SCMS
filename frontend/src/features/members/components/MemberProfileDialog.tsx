import { useCallback, useRef, useState, type FormEvent } from 'react'
import { ManagementDialog, DialogActions } from '@/components/management/ManagementDialog'
import { ListState, ManagementSelect } from '@/components/management/ManagementList'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { TextField } from '@/components/ui/TextField'
import { Button } from '@/components/ui/Button'
import { useManagementQuery } from '@/hooks/useManagementQuery'
import { membersApi } from '../api/membersApi'
import { validateMemberProfile } from '../schemas/memberProfile'
import { genderLabels, membershipLabels, type MemberDetail, type MemberProfileInput } from '../types/members'
import { formatDateVn } from '@/utils/date'

export function MemberProfileDialog({ id, canEdit, canViewHealth, onClose, onSaved }: {
  id: string; canEdit: boolean; canViewHealth: boolean; onClose: () => void; onSaved: () => void
}) {
  const load = useCallback(() => membersApi.get(id), [id])
  const { value, pending, error, reload } = useManagementQuery(load)
  const [editing, setEditing] = useState(false)

  if (editing && value && canEdit) {
    return <MemberProfileForm member={value} onClose={() => setEditing(false)} onSaved={() => {
      setEditing(false)
      reload()
      onSaved()
    }} />
  }

  return (
    <ManagementDialog title={value ? value.fullName : 'Hồ sơ thành viên'} onClose={onClose}>
      <ListState pending={pending} error={error} empty={false} reload={reload} />
      {value && !pending && (
        <div className="grid gap-4 text-sm">
          {value.avatarUrl && <img src={value.avatarUrl} alt="" className="size-16 rounded object-cover" />}
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              ['Mã thành viên', value.memberCode], ['Email', value.email],
              ['Số điện thoại', value.phone], ['Ngày sinh', formatDateVn(value.dateOfBirth)],
              ['Giới tính', value.gender ? genderLabels[value.gender] : undefined],
              ['Mục tiêu tập luyện', value.trainingGoal],
              ['Người liên hệ khẩn cấp', value.emergencyContactName],
              ['Số liên hệ khẩn cấp', value.emergencyContactPhone],
            ].map(([label, text]) => (
              <div key={label}><dt className="text-text-muted">{label}</dt><dd className="break-words">{text || '—'}</dd></div>
            ))}
          </dl>
          <DetailSection title="Gói thành viên" items={value.memberships.map((item) =>
            `${item.label} · ${membershipLabels[item.status]}${item.expiresOn ? ` · ${formatDateVn(item.expiresOn)}` : ''}`)} />
          <DetailSection title="Lớp đang học" items={value.classes} />
          <DetailSection title="Đơn thanh toán" items={value.orders.map((order) => `${order.code} · ${order.description}`)} />
          <DetailSection title="Lượt vào" items={value.checkIns.map(formatDateVn)} />
          {canViewHealth && value.healthDeclaration && (
            <section className="grid gap-2 border-t border-border-divider pt-3">
              <h3 className="font-semibold">Thông tin sức khỏe</h3>
              <p className="text-text-secondary">Ghi chú chấn thương: {value.injuryNotes || '—'}</p>
              <DetailSection title="Khai báo sức khỏe" items={value.healthDeclaration.map(({ label, answer }) =>
                `${label}: ${answer === null ? 'Chưa trả lời' : answer ? 'Có' : 'Không'}`)} />
              <DetailSection title="Chỉ số cơ thể" items={(value.measurements ?? []).map((item) =>
                `${formatDateVn(item.measuredOn)} · ${item.weightKg} kg · ${item.heightCm} cm`)} />
            </section>
          )}
          {canEdit && <div><Button onClick={() => setEditing(true)}>Sửa hồ sơ</Button></div>}
        </div>
      )}
    </ManagementDialog>
  )
}

function DetailSection({ title, items }: { title: string; items: string[] }) {
  return <section>
    <h3 className="font-semibold">{title}</h3>
    {items.length ? <ul className="text-text-secondary">{items.map((item, index) =>
      <li key={index}>{item}</li>)}</ul> : <p className="text-text-muted">Chưa có dữ liệu</p>}
  </section>
}

function MemberProfileForm({ member, onClose, onSaved }: {
  member: MemberDetail; onClose: () => void; onSaved: () => void
}) {
  const [form, setForm] = useState<MemberProfileInput>({
    fullName: member.fullName, phone: member.phone ?? '', dateOfBirth: member.dateOfBirth,
    gender: member.gender, trainingGoal: member.trainingGoal, avatarUrl: member.avatarUrl,
    emergencyContactName: member.emergencyContactName, emergencyContactPhone: member.emergencyContactPhone,
  })
  const [errors, setErrors] = useState<Partial<Record<keyof MemberProfileInput, string>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  function update<K extends keyof MemberProfileInput>(key: K, value: MemberProfileInput[K]) {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: undefined }))
  }

  function readPhoto(input: HTMLInputElement) {
    fileInput.current = input
    const file = input.files?.[0]
    if (!file) {
      update('avatarUrl', member.avatarUrl)
      return
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setErrors((previous) => ({ ...previous, avatarUrl: 'Chọn ảnh JPG, PNG hoặc WebP, tối đa 5 MB.' }))
      return
    }
    const reader = new FileReader()
    setReadingPhoto(true)
    reader.onload = () => update('avatarUrl', String(reader.result))
    reader.onerror = () => setErrors((previous) => ({ ...previous, avatarUrl: 'Không đọc được ảnh.' }))
    reader.onloadend = () => setReadingPhoto(false)
    reader.readAsDataURL(file)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (readingPhoto || busy) return
    const next = { ...validateMemberProfile(form), avatarUrl: errors.avatarUrl }
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    setBusy(true)
    setError('')
    try {
      await membersApi.update(member.id, form)
      onSaved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được hồ sơ.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ManagementDialog title="Sửa hồ sơ thành viên" busy={busy || readingPhoto} onClose={onClose}>
      <form noValidate className="grid gap-4" onSubmit={(event) => { void submit(event) }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Họ tên" value={form.fullName} required error={errors.fullName} onChange={(e) => update('fullName', e.target.value)} />
          <TextField label="Email" value={member.email} readOnly />
          <TextField label="Ngày sinh" type="date" value={form.dateOfBirth} required error={errors.dateOfBirth} onChange={(e) => update('dateOfBirth', e.target.value)} />
          <div>
            <ManagementSelect label="Giới tính" value={form.gender} options={[
              { value: '', label: 'Chọn giới tính' }, ...Object.entries(genderLabels).map(([value, label]) => ({ value, label })),
            ]} onChange={(value) => update('gender', value as MemberProfileInput['gender'])} />
            {errors.gender && <p role="alert" className="mt-2 text-xs text-status-danger">{errors.gender}</p>}
          </div>
          <TextField label="Số điện thoại" type="tel" value={form.phone} error={errors.phone} onChange={(e) => update('phone', e.target.value)} />
          <TextField label="Ảnh đại diện" type="file" accept="image/jpeg,image/png,image/webp" disabled={readingPhoto}
            error={errors.avatarUrl} onChange={(e) => readPhoto(e.target)} />
          {errors.avatarUrl && <Button variant="ghost" onClick={() => {
            if (fileInput.current) fileInput.current.value = ''
            update('avatarUrl', member.avatarUrl)
          }}>Bỏ tệp đã chọn</Button>}
          <TextField label="Người liên hệ khẩn cấp" value={form.emergencyContactName} error={errors.emergencyContactName} onChange={(e) => update('emergencyContactName', e.target.value)} />
          <TextField label="Số liên hệ khẩn cấp" type="tel" value={form.emergencyContactPhone} error={errors.emergencyContactPhone} onChange={(e) => update('emergencyContactPhone', e.target.value)} />
        </div>
        <label className="grid gap-2 text-sm">Mục tiêu tập luyện
          <textarea value={form.trainingGoal} rows={3} maxLength={2000}
            onChange={(e) => update('trainingGoal', e.target.value)}
            className="rounded border border-border-strong bg-bg-surface p-3 focus-visible:outline-brand-orange" />
        </label>
        {errors.trainingGoal && <p role="alert" className="text-xs text-status-danger">{errors.trainingGoal}</p>}
        {error && <InlineBanner variant="error" title="Không lưu được hồ sơ" description={error} />}
        <DialogActions busy={busy || readingPhoto} onClose={onClose} label="Lưu hồ sơ" />
      </form>
    </ManagementDialog>
  )
}
