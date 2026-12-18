import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Inbox } from 'lucide-react'
import { managementRow } from './managementPresentation'
import { columnDirection, nextColumnSort, useTableSortContext, type ColumnSort, type TableSortState } from './tableSort'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { TableBodySkeleton } from '@/components/ui/Skeleton'
import { MANAGEMENT_PAGE_SIZE, lastPage, type ManagementResource } from '@/features/management/managementQuery'
import { cn } from '@/utils/cn'

type TableResource = ManagementResource<unknown>

/** Compatibility wrapper for screens using the original `action` prop. */
export function ManagementHeading({ title, action }: { title: string; description?: string; action?: ReactNode }) {
  return <PageHeader title={title} actions={action} />
}

export interface TableIconActionProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string
  icon: ReactNode
  tone?: 'default' | 'accent' | 'danger'
}

/**
 * Sleek borderless ghost 36x36 icon-only table row action button.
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
        'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent transition-all duration-150 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/70 disabled:cursor-not-allowed disabled:opacity-35',
        tone === 'danger'
          ? 'bg-transparent text-text-muted hover:bg-status-danger/15 hover:text-status-danger'
          : tone === 'accent'
            ? 'bg-brand-orange/15 text-brand-orange hover:bg-brand-orange hover:text-text-inverse'
            : 'bg-transparent text-text-muted group-hover/row:text-text-primary hover:bg-white/[0.08] hover:text-white',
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
  label, headers, children, footer, busy, stickyActions = false, numericHeaders, tableClassName, scrollClassName,
  columnSorts, sort: sortProp,
}: {
  /** Header label -> how that column sorts. Those headers become buttons that sort the list. */
  columnSorts?: Readonly<Record<string, ColumnSort>>
  /** The sort state of the list. Lists rendered by PaginatedRows get it from there and can leave it out. */
  sort?: TableSortState
  /** A max-height class (e.g. `max-h-[48dvh]`): the rows scroll inside the table while the header and the footer stay in view. */
  scrollClassName?: string
  label: string
  numericHeaders?: readonly string[]
  tableClassName?: string
  headers: readonly (string | { label: string; align?: 'left' | 'right'; className?: string })[]
  children: ReactNode
  footer?: ReactNode
  busy?: boolean
  stickyActions?: boolean
}) {
  const contextSort = useTableSortContext()
  const sort = sortProp ?? contextSort
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-border-default bg-bg-table">
      <div className={cn('overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-orange', scrollClassName && ['overflow-y-auto overscroll-contain', scrollClassName].join(' '))} role="region" aria-label={label} tabIndex={0}>
        <table aria-busy={busy} className={cn(
          'w-full border-separate border-spacing-0 text-left text-sm leading-normal',
          tableClassName,
          scrollClassName && '[&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-bg-table-head',
          stickyActions && [
            '[&_tr>:last-child:not([colspan])]:sticky [&_tr>:last-child:not([colspan])]:right-0',
            '[&_thead_th:last-child]:bg-bg-table-head [&_tbody_td:last-child:not([colspan])]:bg-bg-table',
            '[&_tbody_tr:hover>td:last-child:not([colspan])]:bg-[image:linear-gradient(rgb(255_255_255/0.03),rgb(255_255_255/0.03))]',
          ].join(' '),
        )}>
          <thead className="bg-bg-table-head text-xs text-text-secondary">
            <tr>
              {headers.map((header, index) => {
                const text = typeof header === 'string' ? header : header.label
                const rightAligned = typeof header === 'object' ? header.align === 'right'
                  : (index === headers.length - 1 && /thao tác/i.test(text)) || Boolean(numericHeaders?.includes(text))
                const column = sort ? columnSorts?.[text] : undefined
                const direction = column && sort ? columnDirection(column, sort.value) : null
                return (
                  <th
                    key={text}
                    scope="col"
                    aria-sort={column ? (direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none') : undefined}
                    className={cn(
                      'border-b border-border-divider px-3 py-3 font-semibold sm:px-4',
                      rightAligned && 'text-right',
                      typeof header === 'object' && header.className,
                    )}
                  >
                    {column && sort ? (
                      <SortHeaderButton text={text} direction={direction} rightAligned={rightAligned}
                        onClick={() => sort.onChange(nextColumnSort(column, sort))} />
                    ) : text}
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

function SortHeaderButton({ text, direction, rightAligned, onClick }: {
  text: string
  direction: 'asc' | 'desc' | null
  rightAligned: boolean
  onClick: () => void
}) {
  const Icon = direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ChevronsUpDown
  return (
    <button type="button" onClick={onClick}
      title={direction ? 'Bấm để đổi chiều sắp xếp' : `Sắp xếp theo ${text.toLowerCase()}`}
      className={cn(
        'group/sort -mx-1 inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 font-semibold transition-colors hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-orange',
        rightAligned && 'flex-row-reverse',
        direction ? 'text-text-primary' : 'text-text-secondary',
      )}>
      <span>{text}</span>
      <Icon aria-hidden="true" className={cn('size-3.5 shrink-0',
        direction ? 'text-brand-orange' : 'text-text-muted opacity-40 group-hover/sort:opacity-100')} />
    </button>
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
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border-default bg-bg-elevated text-text-muted"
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

function PageJump({ current, pageCount, onPage }: { current: number; pageCount: number; onPage: (page: number) => void }) {
  const [draft, setDraft] = useState(String(current))
  const commit = () => {
    const next = Number(draft)
    if (Number.isInteger(next) && next >= 1) {
      const target = Math.min(next, pageCount)
      setDraft(String(target))
      if (target !== current) onPage(target)
    } else setDraft(String(current))
  }
  return (
    <label className="flex items-center gap-1.5 px-1 tabular-nums">
      Trang
      <input
        aria-label="Đến trang"
        inputMode="numeric"
        autoComplete="off"
        className="h-8 w-12 rounded-md border border-border-strong bg-bg-surface px-1 text-center text-xs text-text-primary focus-visible:outline-2 focus-visible:outline-brand-orange"
        value={draft}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 5))}
        onBlur={commit}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); commit() } }}
      />
      <span>/ {pageCount}</span>
    </label>
  )
}

export function ManagementPagination({
  page, totalCount, onPage, pageSize = MANAGEMENT_PAGE_SIZE,
}: {
  page: number
  totalCount?: number
  onPage: (page: number) => void
  pageSize?: number
  /** Ignored: the page size is fixed; callers may still pass it until they are cleaned up. */
  onPageSize?: (pageSize: number) => void
  pageSizes?: readonly number[]
}) {
  if (totalCount === undefined) return null
  const pageCount = lastPage(totalCount, pageSize)
  const current = Math.min(page, pageCount)
  const end = Math.min(current * pageSize, totalCount)
  const start = Math.min((current - 1) * pageSize + 1, end)

  return (
    <div className="table-pagination flex flex-wrap items-center justify-between gap-2 border-t border-border-divider bg-bg-table-head px-3 py-2 text-xs text-text-secondary sm:px-4">
      <span className="tabular-nums" aria-live="polite">
        {`Hiển thị ${start}–${end} / ${totalCount}`}
      </span>
      <nav aria-label="Phân trang" className="flex flex-wrap items-center gap-1">
        <Button size="sm" variant="ghost" disabled={current <= 1} onClick={() => onPage(current - 1)}>
          <ChevronLeft className="size-4" aria-hidden="true" />
          Trang trước
        </Button>
        <PageJump key={current} current={current} pageCount={pageCount} onPage={onPage} />
        <Button size="sm" variant="ghost" disabled={current >= pageCount} data-testid="pagination-next"
          onClick={() => onPage(current + 1)}>
          Trang sau
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </nav>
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
          className="grow px-4 py-2 normal-case tracking-normal"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}
