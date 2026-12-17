import { filterRow } from '@/components/ui/PortalFilters'
import { TableDetails } from '@/components/management/TableDetails'
import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import {
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
} from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { Select } from '@/components/ui/Select'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'
import { getEnumMeta, REFUND_SOURCE_META } from '@/utils/enumLabels'
import { getRefundHistoryApi } from '../api/receptionBillingApi'
import type { RefundHistoryItemDto, RefundSourceType } from '../types/receptionBilling.types'

const HEADERS = [
  'Nguồn hoàn tiền',
  'Học viên',
  'Số tiền hoàn',
  'Ngày chuyển tiền',
  'Mã tham chiếu',
  'Ghi chú',
  'Người ghi nhận',
]

interface RefundHistoryFilters {
  fromDate: string
  toDate: string
  sourceType: RefundSourceType | ''
}

const NO_FILTERS: RefundHistoryFilters = { fromDate: '', toDate: '', sourceType: '' }

const TONE_CLASS: Record<string, string> = {
  info: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  orange: 'border-brand-orange/30 bg-brand-orange/10 text-brand-orange',
  neutral: 'border-white/[0.12] bg-white/[0.05] text-text-secondary',
}

export interface RefundHistoryPanelProps {
  portal: 'manager' | 'reception'
  /** Change this value (for example after a refund was recorded) to reload the list from page 1. */
  refreshKey?: number
  /** Short line under the title that explains what this list is (and what it is not). */
  description?: string
  className?: string
}

/**
 * Recorded refunds for reception reconciliation, manager transactions and revenue reports.
 * Reads the recorded refunds from the server with date and source filters and server-side pagination.
 * It never shows the queue of refunds that are still waiting to be recorded.
 */
