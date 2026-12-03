import type { ReactNode } from 'react'
import { managementCell, managementRow } from './managementPresentation'
import { Button } from '@/components/ui/Button'
import { MANAGEMENT_PAGE_SIZE, type ManagementResource } from '@/features/management/managementQuery'

type TableResource = ManagementResource<unknown>

export function ManagementHeading({
  title, description, action,
}: { title: string; description: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2">
        <h1 className="font-display text-[30px] font-bold uppercase leading-tight sm:text-[34px]">{title}</h1>
        <p className="max-w-[760px] text-sm leading-relaxed text-text-secondary">{description}</p>
      </div>
      {action}
    </header>
  )
}

export function ManagementTable({
  label, headers, children, footer, busy,
}: {
  label: string
  headers: string[]
  children: ReactNode
  footer?: ReactNode
  busy?: boolean
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded border border-border-divider">
      <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
        <table className="w-full min-w-max border-collapse bg-[#14161b] text-left text-[13px]" aria-busy={busy}>
          <thead className="bg-[#1d2128] text-xs text-text-muted">
            <tr>
              {headers.map((header) => (
                <th key={header} scope="col" className={`${managementCell} font-medium`}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
      {footer}
    </div>
  )
}

export function ManagementTableState({
  columns, resource, unavailable, empty, onRetry, onClear,
}: {
  columns: number
  resource: TableResource
  unavailable: string
  empty: string
  onRetry?: () => void
  onClear?: () => void
}) {
  if (resource.status === 'loading') {
    return (
      <tr>
        <td colSpan={columns} className="px-4 py-6">
          <div role="status">
            <span className="sr-only">Đang tải dữ liệu</span>
            <div className="motion-safe:animate-pulse space-y-3" aria-hidden="true">
              <div className="h-3 w-1/2 rounded bg-bg-elevated" />
              <div className="h-3 w-3/4 rounded bg-bg-elevated" />
              <div className="h-3 w-2/3 rounded bg-bg-elevated" />
            </div>
          </div>
        </td>
      </tr>
    )
  }

  const message = resource.status === 'unavailable' ? unavailable
    : resource.status === 'error' ? resource.message : empty

  return (
    <tr className={managementRow}>
      <td colSpan={columns} className="px-4 py-10">
        <div
          role={resource.status === 'error' ? 'alert' : 'status'}
          className="sticky left-4 flex w-fit max-w-[min(70vw,36rem)] flex-col items-start gap-3 sm:static"
        >
          <p className={resource.status === 'error' ? 'text-status-danger' : undefined}>{message}</p>
          {resource.status === 'error' && onRetry && (
            <Button variant="secondary" onClick={onRetry}>Thử lại</Button>
          )}
          {resource.status === 'ready' && onClear && (
            <Button variant="secondary" onClick={onClear}>Xóa bộ lọc</Button>
          )}
        </div>
      </td>
    </tr>
  )
}

export function ManagementPagination({
  page, totalCount, onPage,
}: { page: number; totalCount?: number; onPage: (page: number) => void }) {
  const end = totalCount === undefined ? 0 : Math.min(page * MANAGEMENT_PAGE_SIZE, totalCount)
  const start = end > 0 ? (page - 1) * MANAGEMENT_PAGE_SIZE + 1 : 0

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-divider bg-bg-elevated px-4 py-3 text-xs text-text-secondary">
      <span>
        {totalCount === undefined ? `${MANAGEMENT_PAGE_SIZE} dòng mỗi trang`
          : `Hiển thị ${start}–${end} trên ${totalCount}`}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="ghost" disabled={totalCount === undefined || page <= 1} onClick={() => onPage(page - 1)}>
          Trang trước
        </Button>
        <span aria-label={`Trang ${page}`}>{page}</span>
        <Button variant="ghost" disabled={totalCount === undefined || end >= totalCount} onClick={() => onPage(page + 1)}>
          Trang sau
        </Button>
      </div>
    </div>
  )
}

export function ManagementFilters<T extends string>({
  label, options, value, onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((option) => (
        <Button
          key={option.value}
          variant={value === option.value ? 'primary' : 'secondary'}
          aria-pressed={value === option.value}
          className="normal-case tracking-normal"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}
