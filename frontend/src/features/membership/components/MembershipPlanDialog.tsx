import { useCallback, useId, useRef, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { TextField } from '@/components/ui/TextField'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { ApiError } from '@/lib/http/httpClient'
import {
  deleteManagedMembershipPlan,
  getManagedMembershipPlan,
  saveManagedMembershipPlan,
  type ManagedMembershipPlan,
} from '../api/membershipPlanManagementApi'

export type MembershipPlanAction =
  | { kind: 'create' }
  | { kind: 'edit' | 'sale' | 'delete'; plan: ManagedMembershipPlan }

function writeError(error: unknown) {
  if (error instanceof ApiError) {
    return Object.values(error.fieldErrors ?? {}).flat().join(' ') || error.message
  }
  return error instanceof Error ? error.message : 'Vui lòng thử lại.'
}

function hasChangedDetails(original: ManagedMembershipPlan, latest: ManagedMembershipPlan) {
  return original.name !== latest.name || original.price !== latest.price ||
    original.durationDays !== latest.durationDays || original.description !== latest.description
}

function PlanForm({
  plan, busy, onSave, onClose,
}: {
  plan?: ManagedMembershipPlan
  busy: boolean
  onSave: (task: () => Promise<unknown>, message: string) => void
  onClose: () => void
}) {
  const descriptionId = useId()
  const [name, setName] = useState(plan?.name ?? '')
  const [price, setPrice] = useState(plan && Number.isSafeInteger(plan.price) ? String(plan.price) : '')
  const [duration, setDuration] = useState(plan ? String(plan.durationDays) : '')
  const [description, setDescription] = useState(plan?.description ?? '')
  const [errors, setErrors] = useState<{ name?: string; price?: string; duration?: string; description?: string }>({})

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const priceVnd = Number(price)
    const fields = {
      name: name.trim().length >= 1 && name.trim().length <= 150 ? undefined : 'Nhập tên gói từ 1 đến 150 ký tự.',
      price: /^\d+$/.test(price) && Number.isSafeInteger(priceVnd) && priceVnd > 0
        ? undefined : 'Nhập giá bằng số nguyên VND từ 1 đến 9.007.199.254.740.991.',
      duration: /^\d+$/.test(duration) && Number(duration) >= 1 && Number(duration) <= 180
        ? undefined : 'Nhập số ngày nguyên từ 1 đến 180.',
      description: description.length <= 2000 ? undefined : 'Mô tả tối đa 2.000 ký tự.',
    }
    setErrors(fields)
    if (Object.values(fields).some(Boolean)) return

    onSave(async () => {
      const latest = plan ? await getManagedMembershipPlan(plan.id) : undefined
      if (plan && latest && hasChangedDetails(plan, latest)) {
        throw new Error('Thông tin gói đã được cập nhật. Hãy đóng biểu mẫu và mở lại gói để xem thay đổi trước khi lưu.')
      }
      await saveManagedMembershipPlan({
        name: name.trim(),
        price: priceVnd,
        durationDays: Number(duration),
        description: description.trim() || null,
        isActive: latest?.isActive ?? true,
      }, plan?.id)
    }, plan ? 'Đã lưu thay đổi gói thành viên.' : 'Đã tạo gói thành viên.')
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label="Tên gói" required maxLength={150} autoFocus placeholder="Ví dụ: Gói 1 tháng" disabled={busy} value={name}
        error={errors.name} onChange={(event) => setName(event.target.value)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Giá (VND)" required inputMode="numeric" placeholder="Ví dụ: 500000"
          rightAdornment={<span className="text-sm text-text-muted">₫</span>} pattern="[0-9]*[1-9][0-9]*" disabled={busy} value={price}
          error={errors.price ?? (plan && !Number.isSafeInteger(plan.price) && !price
            ? 'Giá hiện tại vượt phạm vi số nguyên chính xác của trình duyệt. Nhập giá mới để lưu.'
            : undefined)}
          onChange={(event) => setPrice(event.target.value)} />
        <TextField label="Thời hạn (ngày)" required inputMode="numeric" placeholder="Ví dụ: 30"
          rightAdornment={<span className="text-sm text-text-muted">ngày</span>} disabled={busy} value={duration}
          error={errors.duration} onChange={(event) => setDuration(event.target.value)} />
      </div>
      <div className="grid gap-2">
        <label htmlFor={descriptionId} className="font-sans text-[13px] font-medium text-text-primary">Mô tả</label>
        <textarea id={descriptionId} rows={4} placeholder="Mô tả ngắn về quyền lợi của gói (không bắt buộc)" maxLength={2000} className={managementControl}
          disabled={busy} value={description} aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? `${descriptionId}-error` : undefined}
          onChange={(event) => setDescription(event.target.value)} />
        {errors.description && <p id={`${descriptionId}-error`} role="alert" className="text-sm text-status-danger">{errors.description}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
        <Button type="submit" isLoading={busy}>Lưu gói</Button>
      </div>
    </form>
  )
}

export function MembershipPlanDialog({
  action, onClose, onSaved, onRefresh,
}: {
  action: MembershipPlanAction
  onClose: () => void
  onSaved: (message: string) => void
  onRefresh: () => void
}) {
  const id = action.kind === 'create' ? undefined : action.plan.id
  const load = useCallback((signal: AbortSignal) => getManagedMembershipPlan(id!, signal), [id])
  const detail = useManagementQuery(action.kind === 'edit' ? load : undefined, { auxiliary: true })
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const title = action.kind === 'create' ? 'Tạo gói thành viên'
    : action.kind === 'edit' ? 'Chỉnh sửa gói thành viên'
      : action.kind === 'delete' ? 'Xóa gói thành viên'
        : action.plan.isActive ? 'Ngừng bán gói' : 'Bán lại gói'

  function close() {
    if (!pending.current) onClose()
  }

  async function save(task: () => Promise<unknown>, message: string) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await task()
      onSaved(message)
    } catch (error) {
      setError(writeError(error))
      if (action.kind !== 'create') onRefresh()
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  async function confirm() {
    if (action.kind === 'delete') {
      await save(() => deleteManagedMembershipPlan(action.plan.id), 'Đã xóa gói thành viên.')
    } else if (action.kind === 'sale') {
      const isActive = !action.plan.isActive
      await save(async () => {
        const latest = await getManagedMembershipPlan(action.plan.id)
        if (latest.isActive === isActive) return
        if (!Number.isSafeInteger(latest.price)) {
          throw new ApiError({ status: 400, code: 'UNSAFE_PRICE', message: 'Giá hiện tại vượt phạm vi số nguyên chính xác của trình duyệt.' })
        }
        const { name, price, durationDays, description } = latest
        await saveManagedMembershipPlan({ name, price, durationDays, description, isActive }, latest.id)
      }, isActive ? 'Đã mở bán lại gói thành viên.' : 'Đã ngừng bán gói thành viên.')
    }
  }

  return (
    <ManagementDialog title={title} size={action.kind === 'sale' || action.kind === 'delete' ? 'compact' : 'standard'} onClose={close}>
      <div className="space-y-4" aria-busy={busy}>
        {error && <InlineBanner variant="error" title="Không thể lưu thay đổi" description={error} />}
        {action.kind === 'create' && <PlanForm busy={busy} onClose={close} onSave={save} />}
        {action.kind === 'edit' && detail.resource.status === 'loading' && (
          <DetailPanelSkeleton sections={2} label="Đang tải chi tiết gói…" />
        )}
        {detail.resource.status === 'ready' &&
          <PlanForm plan={detail.resource.data} busy={busy} onClose={close} onSave={save} />}
        {detail.resource.status === 'error' &&
          <InlineBanner variant="error" title="Không tải được gói" description={detail.resource.message}
            actionLabel="Thử lại" onAction={detail.retry} />}
        {(action.kind === 'delete' || action.kind === 'sale') && (
          <>
            <p className="break-words text-sm text-text-secondary">
              {action.kind === 'delete'
                ? `Xóa “${action.plan.name}” khỏi danh mục? Chỉ gói chưa có bản ghi thành viên mới được xóa.`
                : action.plan.isActive
                  ? `Ngừng bán “${action.plan.name}”? Các lượt mua mới sẽ bị chặn. Gói đã mua vẫn có hiệu lực theo thời hạn của gói đó.`
                  : `Đưa “${action.plan.name}” trở lại danh mục đang bán?`}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" autoFocus disabled={busy} onClick={close}>Hủy</Button>
              <Button isLoading={busy} onClick={() => void confirm()}>{title}</Button>
            </div>
          </>
        )}
      </div>
    </ManagementDialog>
  )
}
