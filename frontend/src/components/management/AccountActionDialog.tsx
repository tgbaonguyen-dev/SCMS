import { useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { ManagementDialog } from './ManagementDialog'

const actionLabels = {
  lock: 'Khóa tài khoản',
  unlock: 'Mở khóa tài khoản',
  reset: 'Đặt lại mật khẩu',
}

export type AccountAction = keyof typeof actionLabels

export function AccountActionDialog({
  action, accountName, onClose,
}: { action: AccountAction; accountName: string; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const length = reason.trim().length
    if ((action === 'lock' || length > 0) && (length < 5 || length > 500)) {
      setError('Vui lòng nhập lý do (5–500 ký tự).')
      return
    }
    setError('')
    setSubmitted(true)
  }

  return (
    <ManagementDialog title={actionLabels[action]} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <p className="text-sm text-text-secondary">{accountName}</p>
        <InlineBanner
          variant={submitted ? 'warning' : 'info'}
          title="Thao tác chưa khả dụng"
          description="Backend chưa hỗ trợ thao tác này."
        />
        {action !== 'reset' && (
          <TextField
            label={action === 'lock' ? 'Lý do khóa' : 'Lý do mở khóa (tùy chọn)'}
            required={action === 'lock'}
            value={reason}
            maxLength={500}
            error={error}
            onChange={(event) => {
              setReason(event.target.value)
              setError('')
            }}
          />
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Quay lại</Button>
          <Button type="submit">Xác nhận</Button>
        </div>
      </form>
    </ManagementDialog>
  )
}
