import { useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { isValidEmail, isValidFullName } from '@/lib/validation/common'
import { isValidVietnamPhone } from '@/lib/validation/phone'
import { STAFF_ROLES, type StaffRoleCode } from '../api/staffManagementApi'

export interface StaffDirectoryEntry {
  id: number
  fullName: string
  email: string
  phone?: string
  roleCode: StaffRoleCode
  status: string
  specialty?: string
  assignment?: string
}

export function StaffFormDialog({ staff, onClose }: { staff?: StaffDirectoryEntry; onClose: () => void }) {
  const [fullName, setFullName] = useState(staff?.fullName ?? '')
  const [email, setEmail] = useState(staff?.email ?? '')
  const [phone, setPhone] = useState(staff?.phone ?? '')
  const [role, setRole] = useState(staff?.roleCode ?? '')
  const [submitted, setSubmitted] = useState(false)
  const [showUnavailable, setShowUnavailable] = useState(false)

  const invalidName = !isValidFullName(fullName)
  const invalidEmail = !staff && !isValidEmail(email)
  const invalidPhone = Boolean(phone.trim()) && !isValidVietnamPhone(phone)
  const invalidRole = !Object.hasOwn(STAFF_ROLES, role)
  const valid = !invalidName && !invalidEmail && !invalidPhone && !invalidRole

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    setShowUnavailable(valid)
  }

  return (
    <ManagementDialog title={staff ? 'Sửa nhân sự' : 'Thêm nhân sự'} onClose={onClose}>
      <form noValidate onSubmit={submit} onChange={() => setShowUnavailable(false)} className="flex flex-col gap-4">
        <InlineBanner
          variant={showUnavailable ? 'warning' : 'info'}
          title={showUnavailable ? 'Thông tin chưa được lưu' : 'Thao tác chưa khả dụng'}
          description={staff ? 'Backend chưa có hợp đồng sửa họ tên và số điện thoại nhân sự.'
            : 'Backend chưa triển khai tạo nhân sự và cấp mật khẩu tạm.'}
        />
        <TextField label="Họ tên" required value={fullName} maxLength={100}
          error={submitted && invalidName ? 'Nhập họ tên từ 2 đến 100 ký tự.' : undefined}
          onChange={(event) => setFullName(event.target.value)} />
        <TextField label="Email" type="email" required readOnly={Boolean(staff)} value={email} maxLength={254}
          error={submitted && invalidEmail ? 'Nhập email hợp lệ.' : undefined}
          onChange={(event) => setEmail(event.target.value)} />
        <TextField label="Số điện thoại" type="tel" value={phone}
          error={submitted && invalidPhone ? 'Nhập 10 chữ số bắt đầu bằng 0.' : undefined}
          onChange={(event) => setPhone(event.target.value)} />
        <label className="grid gap-2 text-sm">
          Vai trò <span className="sr-only">(bắt buộc)</span>
          <select
            className={managementControl}
            required
            disabled={Boolean(staff)}
            value={role}
            aria-invalid={submitted && invalidRole}
            aria-describedby={submitted && invalidRole ? 'scms-staff-role-error' : undefined}
            onChange={(event) => setRole(event.target.value as StaffRoleCode | '')}
          >
            <option value="">Chọn vai trò</option>
            {Object.entries(STAFF_ROLES).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
          {submitted && invalidRole && <span id="scms-staff-role-error" role="alert" className="text-xs text-status-danger">Chọn vai trò nhân sự.</span>}
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Quay lại</Button>
          <Button type="submit">Kiểm tra thông tin</Button>
        </div>
      </form>
    </ManagementDialog>
  )
}
