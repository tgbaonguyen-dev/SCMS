import { ToolbarField } from '@/components/management/ToolbarControls'
import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Eye } from 'lucide-react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementTable,
  ManagementTableState,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { PaginatedRows, type RowSort } from '@/components/management/PaginatedRows'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { Select } from '@/components/ui/Select'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'
import { getEnumMeta, REFUND_SOURCE_META } from '@/utils/enumLabels'
import { getRefundHistoryApi } from '../api/receptionBillingApi'
import type { RefundHistoryItemDto, RefundSourceType } from '../types/receptionBilling.types'

const HEADERS = [
  'Nguồn hoàn tiền',
  'Học viên',
  { label: 'Số tiền hoàn', align: 'right' as const },
  'Ngày chuyển tiền',
  'Người ghi nhận',
  { label: 'Thao tác', align: 'right' as const },
]

const SORTS: readonly RowSort<RefundHistoryItemDto>[] = [
  { key: 'newest', label: 'Ngày chuyển: mới nhất', compare: (a, b) => b.transferDate.localeCompare(a.transferDate) || b.id - a.id },
  { key: 'oldest', label: 'Ngày chuyển: cũ nhất', compare: (a, b) => a.transferDate.localeCompare(b.transferDate) || a.id - b.id },
  { key: 'amount-desc', label: 'Số tiền: cao → thấp', compare: (a, b) => b.amount - a.amount },
  { key: 'amount-asc', label: 'Số tiền: thấp → cao', compare: (a, b) => a.amount - b.amount },
  { key: 'member', label: 'Học viên A → Z', compare: (a, b) => (a.memberName ?? '').localeCompare(b.memberName ?? '', 'vi') },
  { key: 'member-desc', label: 'Học viên Z → A', compare: (a, b) => (b.memberName ?? '').localeCompare(a.memberName ?? '', 'vi') },
]

const COLUMN_SORTS = {
  'Học viên': { asc: 'member', desc: 'member-desc' },
  'Số tiền hoàn': { asc: 'amount-asc', desc: 'amount-desc', first: 'desc' as const },
  'Ngày chuyển tiền': { asc: 'oldest', desc: 'newest', first: 'desc' as const },
}

const REFUND_FETCH_PAGE_SIZE = 100

interface RefundHistoryFilters {
  fromDate: string
  toDate: string
  sourceType: RefundSourceType | ''
}

const NO_FILTERS: RefundHistoryFilters = { fromDate: '', toDate: '', sourceType: '' }

export interface RefundHistoryPanelProps {
  portal: 'manager' | 'reception'
  /** Change this value (for example after a refund was recorded) to reload the list. */
  refreshKey?: number
  /** Short line under the title that explains what this list is (and what it is not). */
  description?: string
  className?: string
}

/**
 * Recorded refunds for reception reconciliation and manager transactions.
 * The date and source filters run on the server; search, sort and paging run on the complete list so they
 * behave like every other management table. Secondary values live in the detail dialog.
 */