export function RefundHistoryPanel({
  portal,
  refreshKey = 0,
  description = 'Các khoản hoàn tiền đã được ghi nhận, khoản mới nhất ở trên cùng.',
  className,
}: RefundHistoryPanelProps) {
  const { hasPermission } = usePortalPermissionCheck()
  const headers = portal === 'reception'
    ? ['Nguồn hoàn tiền', 'Học viên', 'Số tiền hoàn', 'Ngày chuyển tiền', 'Mã giao dịch hoàn', 'Người ghi nhận']
    : HEADERS
  const canView = hasPermission('refund.record')

  const [draft, setDraft] = useState<RefundHistoryFilters>(NO_FILTERS)
  const [filters, setFilters] = useState<RefundHistoryFilters>(NO_FILTERS)
  // The page belongs to one refresh key and one filter set: a new key or new filters always restart at page 1.
  const [pageState, setPageState] = useState({ key: refreshKey, filters, page: 1 })
  const page = pageState.key === refreshKey && pageState.filters === filters ? pageState.page : 1

  const rangeInvalid = Boolean(draft.fromDate && draft.toDate && draft.fromDate > draft.toDate)
  const hasActiveFilters = Boolean(filters.fromDate || filters.toDate || filters.sourceType)

  // One object per (filters, page, refreshKey): a new refreshKey reloads even when the page and filters are unchanged.
  const request = useMemo(() => ({ filters, page, refreshKey }), [filters, page, refreshKey])
  const load = useCallback(
    (signal: AbortSignal) =>
      getRefundHistoryApi(
        {
          fromDate: request.filters.fromDate || undefined,
          toDate: request.filters.toDate || undefined,
          sourceType: request.filters.sourceType || undefined,
          page: request.page,
          pageSize: MANAGEMENT_PAGE_SIZE,
        },
        signal,
      ),
    [request],
  )
  const { resource, retry } = useManagementQuery(canView ? load : undefined, { auxiliary: true })
  const result = resource.status === 'ready' ? resource.data : undefined
  const items = result?.items ?? []

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    if (rangeInvalid) return
    setFilters({ ...draft })
  }

  function clearFilters() {
    setDraft(NO_FILTERS)
    setFilters(NO_FILTERS)
  }

  return (
    <section
      aria-labelledby="refund-history-title"
      className={`flex flex-col gap-4 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md ${className ?? ''}`}
    >
      <header className="flex flex-col gap-1">
        <h2 id="refund-history-title" className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
          Lịch sử hoàn tiền
        </h2>
        <p className="font-sans text-[13px] text-text-muted">{description}</p>
      </header>

      {!canView ? (
        <p role="status" className="rounded-[8px] border border-white/[0.08] bg-[#0b0d12] px-4 py-6 text-center font-sans text-[13px] text-text-secondary">
          Bạn chưa được cấp quyền xem lịch sử hoàn tiền. Liên hệ Quản lý nếu cần xem mục này.
        </p>
      ) : (
        <>
          <form className={filterRow} onSubmit={applyFilters} aria-label="Bộ lọc lịch sử hoàn tiền">
            <label className="grid gap-1 text-sm">
              Từ ngày
              <DatePicker
                className={managementControl}
                value={draft.fromDate}
                max={draft.toDate || undefined}
                onChange={(event) => setDraft({ ...draft, fromDate: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Đến ngày
              <DatePicker
                className={managementControl}
                value={draft.toDate}
                min={draft.fromDate || undefined}
                onChange={(event) => setDraft({ ...draft, toDate: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Nguồn hoàn tiền
              <Select
                className={managementControl}
                value={draft.sourceType}
                onChange={(event) => setDraft({ ...draft, sourceType: event.target.value as RefundSourceType | '' })}
              >
                <option value="">Tất cả nguồn</option>
                {Object.entries(REFUND_SOURCE_META).map(([code, meta]) => (
                  <option key={code} value={code}>{meta.label}</option>
                ))}
              </Select>
            </label>
            <Button type="submit" disabled={rangeInvalid}>Lọc lịch sử</Button>
            <Button type="button" variant="ghost" onClick={clearFilters}>Xóa bộ lọc</Button>
            {rangeInvalid && (
              <p role="alert" className="basis-full font-sans text-[12px] text-status-danger">
                Ngày bắt đầu không được lớn hơn ngày kết thúc.
              </p>
            )}
          </form>

          <ManagementTable
            label="Danh sách khoản hoàn tiền"
            headers={headers}
            numericHeaders={['Số tiền hoàn']}
            busy={resource.status === 'loading'}
            footer={
              <ManagementPagination
                page={page}
                totalCount={result?.totalCount}
                onPage={(next) => setPageState({ key: refreshKey, filters, page: next })}
              />
            }
          >
            {resource.status === 'ready' && items.length > 0 ? (
              items.map((item) => <RefundHistoryRow key={item.id} item={item} portal={portal} />)
            ) : (
              <ManagementTableState
                columns={headers.length}
                resource={resource}
                unavailable="Chưa thể tải lịch sử hoàn tiền."
                empty={hasActiveFilters
                  ? 'Không có khoản hoàn tiền nào khớp bộ lọc.'
                  : 'Chưa có khoản hoàn tiền nào được ghi nhận.'}
                onRetry={retry}
                onClear={hasActiveFilters ? clearFilters : undefined}
              />
            )}
          </ManagementTable>
        </>
      )}
    </section>
  )
}

function RefundHistoryRow({ item, portal }: { item: RefundHistoryItemDto; portal: RefundHistoryPanelProps['portal'] }) {
  const source = getEnumMeta(REFUND_SOURCE_META, item.sourceType)
  if (portal === 'reception') {
    return (
      <tr className={managementRow}>
        <td className={managementCell}>
          <TableDetails label={item.sourceCode || source.label}>
            <p>{source.label}</p>
            {item.memberCode && <p>Mã học viên: {item.memberCode}</p>}
            <p>Ghi chú: {item.note || '—'}</p>
          </TableDetails>
        </td>
        <td className="whitespace-nowrap">{item.memberName ?? item.memberCode ?? '—'}</td>
        <td className="whitespace-nowrap text-right">{formatVnd(item.amount)}</td>
        <td className="whitespace-nowrap">{formatDateVn(item.transferDate)}</td>
        <td className="max-w-52 wrap-anywhere">{item.referenceCode}</td>
        <td>{item.recordedByName}</td>
      </tr>
    )
  }
  return (
    <tr className={managementRow}>
      <td className={managementCell}>
        <div className="flex min-w-0 flex-col items-start gap-1">
          <span
            className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 font-sans text-[12px] font-semibold ${TONE_CLASS[source.tone] ?? TONE_CLASS.neutral}`}
          >
            {source.label}
          </span>
          <span className="break-words font-mono text-[12px] font-semibold text-brand-orange">
            {item.sourceCode || '—'}
          </span>
        </div>
      </td>
      <td className={managementCell}>
        {item.memberName || item.memberCode ? (
          <div className="flex min-w-0 flex-col">
            <span className="font-medium text-text-primary">{item.memberName ?? '—'}</span>
            <span className="font-mono text-[12px] text-text-muted">{item.memberCode ?? '—'}</span>
          </div>
        ) : (
          <span className="text-text-muted">—</span>
        )}
      </td>
      <td className={`${managementCell} whitespace-nowrap text-right font-semibold tabular-nums text-rose-300`}>
        {formatVnd(item.amount)}
      </td>
      <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(item.transferDate)}</td>
      <td className={`${managementCell} font-mono text-[12px] text-text-primary`}>{item.referenceCode}</td>
      <td className={`${managementCell} max-w-[280px] break-words`}>
        {item.note ? item.note : <span className="text-text-muted">—</span>}
      </td>
      <td className={`${managementCell} whitespace-nowrap`}>{item.recordedByName}</td>
    </tr>
  )
}
