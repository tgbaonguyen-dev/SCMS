import { useState, type FormEvent, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { ApiError } from '@/lib/http/httpClient'
import { ManagementDialog } from './ManagementDialog'

const actionLabels = {
  lock: 'Khóa tài khoản',
  unlock: 'Mở khóa tài khoản',
  reset: 'Đặt lại mật khẩu',
}

export type AccountAction = keyof typeof actionLabels

export function AccountActionDialog({
  action,
  accountName,
  requireUnlockReason = false,
  renderConflict,
  onConfirm,
  onClose,
}: {
  action: AccountAction
  accountName: string
  requireUnlockReason?: boolean
  /** Extra content shown under a rejected action, chosen by the server's error code. */
  renderConflict?: (code: string) => ReactNode
  onConfirm: (reason: string) => Promise<void>
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [apiError, setApiError] = useState<string | null>(null)
  const [apiErrorCode, setApiErrorCode] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const needsReason = action === 'lock' || (action === 'unlock' && requireUnlockReason)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const trimmed = reason.trim()
    const length = trimmed.length
    if ((needsReason || (action === 'unlock' && length > 0)) && (length < 5 || length > 500)) {
      setError('Vui lòng nhập lý do (5–500 ký tự).')
      return
    }
    setError('')
    setApiError(null)
    setApiErrorCode('')
    setSubmitting(true)
    try {
      await onConfirm(trimmed)
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : 'Không thể thực hiện thao tác. Vui lòng thử lại.')
      setApiErrorCode(err instanceof ApiError ? err.code : '')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ManagementDialog title={actionLabels[action]} compact onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <p className="text-sm text-text-secondary">
          {action === 'reset'
            ? `Sinh mật khẩu tạm mới cho ${accountName}? Mọi phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi.`
            : action === 'lock'
              ? `Xác nhận khóa tài khoản ${accountName}? Tài khoản bị khóa sẽ không thể đăng nhập và mọi phiên hiện tại sẽ bị thu hồi.`
              : `Xác nhận mở khóa tài khoản ${accountName}?`}
        </p>
        {apiError && (
          <InlineBanner variant="error" title="Thao tác thất bại" description={apiError} />
        )}
        {apiError && renderConflict?.(apiErrorCode)}
        {action !== 'reset' && (
          <TextField
            label={action === 'lock' ? 'Lý do khóa' : requireUnlockReason ? 'Lý do mở khóa' : 'Lý do mở khóa (tùy chọn)'}
            required={needsReason}
            value={reason}
            maxLength={500}
            error={error}
            onChange={(event) => {
              setReason(event.target.value)
              setError('')
              setApiError(null)
            }}
          />
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={submitting}>{submitting ? 'Đang xử lý…' : 'Xác nhận'}</Button>
        </div>
      </form>
    </ManagementDialog>
  )
}
