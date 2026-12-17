import { PortalSearchField, filterPanel, filterRow } from '@/components/ui/PortalFilters'
import { useToast } from '@/hooks/useToast'
import { useCallback, useState, type FormEvent } from 'react'
import { Check, Copy, Eye } from 'lucide-react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { RefundHistoryPanel } from '@/features/payments/components/RefundHistoryPanel'
import { getTransactionHistory, type TransactionHistoryFilters, type TransactionHistoryItem } from '@/features/payments/api/paymentsApi'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateTimeVn, formatDateVn } from '@/utils/date'
import { getEnumMeta, PAYMENT_METHOD_META, TRANSACTION_STATUS_META } from '@/utils/enumLabels'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

const columns = ['Mã đơn', 'Mã giao dịch', 'Phương thức', 'Số tiền']

type TransactionSortKey =
  | 'date_desc'
  | 'date_asc'
  | 'amount_desc'
  | 'amount_asc'
  | 'orderCode_asc'
  | 'orderCode_desc'

const TRANSACTION_SORT_OPTIONS: readonly { key: TransactionSortKey; label: string }[] = [
  { key: 'date_desc', label: 'Thanh toán: Mới nhất' },
  { key: 'date_asc', label: 'Thanh toán: Cũ nhất' },
  { key: 'amount_desc', label: 'Số tiền: Cao → Thấp' },
  { key: 'amount_asc', label: 'Số tiền: Thấp → Cao' },
  { key: 'orderCode_asc', label: 'Mã đơn: A → Z' },
  { key: 'orderCode_desc', label: 'Mã đơn: Z → A' },
]

function sortParamsFor(key: TransactionSortKey): Pick<TransactionHistoryFilters, 'sortBy' | 'sortDir'> {
  switch (key) {
    case 'date_asc':
      return { sortBy: 'date', sortDir: 'asc' }
    case 'amount_desc':
      return { sortBy: 'amount', sortDir: 'desc' }
    case 'amount_asc':
      return { sortBy: 'amount', sortDir: 'asc' }
    case 'orderCode_asc':
      return { sortBy: 'orderCode', sortDir: 'asc' }
    case 'orderCode_desc':
      return { sortBy: 'orderCode', sortDir: 'desc' }
    case 'date_desc':
    default:
      return {}
  }
}

