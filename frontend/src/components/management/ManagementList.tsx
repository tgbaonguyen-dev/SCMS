import { useId, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { StatusDot } from '@/components/domain/StatusDot'
import { accountStatusLabels, type AccountStatus } from '@/features/members/types/members'

import { pageSize } from '@/lib/http/pagedResult'

export function ManagementHeading({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 ">
      <h1 className="font-display text-[32px] leading-[1.22] font-bold uppercase">{title}</h1>
      {action}
    </header>
  )
}

export function ManagementSelect({ label, value, options, onChange }: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-2 text-[13px] font-medium">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}
        className="h-[48px] w-full rounded-sm border border-border-strong bg-bg-surface px-3 text-sm focus-visible:outline-brand-orange">
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  )
}

export function AccountStatusDot({ status }: { status: AccountStatus }) {
  const tone = status === 'Active' ? 'success' : status === 'Locked' ? 'danger' : 'warning'
  return <StatusDot tone={tone} label={accountStatusLabels[status]} />
}

export function ManagementTable({ label, columns, children }: {
  label: string; columns: string[]; children: ReactNode
}) {
  return (
    <div tabIndex={0} role="region" aria-label={label}
      className="max-w-full overflow-x-auto rounded border border-white/10 bg-[#14171d]/[0.78] backdrop-blur-[8px] focus-visible:outline-brand-orange">
      <table aria-label={label} className="w-full min-w-[660px] text-left text-sm [&_td]:px-4 [&_td]:py-3">
        <thead className="bg-[#1e222a] text-xs tracking-wide text-text-secondary">
          <tr>{columns.map((title) => <th key={title} scope="col" className="px-4 py-3">{title}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border-divider">{children}</tbody>
      </table>
    </div>
  )
}

export function ListState({ pending, error, empty, reload, clear }: {
  pending: boolean; error: string; empty: boolean; reload: () => void; clear?: () => void
}) {
  if (pending) return <p role="status" className="p-4 text-text-secondary">Đang tải dữ liệu…</p>
  if (error) return <InlineBanner variant="error" title="Không tải được dữ liệu" description={error} actionLabel="Thử lại" onAction={reload} />
  if (empty) return (
    <div className="rounded border border-border-divider bg-bg-surface p-6 text-text-secondary">
      <p>{clear ? 'Không có kết quả phù hợp với bộ lọc.' : 'Chưa có dữ liệu.'}</p>
      {clear && <Button variant="secondary" className="mt-3" onClick={clear}>Xóa bộ lọc</Button>}
    </div>
  )
  return null
}

export function Pagination({ page, total, onChange }: {
  page: number; total: number; onChange: (page: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-text-muted">{total} kết quả · Trang {page}/{pages}</span>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Trang trước</Button>
        <Button variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>Trang sau</Button>
      </div>
    </nav>
  )
}
