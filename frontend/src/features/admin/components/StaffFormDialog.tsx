import { Checkbox } from '@/components/ui/Checkbox'
import { listAll, listSports } from '@/features/catalog/api/catalogApi'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { ApiError } from '@/lib/http/httpClient'
import { isValidEmail, isValidFullName } from '@/lib/validation/common'
import { isValidVietnamPhone } from '@/lib/validation/phone'
import {
  createManagedStaff,
  STAFF_ROLES,
  updateManagedStaff,
  type StaffDirectoryEntry,
  type StaffRoleCode,
} from '../api/staffManagementApi'
import { Select } from '@/components/ui/Select'

export type { StaffDirectoryEntry }

function loadSports(signal: AbortSignal) {
  return listAll(listSports, signal)
}

function TeachingSports({ ids, onChange }: { ids: number[]; onChange: (ids: number[]) => void }) {
  const { resource, retry } = useManagementQuery(loadSports, { auxiliary: true })
  if (resource.status === 'loading') return <p>Đang tải bộ môn…</p>
  if (resource.status === 'error') return <InlineBanner variant="error" title="Không tải được bộ môn"
    description={resource.message} actionLabel="Thử lại" onAction={retry} />
  if (resource.status !== 'ready') return <p>Chưa tải được bộ môn.</p>
  return (
    <fieldset className="space-y-2 text-sm" data-testid="coach-sports">
      <legend className="font-semibold">Bộ môn giảng dạy</legend>
      <p className="text-text-muted">Áp dụng cho cả dạy chính và dạy thay.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {resource.data.filter(s => s.status === 'ACTIVE' || ids.includes(s.id)).map(s => (
          <label key={s.id} className="flex min-h-11 items-center gap-2 rounded border border-border-divider px-3">
            <Checkbox data-testid={`coach-sport-${s.id}`} checked={ids.includes(s.id)} onChange={event => onChange(event.target.checked
              ? [...ids, s.id] : ids.filter(id => id !== s.id))} />
            {s.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function StaffFormDialog({
  staff,
  onClose,
  onSaved,
}: {
  staff?: StaffDirectoryEntry
  onClose: () => void
  onSaved: (temporaryPassword?: { staffName: string; email: string; password: string }) => void
}) {
  const [fullName, setFullName] = useState(staff?.fullName ?? '')
  const [email, setEmail] = useState(staff?.email ?? '')
  const [phone, setPhone] = useState(staff?.phone ?? '')
  const [role, setRole] = useState<StaffRoleCode | ''>(staff?.roleCode ?? '')
  const [sportIds, setSportIds] = useState<number[]>(staff?.sportIds ?? [])
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  const invalidName = !isValidFullName(fullName)
  const invalidEmail = !staff && !isValidEmail(email)
  const invalidPhone = Boolean(phone.trim()) && !isValidVietnamPhone(phone)
  const invalidRole = !Object.hasOwn(STAFF_ROLES, role)
  const valid = !invalidName && !invalidEmail && !invalidPhone && !invalidRole

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    setApiError(null)
    if (!valid || saving) return

    setSaving(true)
    try {
      const normalizedPhone = phone.trim() || undefined
      if (staff) {
        await updateManagedStaff(staff.id, {
          fullName: fullName.trim(),
          phone: normalizedPhone,
          sportIds: role === 'COACH' ? sportIds : undefined,
        })
        onSaved()
      } else {
        const res = await createManagedStaff({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: normalizedPhone,
          sportIds: role === 'COACH' ? sportIds : undefined,
          roleCode: role as StaffRoleCode,
        })
        onSaved({
          staffName: res.staff.fullName,
          email: res.staff.email,
          password: res.temporaryPassword,
        })
      }
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : 'Không thể lưu thông tin nhân sự. Vui lòng thử lại.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ManagementDialog size="standard" title={staff ? 'Sửa nhân sự' : 'Thêm nhân sự'} onClose={onClose}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {apiError && (
          <InlineBanner variant="error" title="Không thể lưu nhân sự" description={apiError} />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Họ tên" required value={fullName} maxLength={100}
            error={submitted && invalidName ? 'Nhập họ tên từ 2 đến 100 ký tự.' : undefined}
            onChange={(event) => { setFullName(event.target.value); setApiError(null) }} />
          <TextField label="Email" type="email" required readOnly={Boolean(staff)} value={email} maxLength={254}
            error={submitted && invalidEmail ? 'Nhập email hợp lệ.' : undefined}
            onChange={(event) => { setEmail(event.target.value); setApiError(null) }} />
          <TextField label="Số điện thoại" type="tel" value={phone}
            error={submitted && invalidPhone ? 'Nhập 10 chữ số bắt đầu bằng 0.' : undefined}
            onChange={(event) => { setPhone(event.target.value); setApiError(null) }} />
          <label className="grid gap-2 text-sm">
            Vai trò <span className="sr-only">(bắt buộc)</span>
            <Select
              className={managementControl}
              required
              disabled={Boolean(staff)}
              value={role}
              aria-invalid={submitted && invalidRole}
              aria-describedby={submitted && invalidRole ? 'scms-staff-role-error' : undefined}
              onChange={(event) => { setRole(event.target.value as StaffRoleCode | ''); setApiError(null) }}
            >
              <option value="">Chọn vai trò</option>
              {Object.entries(STAFF_ROLES).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </Select>
            {submitted && invalidRole && <span id="scms-staff-role-error" role="alert" className="text-xs text-status-danger">Chọn vai trò nhân sự.</span>}
          </label>
        </div>
        {role === 'COACH' && <TeachingSports ids={sportIds} onChange={setSportIds} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={saving} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu'}</Button>
        </div>
      </form>
    </ManagementDialog>
  )
}
