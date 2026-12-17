import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react'
import { managementRow } from './managementPresentation'
import { Button } from '@/components/ui/Button'
import { PremiumDivider } from '@/components/ui/PremiumDivider'
import { TableBodySkeleton } from '@/components/ui/Skeleton'
import { MANAGEMENT_PAGE_SIZE, type ManagementResource } from '@/features/management/managementQuery'
import { cn } from '@/utils/cn'

type TableResource = ManagementResource<unknown>

/**
 * Clean minimal page header for management screens (no verbose subtitle prose).
 * `description` prop is kept optional for caller compatibility but intentionally omitted from render.
 */
export function ManagementHeading({
  title, action,
}: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
          {title}
        </h1>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <PremiumDivider />
    </header>
  )
}

export interface TableIconActionProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string
  icon: ReactNode
  tone?: 'default' | 'accent' | 'danger'
}

/**
 * Sleek borderless ghost 32x32 icon-only table row action button.
 * Always sets `aria-label` and `title` so accessibility, tooltips, and Playwright `getByRole('button', { name })` work seamlessly.
 */
export function TableIconAction({
  label,
  icon,
  tone = 'default',
  className,
  type = 'button',
  ...props
}: TableIconActionProps) {
  return (
    <button
      type={type}
      title={props.title ?? label}
      aria-label={props['aria-label'] ?? label}
      className={cn(
        'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-transparent transition-all duration-150 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/70 disabled:cursor-not-allowed disabled:opacity-35',
        tone === 'danger'
          ? 'bg-transparent text-[#8e8e93] hover:bg-status-danger/15 hover:text-status-danger'
          : tone === 'accent'
            ? 'bg-brand-orange/15 text-brand-orange hover:bg-brand-orange hover:text-text-inverse'
            : 'bg-transparent text-[#8e8e93] hover:bg-white/[0.08] hover:text-white',
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  )
}

export function TableActionGroup({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('inline-flex items-center justify-end gap-1 whitespace-nowrap', className)}>
      {children}
    </div>
  )
}

export function ManagementTable({
  label, headers, children, footer, busy, numericHeaders, tableClassName,
}: {
  label: string
  headers: string[]
  numericHeaders?: readonly string[]
  tableClassName?: string
  children: ReactNode
  footer?: ReactNode
  busy?: boolean
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#0e0e0e] shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
      <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
        <table className={cn('w-full border-collapse text-left text-[13px]', tableClassName)} aria-busy={busy}>
          <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
            <tr>
              {headers.map((header, index) => {
                const isActionCol =
                  index === headers.length - 1 &&
                  header.trim().toLowerCase().includes('thao tác')
                return (
                  <th
                    key={header}
                    scope="col"
                    className={cn(
                      'whitespace-nowrap px-5 py-3 font-medium',
                      (isActionCol || numericHeaders?.includes(header)) && 'text-right',
                    )}
                  >
                    {header}
                  </th>
                )
              })}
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
    return <TableBodySkeleton columns={columns} rows={5} />
  }

  const message = resource.status === 'unavailable' ? unavailable
    : resource.status === 'error' ? resource.message : empty

  return (
    <tr className={managementRow}>
      <td colSpan={columns} className="px-5 py-12">
        <div
          role={resource.status === 'error' ? 'alert' : 'status'}
          className="mx-auto flex max-w-md flex-col items-center justify-center gap-3 text-center"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-[#161616] text-text-muted"
          >
            <Inbox className="h-5 w-5" />
          </span>
          <p className={resource.status === 'error' ? 'text-status-danger' : 'text-text-secondary'}>
            {message}
          </p>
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
  if (totalCount === undefined || (page === 1 && totalCount <= MANAGEMENT_PAGE_SIZE)) return null
  const end = Math.min(page * MANAGEMENT_PAGE_SIZE, totalCount)
  const start = Math.min((page - 1) * MANAGEMENT_PAGE_SIZE + 1, end)
  const pageCount = Math.max(1, Math.ceil(totalCount / MANAGEMENT_PAGE_SIZE))
  return (
    <div className="table-pagination flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#0b0b0b] px-4 py-2.5 text-xs text-text-muted">
      <span className="shrink-0 tabular-nums" aria-live="polite">
        Hiển thị {start}–{end} / {totalCount}
      </span>
      <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
        <Button
          variant="ghost"
          className="gap-1 px-2 py-1.5 normal-case tracking-normal"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Trang trước</span>
        </Button>
        <span
          aria-current="page"
          className="whitespace-nowrap rounded-[4px] border border-brand-orange/30 bg-brand-orange/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-brand-orange tabular-nums"
        >
          {page} / {pageCount}
        </span>
        <Button
          variant="ghost"
          className="gap-1 px-2 py-1.5 normal-case tracking-normal"
          disabled={end >= totalCount}
          data-testid="pagination-next"
          onClick={() => onPage(page + 1)}
        >
          <span>Trang sau</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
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
          className="px-4 py-2 normal-case tracking-normal"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}