interface TransactionHistoryPageProps {
  portal: 'manager' | 'member'
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function HistoryDetail({ item, manager, onClose }: { item: TransactionHistoryItem; manager: boolean; onClose: () => void }) {
  const [copiedField, setCopiedField] = useState<'orderCode' | 'providerTxnId' | null>(null)
  const { showToast } = useToast()
  const transactionCode = item.providerTxnId ?? item.transactionCode
  const statusMeta = getEnumMeta(TRANSACTION_STATUS_META, item.status)
  const methodMeta = getEnumMeta(PAYMENT_METHOD_META, item.method)
  const statusBadgeClass =
    statusMeta.tone === 'success'
      ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300'
      : statusMeta.tone === 'danger'
        ? 'border-rose-500/30 bg-rose-500/12 text-rose-300'
        : statusMeta.tone === 'warning'
          ? 'border-amber-500/30 bg-amber-500/12 text-amber-300'
          : 'border-white/[0.12] bg-white/[0.05] text-text-secondary'

  function handleCopy(field: 'orderCode' | 'providerTxnId', value: string) {
    if (!navigator.clipboard) {
      showToast({ variant: 'error', title: 'Trình duyệt chưa hỗ trợ sao chép mã. Hãy chọn mã và sao chép thủ công.' })
      return
    }
    void navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopiedField(field)
        window.setTimeout(() => {
          setCopiedField((prev) => (prev === field ? null : prev))
        }, 1600)
      })
      .catch(() => showToast({ variant: 'error', title: 'Không sao chép được mã. Hãy kiểm tra quyền truy cập bộ nhớ tạm.' }))
  }

  return (
    <ManagementDialog title="Chi Tiết Giao Dịch" compact onClose={onClose}>
      <div className="flex flex-col gap-5">
        {/* Receipt Hero Block */}
        <div className="rounded-[8px] border border-white/[0.09] bg-[#181b25] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="rounded-[4px] border border-brand-orange/30 bg-brand-orange/10 px-2.5 py-0.5 font-sans text-xs font-semibold tabular-nums text-brand-orange">
                {item.orderCode}
              </span>
              <button
                type="button"
                onClick={() => handleCopy('orderCode', item.orderCode)}
                aria-label="Sao chép mã đơn"
                title="Sao chép mã đơn"
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border border-white/[0.08] bg-white/[0.03] text-text-muted transition-colors hover:border-brand-orange/40 hover:text-text-primary"
              >
                {copiedField === 'orderCode' ? (
                  <Check className="h-3.5 w-3.5 text-status-success" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
            <span
              className={`inline-flex items-center rounded-[4px] border px-2.5 py-0.5 font-sans text-[12px] font-semibold ${statusBadgeClass}`}
            >
              {statusMeta.label}
            </span>
          </div>

          <p className="mt-4 font-display text-[32px] font-bold leading-none tabular-nums text-text-primary">
            {formatVnd(item.amount)}
          </p>
          <p className="mt-2 font-sans text-[13px] text-text-secondary">{methodMeta.label}</p>
        </div>

        {/* Structured Receipt Metadata */}
        <dl className="grid grid-cols-1 gap-3 border-t border-dashed border-white/[0.12] pt-4 text-[13px] sm:grid-cols-2">
          {manager && (
            <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5 sm:col-span-2">
              <dt className="text-xs text-text-muted">Học viên</dt>
              <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-medium text-text-primary">
                <span>{item.memberName}</span>
                <span className="font-sans text-xs tabular-nums text-text-muted">{item.memberCode}</span>
              </dd>
            </div>
          )}
          <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
            <dt className="text-xs text-text-muted">Tạo đơn lúc</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-text-primary">
              {formatDateTimeVn(item.orderCreatedAt)}
            </dd>
          </div>
          <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
            <dt className="text-xs text-text-muted">Thanh toán lúc</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-text-primary">
              {item.paidAt ? formatDateTimeVn(item.paidAt) : '—'}
            </dd>
          </div>
          {item.qrCreatedAt && (
            <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
              <dt className="text-[11px] text-text-muted">Cấp mã QR</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-text-primary">
                {formatDateTimeVn(item.qrCreatedAt)}
              </dd>
            </div>
          )}
          {!manager && item.transactionCode && item.transactionCode !== transactionCode && (
            <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
              <dt className="text-xs text-text-muted">Mã giao dịch nội bộ</dt>
              <dd className="mt-0.5 break-all">{item.transactionCode}</dd>
            </div>
          )}
          <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
            <dt className="text-xs text-text-muted">Mã giao dịch</dt>
            <dd className="mt-0.5 flex items-center justify-between gap-2 font-sans text-xs tabular-nums text-text-primary">
              <span className="break-all">{transactionCode ?? '—'}</span>
              {transactionCode ? (
                <button
                  type="button"
                  onClick={() => handleCopy('providerTxnId', transactionCode)}
                  aria-label="Sao chép mã giao dịch"
                  title="Sao chép mã giao dịch"
                  className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border border-white/[0.08] bg-white/[0.03] text-text-muted transition-colors hover:border-brand-orange/40 hover:text-text-primary"
                >
                  {copiedField === 'providerTxnId' ? (
                    <Check className="h-3.5 w-3.5 text-status-success" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              ) : null}
            </dd>
          </div>
        </dl>
      </div>
    </ManagementDialog>
  )
}

export function TransactionHistoryPage({ portal, onNavigate, onLoggedOut }: TransactionHistoryPageProps) {
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<TransactionSortKey>('date_desc')
  const [filters, setFilters] = useState<TransactionHistoryFilters>({})
  const [draft, setDraft] = useState<TransactionHistoryFilters>({})
  const [detail, setDetail] = useState<TransactionHistoryItem>()
  const load = useCallback((signal: AbortSignal) => getTransactionHistory(page, MANAGEMENT_PAGE_SIZE, signal, filters), [page, filters])
  const { resource, retry } = useManagementQuery(load)
  const result = resource.status === 'ready' ? resource.data : undefined
  const manager = portal === 'manager'
  const Layout = manager ? ManagerPortalLayout : MemberPortalLayout
  const headers = manager
    ? [...columns, 'Tạo mã QR', 'Thanh toán lúc', 'Trạng thái', 'Học viên', 'Thao tác']
    : ['Mã đơn', 'Phương thức', 'Số tiền', 'Ngày thanh toán', 'Trạng thái', 'Thao tác']

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    const trimmedKeyword = draft.keyword?.trim()
    setFilters({
      ...draft,
      keyword: trimmedKeyword || undefined,
      ...sortParamsFor(sortKey),
    })
  }

  function handleSortChange(nextKey: TransactionSortKey) {
    setSortKey(nextKey)
    setPage(1)
    setFilters((prev) => ({
      keyword: prev.keyword,
      method: prev.method,
      status: prev.status,
      fromDate: prev.fromDate,
      toDate: prev.toDate,
      ...sortParamsFor(nextKey),
    }))
  }

  function clearFilters() {
    setDraft({})
    setSortKey('date_desc')
    setFilters({})
    setPage(1)
  }

  return (
    <Layout activeNav="transactions" title={manager ? 'Lịch Sử Giao Dịch & Hoàn Tiền' : 'Lịch Sử Giao Dịch'}
      subtitle={manager ? 'Giao dịch VietQR và tiền mặt của toàn trung tâm.' : 'Giao dịch VietQR và tiền mặt của bạn.'}
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
      <form className={`${filterPanel} mb-4`} onSubmit={applyFilters}>
        <div className={filterRow}>
          <PortalSearchField label="Tìm giao dịch" data-testid="transaction-search"
            placeholder={manager ? 'Tên, mã học viên, mã đơn hoặc mã giao dịch' : 'Mã đơn hoặc mã giao dịch'}
            value={draft.keyword ?? ''} onChange={event => setDraft({ ...draft, keyword: event.target.value })} />
          <label className="grid min-w-0 flex-[1_1_150px] gap-1 text-sm sm:flex-initial">Phương thức<Select className={`${managementControl} w-full min-w-0`} value={draft.method ?? ''}
            onChange={event => setDraft({ ...draft, method: event.target.value })}>
            <option value="">Tất cả</option>{Object.entries(PAYMENT_METHOD_META).map(([code, meta]) => <option key={code} value={code}>{meta.label}</option>)}
          </Select></label>
          <label className="grid min-w-0 flex-[1_1_140px] gap-1 text-sm sm:flex-initial">Trạng thái<Select className={`${managementControl} w-full min-w-0`} value={draft.status ?? ''}
            onChange={event => setDraft({ ...draft, status: event.target.value })}>
            <option value="">Tất cả</option>{Object.entries(TRANSACTION_STATUS_META).map(([code, meta]) => <option key={code} value={code}>{meta.label}</option>)}
          </Select></label>
        </div>
        <div className={filterRow}>
          <label className="grid min-w-0 flex-[1_1_144px] gap-1 text-sm sm:flex-initial">Từ ngày<DatePicker className={`${managementControl} w-full min-w-0`} value={draft.fromDate ?? ''} max={draft.toDate}
            onChange={event => setDraft({ ...draft, fromDate: event.target.value })} /></label>
          <label className="grid min-w-0 flex-[1_1_144px] gap-1 text-sm sm:flex-initial">Đến ngày<DatePicker className={`${managementControl} w-full min-w-0`} value={draft.toDate ?? ''} min={draft.fromDate}
            onChange={event => setDraft({ ...draft, toDate: event.target.value })} /></label>
          <label className="grid min-w-0 flex-[1_1_180px] gap-1 text-sm sm:flex-initial">Sắp xếp<Select className={`${managementControl} w-full min-w-0`} value={sortKey}
            onChange={event => handleSortChange(event.target.value as TransactionSortKey)}>
            {TRANSACTION_SORT_OPTIONS.map((opt) => <option key={opt.key} value={opt.key}>{opt.label}</option>)}
          </Select></label>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit">Lọc giao dịch</Button>
            <Button type="button" variant="secondary" onClick={clearFilters}>Xóa bộ lọc</Button>
          </div>
        </div>
      </form>
      <ManagementTable label="Danh sách giao dịch" headers={headers} tableClassName="pin-code" numericHeaders={['Số tiền']} busy={resource.status === 'loading'}
        footer={<div data-testid="transaction-pages"><ManagementPagination page={page} totalCount={result?.totalCount} onPage={setPage} /></div>}>
        {result?.items.length ? result.items.map((item) => {
          const status = getEnumMeta(TRANSACTION_STATUS_META, item.status)
          return (
            <tr key={JSON.stringify([item.orderCode, item.method, item.transactionCode])} className={managementRow}>
              <th scope="row" className={`${managementCell} whitespace-nowrap font-medium text-text-primary`}>{item.orderCode}</th>
              {manager && <td className={`${managementCell} whitespace-nowrap`}>{item.transactionCode ?? '—'}</td>}
              <td className={`${managementCell} whitespace-nowrap`}>{getEnumMeta(PAYMENT_METHOD_META, item.method).label}</td>
              <td className={`${managementCell} whitespace-nowrap text-right tabular-nums text-text-primary`}>
                {formatVnd(item.amount)}
                {!item.paidAt && <span className="block text-xs text-text-muted">Yêu cầu</span>}
              </td>
              {manager && <td className={`${managementCell} whitespace-nowrap`}>{item.qrCreatedAt ? <time dateTime={item.qrCreatedAt}>{formatDateTimeVn(item.qrCreatedAt)}</time>
                : item.method === 'CASH' ? '—' : 'Chưa ghi nhận'}</td>}
              <td className={`${managementCell} whitespace-nowrap`}>{item.paidAt ? <time dateTime={item.paidAt}>{manager ? formatDateTimeVn(item.paidAt) : formatDateVn(item.paidAt)}</time> : '—'}</td>
              <td className={`${managementCell} whitespace-nowrap`}><StatusDot tone={status.tone === 'neutral' ? 'muted' : status.tone} label={status.label} /></td>
              {manager && <td className={`${managementCell} whitespace-nowrap`}>{item.memberName}<span className="block text-xs text-text-muted">{item.memberCode}</span></td>}
              <td className={`${managementCell} whitespace-nowrap text-right`}>
                <TableActionGroup>
                  <TableIconAction
                    label={item.orderCode}
                    title={`Xem chi tiết ${item.orderCode}`}
                    icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setDetail(item)}
                  />
                </TableActionGroup>
              </td>
            </tr>
          )
        }) : <ManagementTableState columns={headers.length} resource={resource} onRetry={retry}
          empty={filters.keyword ? "Không có giao dịch khớp từ khóa." : "Chưa có giao dịch."} unavailable="Chưa thể tải lịch sử giao dịch." />}
      </ManagementTable>
      {manager && (
        <RefundHistoryPanel
          portal="manager"
          className="mt-5"
          description="Lọc theo ngày chuyển tiền hoàn và nguồn hoàn tiền. Các khoản chờ hoàn nằm ở mục Đối soát."
        />
      )}
      {detail && <HistoryDetail item={detail} manager={manager} onClose={() => setDetail(undefined)} />}
    </Layout>
  )
}