export function RefundHistoryPanel({
  description = 'Các khoản hoàn tiền đã được ghi nhận, khoản mới nhất ở trên cùng.',
  className,
  refreshKey = 0,
}: RefundHistoryPanelProps) {
  const { hasPermission } = usePortalPermissionCheck()
  const canView = hasPermission('refund.record')

  const [draft, setDraft] = useState<RefundHistoryFilters>(NO_FILTERS)
  const [filters, setFilters] = useState<RefundHistoryFilters>(NO_FILTERS)
  const [selected, setSelected] = useState<RefundHistoryItemDto | null>(null)

  const rangeInvalid = Boolean(draft.fromDate && draft.toDate && draft.fromDate > draft.toDate)
  const hasActiveFilters = Boolean(filters.fromDate || filters.toDate || filters.sourceType)

  const request = useMemo(() => ({ filters, refreshKey }), [filters, refreshKey])
  const load = useCallback(
    async (signal: AbortSignal) => {
      const all: RefundHistoryItemDto[] = []
      for (let page = 1; ; page += 1) {
        const result = await getRefundHistoryApi(
          {
            fromDate: request.filters.fromDate || undefined,
            toDate: request.filters.toDate || undefined,
            sourceType: request.filters.sourceType || undefined,
            page,
            pageSize: REFUND_FETCH_PAGE_SIZE,
          },
          signal,
        )
        all.push(...result.items)
        if (!result.items.length || all.length >= result.totalCount) return all
      }
    },
    [request],
  )
  const { resource, retry } = useManagementQuery(canView ? load : undefined, { auxiliary: true })
  const items = resource.status === 'ready' ? resource.data : []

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
      className={`flex flex-col gap-4 rounded-xl border border-border-default bg-bg-card p-5 backdrop-blur-md ${className ?? ''}`}
    >
      <header className="flex flex-col gap-1">
        <h2 id="refund-history-title" className="font-sans text-[17px] font-bold tracking-[-0.01em] text-text-primary">
          Lịch sử hoàn tiền
        </h2>
        <p className="font-sans text-[13px] text-text-muted">{description}</p>
      </header>

      {!canView ? (
        <p role="status" className="rounded-xl border border-border-default bg-bg-surface px-4 py-6 text-center font-sans text-[13px] text-text-secondary">
          Bạn chưa được cấp quyền xem lịch sử hoàn tiền. Liên hệ Quản lý nếu cần xem mục này.
        </p>
      ) : (
        <>
          <form className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3" onSubmit={applyFilters} aria-label="Bộ lọc lịch sử hoàn tiền">
            <ToolbarField label="Từ ngày">
              <DatePicker aria-label="Từ ngày" className={managementControl} value={draft.fromDate}
                max={draft.toDate || undefined} onChange={(event) => setDraft({ ...draft, fromDate: event.target.value })} />
            </ToolbarField>
            <ToolbarField label="Đến ngày">
              <DatePicker aria-label="Đến ngày" className={managementControl} value={draft.toDate}
                min={draft.fromDate || undefined} onChange={(event) => setDraft({ ...draft, toDate: event.target.value })} />
            </ToolbarField>
            <ToolbarField label="Nguồn hoàn tiền">
              <Select aria-label="Nguồn hoàn tiền" className={managementControl} value={draft.sourceType}
                onChange={(event) => setDraft({ ...draft, sourceType: event.target.value as RefundSourceType | '' })}>
                <option value="">Tất cả nguồn</option>
                {Object.entries(REFUND_SOURCE_META).map(([code, meta]) => (
                  <option key={code} value={code}>{meta.label}</option>
                ))}
              </Select>
            </ToolbarField>
            <div className="flex items-center gap-2">
              <Button type="submit" variant="secondary" disabled={rangeInvalid}>Lọc lịch sử</Button>
              <Button type="button" variant="ghost" onClick={clearFilters}
                disabled={!hasActiveFilters && !draft.fromDate && !draft.toDate && !draft.sourceType}>Xóa bộ lọc</Button>
            </div>
            {rangeInvalid && (
              <p role="alert" className="basis-full text-sm text-status-danger">
                Ngày bắt đầu không được lớn hơn ngày kết thúc.
              </p>
            )}
          </form>

          <PaginatedRows
            rows={items}
            resetKey={`${filters.fromDate}|${filters.toDate}|${filters.sourceType}|${refreshKey}`}
            sorts={SORTS}
            sortInHeaders
            searchLabel="Tìm khoản hoàn tiền"
            searchPlaceholder="Tìm theo học viên, mã nguồn, mã tham chiếu, ghi chú…"
            searchText={(item) => [
              getEnumMeta(REFUND_SOURCE_META, item.sourceType).label, item.sourceCode, item.memberName, item.memberCode,
              item.referenceCode, item.note, item.recordedByName,
            ].filter(Boolean).join(' ')}
          >
            {(visible, pagination) => (
              <ManagementTable
                label="Danh sách khoản hoàn tiền"
                headers={HEADERS}
                columnSorts={COLUMN_SORTS}
                busy={resource.status === 'loading'}
                footer={pagination}
              >
                {resource.status === 'ready' && visible.length > 0 ? (
                  visible.map((item) => <RefundHistoryRow key={item.id} item={item} onOpen={() => setSelected(item)} />)
                ) : (
                  <ManagementTableState
                    columns={HEADERS.length}
                    resource={resource.status === 'ready' && items.length > 0 ? { status: 'ready', data: [] } : resource}
                    unavailable="Chưa thể tải lịch sử hoàn tiền."
                    empty={hasActiveFilters || items.length > 0
                      ? 'Không có khoản hoàn tiền nào khớp bộ lọc.'
                      : 'Chưa có khoản hoàn tiền nào được ghi nhận.'}
                    onRetry={retry}
                    onClear={hasActiveFilters ? clearFilters : undefined}
                  />
                )}
              </ManagementTable>
            )}
          </PaginatedRows>
        </>
      )}

      {selected && <RefundDetailDialog item={selected} onClose={() => setSelected(null)} />}
    </section>
  )
}

function RefundHistoryRow({ item, onOpen }: { item: RefundHistoryItemDto; onOpen: () => void }) {
  const source = getEnumMeta(REFUND_SOURCE_META, item.sourceType)
  return (
    <tr className={managementRow}>
      <td className={`${managementCell} whitespace-nowrap`}>{source.label}</td>
      <td className={`${managementCell} whitespace-nowrap font-medium text-text-primary`}>{item.memberName ?? '—'}</td>
      <td className={`${managementCell} whitespace-nowrap text-right tabular-nums text-text-primary`}>{formatVnd(item.amount)}</td>
      <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(item.transferDate)}</td>
      <td className={`${managementCell} whitespace-nowrap`}>{item.recordedByName}</td>
      <td className={`${managementCell} whitespace-nowrap text-right`}>
        <TableActionGroup>
          <TableIconAction
            label={`Chi tiết khoản hoàn ${item.referenceCode}`}
            aria-label={`Chi tiết khoản hoàn ${item.referenceCode}`}
            icon={<Eye className="h-4 w-4" aria-hidden="true" />}
            onClick={onOpen}
          />
        </TableActionGroup>
      </td>
    </tr>
  )
}

function RefundDetailDialog({ item, onClose }: { item: RefundHistoryItemDto; onClose: () => void }) {
  const source = getEnumMeta(REFUND_SOURCE_META, item.sourceType)
  const facts: [string, string][] = [
    ['Nguồn hoàn tiền', source.label],
    ['Mã nguồn', item.sourceCode || '—'],
    ['Học viên', item.memberName ?? '—'],
    ['Mã học viên', item.memberCode ?? '—'],
    ['Số tiền hoàn', formatVnd(item.amount)],
    ['Ngày chuyển tiền', formatDateVn(item.transferDate)],
    ['Mã tham chiếu', item.referenceCode],
    ['Người ghi nhận', item.recordedByName],
    ['Ghi chú', item.note || '—'],
  ]
  return (
    <ManagementDialog
      title="Chi tiết khoản hoàn tiền"
      compact
      onClose={onClose}
      footer={<Button type="button" variant="secondary" onClick={onClose}>Đóng</Button>}
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-3 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-text-muted">{label}</dt>
            <dd className="wrap-anywhere text-text-primary">{value}</dd>
          </div>
        ))}
      </dl>
    </ManagementDialog>
  )
}
