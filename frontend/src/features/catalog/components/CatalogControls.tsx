import { useId, type FormEvent, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'

interface FieldProps {
  label: string
  required?: boolean
  error?: string
  hint?: string
  children: (props: {
    id: string
    'aria-invalid': boolean
    'aria-describedby': string | undefined
    'aria-required': boolean
    className: string
  }) => ReactNode
}

/** Label, hint and error wiring for selects and textareas (inputs use TextField). */
export function CatalogField({ label, required = false, error, hint, children }: FieldProps) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-[13px] font-medium text-text-primary">
        {label}
        {required && <span aria-hidden="true" className="text-brand-orange"> *</span>}
      </label>
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': describedBy || undefined,
        'aria-required': required,
        className: `${managementControl} w-full ${error ? 'border-status-danger' : ''}`,
      })}
      {hint && <p id={`${id}-hint`} className="text-xs text-text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-status-danger">{error}</p>}
    </div>
  )
}

export function CatalogFilterBar({
  label, placeholder, searchText, onSearchText, onSubmit, onClear, children,
}: {
  label: string
  placeholder: string
  searchText: string
  onSearchText: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClear: () => void
  children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <form onSubmit={onSubmit} role="search" className="flex min-w-0 grow basis-[280px] gap-2">
        <input type="search" aria-label={label} placeholder={placeholder} maxLength={150}
          className={`${managementControl} w-full`} value={searchText}
          onChange={(event) => onSearchText(event.target.value)} />
        <Button variant="secondary" type="submit">Tìm</Button>
      </form>
      {children}
      <Button variant="ghost" onClick={onClear}>Xóa bộ lọc</Button>
    </div>
  )
}

export function CatalogWriteError({ message }: { message?: string }) {
  return message
    ? <InlineBanner variant="error" title="Thao tác chưa thành công" description={message} />
    : null
}

export function CatalogStaleRecord({ onReload }: { onReload: () => void }) {
  return <InlineBanner variant="warning" title="Dữ liệu vừa được thay đổi ở nơi khác"
    description="Chưa lưu gì. Tải lại sẽ thay nội dung trong biểu mẫu bằng dữ liệu mới nhất, hãy ghi lại phần cần giữ."
    actionLabel="Tải lại" onAction={onReload} />
}

export function CatalogFormActions({ pending, blocked = false, submitLabel, onCancel }: {
  pending: boolean
  blocked?: boolean
  submitLabel: string
  onCancel: () => void
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" disabled={pending} onClick={onCancel}>Quay lại</Button>
      <Button type="submit" disabled={blocked} isLoading={pending} loadingText="Đang lưu…">{submitLabel}</Button>
    </div>
  )
}
