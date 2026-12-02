import { useState, type FormEvent } from 'react'
import { DialogActions, ManagementDialog } from '@/components/management/ManagementDialog'
import { ManagementSelect } from '@/components/management/ManagementList'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { TextField } from '@/components/ui/TextField'
import { ApiError } from '@/lib/http/httpClient'
import { staffApi } from '../api/adminApi'
import { validateStaff } from '../schemas/staffForm'
import { staffRoleLabels, type StaffInput, type StaffRow } from '../types/staff'

export function StaffFormDialog({ staff, onClose, onSaved }: {
  staff?: StaffRow
  onClose: () => void
  onSaved: (temporaryPassword?: string) => void
}) {
  const [form, setForm] = useState<StaffInput>({
    fullName: staff?.fullName ?? '', email: staff?.email ?? '',
    phone: staff?.phone ?? '', roleCode: staff?.roleCode ?? 'COACH',
  })
  const [errors, setErrors] = useState<Partial<Record<keyof StaffInput, string>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function update<K extends keyof StaffInput>(key: K, value: StaffInput[K]) {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: undefined }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const validation = validateStaff(form, Boolean(staff))
    setErrors(validation)
    if (Object.keys(validation).length) return
    setBusy(true)
    setError('')
    try {
      if (staff) {
        await staffApi.update(staff.id, { fullName: form.fullName, phone: form.phone })
        onSaved()
      } else {
        const { temporaryPassword } = await staffApi.create(form)
        onSaved(temporaryPassword)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được nhân sự.')
      if (cause instanceof ApiError && cause.fieldErrors?.email) setErrors({ email: cause.fieldErrors.email[0] })
    } finally {
      setBusy(false)
    }
  }

  return (
    <ManagementDialog title={staff ? 'Sửa nhân sự' : 'Thêm nhân sự'} busy={busy} onClose={onClose}>
      <form noValidate className="grid gap-4" onSubmit={(event) => { void submit(event) }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Họ tên" required value={form.fullName} error={errors.fullName}
            onChange={(event) => update('fullName', event.target.value)} />
          <TextField label="Email" required type="email" value={form.email} error={errors.email}
            readOnly={Boolean(staff)} onChange={(event) => update('email', event.target.value)} />
          <TextField label="Số điện thoại" type="tel" value={form.phone} error={errors.phone}
            onChange={(event) => update('phone', event.target.value)} />
          {staff ? <TextField label="Vai trò" value={staffRoleLabels[staff.roleCode]} readOnly /> :
            <ManagementSelect label="Vai trò" value={form.roleCode}
              options={Object.entries(staffRoleLabels).map(([value, label]) => ({ value, label }))}
              onChange={(value) => update('roleCode', value as StaffInput['roleCode'])} />}
        </div>
        {error && <InlineBanner variant="error" title="Không lưu được nhân sự" description={error} />}
        <DialogActions busy={busy} onClose={onClose} label="Lưu nhân sự" />
      </form>
    </ManagementDialog>
  )
}
