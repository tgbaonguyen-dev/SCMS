import { useCallback, useState, type FormEvent } from 'react'
import { Eye } from 'lucide-react'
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
import { formatDateTimeVn } from '@/utils/date'
import { getEnumMeta, PAYMENT_METHOD_META, TRANSACTION_STATUS_META } from '@/utils/enumLabels'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

const columns = ['Mã đơn', 'Mã giao dịch', 'Phương thức', 'Số tiền', 'Tạo mã QR', 'Thanh toán lúc', 'Trạng thái']
interface TransactionHistoryPageProps {
  portal: 'manager' | 'member'
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function HistoryDetail({ item, manager, onClose }: { item: TransactionHistoryItem; manager: boolean; onClose: () => void }) {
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

  return (
    <ManagementDialog title="Chi Tiết Giao Dịch" compact onClose={onClose}>
      <div className="flex flex-col gap-5">
        {/* Receipt Hero Block */}
        <div className="rounded-[8px] border border-white/[0.09] bg-[#181b25] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-[4px] border border-brand-orange/30 bg-brand-orange/10 px-2.5 py-0.5 font-mono text-[12px] font-semibold tabular-nums text-brand-orange">
              {item.orderCode}
            </span>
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
              <dt className="text-[11px] text-text-muted">Học viên</dt>
              <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-medium text-text-primary">
                <span>{item.memberName}</span>
                <span className="font-mono text-[11px] text-text-muted">{item.memberCode}</span>
              </dd>
            </div>
          )}
          <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
            <dt className="text-[11px] text-text-muted">Tạo đơn lúc</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-text-primary">
              {formatDateTimeVn(item.orderCreatedAt)}
            </dd>
          </div>
          <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
            <dt className="text-[11px] text-text-muted">Thanh toán lúc</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-text-primary">
              {item.paidAt ? formatDateTimeVn(item.paidAt) : '—'}
            </dd>
          </div>
          <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
            <dt className="text-[11px] text-text-muted">Cấp mã QR</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-text-primary">
              {item.qrCreatedAt ? formatDateTimeVn(item.qrCreatedAt) : '—'}
            </dd>
          </div>
          <div className="rounded-[6px] border border-white/[0.07] bg-[#0e1017] px-3.5 py-2.5">
            <dt className="text-[11px] text-text-muted">Mã giao dịch</dt>
            <dd className="mt-0.5 break-all font-mono text-[12px] text-text-primary">
              {item.providerTxnId ?? '—'}
            </dd>
          </div>
        </dl>
      </div>
    </ManagementDialog>
  )
}

export function TransactionHistoryPage({ portal, onNavigate, onLoggedOut }: TransactionHistoryPageProps) {
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<TransactionHistoryFilters>({})
  const [draft, setDraft] = useState<TransactionHistoryFilters>({})
  const [detail, setDetail] = useState<TransactionHistoryItem>()
  const load = useCallback((signal: AbortSignal) => getTransactionHistory(page, MANAGEMENT_PAGE_SIZE, signal, filters), [page, filters])
  const { resource, retry } = useManagementQuery(load)
  const result = resource.status === 'ready' ? resource.data : undefined
  const manager = portal === 'manager'
  const Layout = manager ? ManagerPortalLayout : MemberPortalLayout
  const headers = manager ? [...columns, 'Học viên', 'Thao tác'] : [...columns, 'Thao tác']

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setFilters({ ...draft, keyword: draft.keyword?.trim() })
  }

  return (
    <Layout activeNav="transactions" title={manager ? 'Lịch Sử Giao Dịch & Hoàn Tiền' : 'Lịch Sử Giao Dịch'}
      subtitle={manager ? 'Giao dịch VietQR và tiền mặt của toàn trung tâm.' : 'Giao dịch VietQR và tiền mặt của bạn.'}
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
      {manager && <form className="mb-4 flex flex-wrap items-end gap-3 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md" onSubmit={applyFilters}>
        <label className="grid grow gap-1 text-sm">Tìm giao dịch<input type="search" className={managementControl}
          placeholder="Tên, mã học viên, mã đơn hoặc mã giao dịch" value={draft.keyword ?? ''}
          onChange={event => setDraft({ ...draft, keyword: event.target.value })} /></label>
        <label className="grid gap-1 text-sm">Phương thức<Select className={managementControl} value={draft.method ?? ''}
          onChange={event => setDraft({ ...draft, method: event.target.value })}>
          <option value="">Tất cả</option>{Object.entries(PAYMENT_METHOD_META).map(([code, meta]) => <option key={code} value={code}>{meta.label}</option>)}
        </Select></label>
        <label className="grid gap-1 text-sm">Trạng thái<Select className={managementControl} value={draft.status ?? ''}
          onChange={event => setDraft({ ...draft, status: event.target.value })}>
          <option value="">Tất cả</option>{Object.entries(TRANSACTION_STATUS_META).map(([code, meta]) => <option key={code} value={code}>{meta.label}</option>)}
        </Select></label>
        <label className="grid gap-1 text-sm">Từ ngày<DatePicker className={managementControl} value={draft.fromDate ?? ''} max={draft.toDate}
 onChange={event => setDraft({ ...draft, fromDate: event.target.value })} /></label>
        <label className="grid gap-1 text-sm">Đến ngày<DatePicker className={managementControl} value={draft.toDate ?? ''} min={draft.fromDate}
 onChange={event => setDraft({ ...draft, toDate: event.target.value })} /></label>
        <Button type="submit">Lọc giao dịch</Button>
        <Button variant="ghost" onClick={() => { setDraft({}); setFilters({}); setPage(1) }}>Xóa bộ lọc</Button>
      </form>}
      <ManagementTable label="Danh sách giao dịch" headers={headers} busy={resource.status === 'loading'}
        footer={<ManagementPagination page={page} totalCount={result?.totalCount} onPage={setPage} />}>
        {result?.items.length ? result.items.map((item) => {
          const status = getEnumMeta(TRANSACTION_STATUS_META, item.status)
          return (
            <tr key={JSON.stringify([item.orderCode, item.method, item.transactionCode])} className={managementRow}>
              <th scope="row" className={`${managementCell} whitespace-nowrap font-medium text-text-primary`}>{item.orderCode}</th>
              <td className={`${managementCell} whitespace-nowrap`}>{item.transactionCode ?? '—'}</td>
              <td className={`${managementCell} whitespace-nowrap`}>{getEnumMeta(PAYMENT_METHOD_META, item.method).label}</td>
              <td className={`${managementCell} whitespace-nowrap text-right tabular-nums text-text-primary`}>
                {formatVnd(item.amount)}
                {!item.paidAt && <span className="block text-xs text-text-muted">Yêu cầu</span>}
              </td>
              <td className={`${managementCell} whitespace-nowrap`}>{item.qrCreatedAt ? <time dateTime={item.qrCreatedAt}>{formatDateTimeVn(item.qrCreatedAt)}</time>
                : item.method === 'CASH' ? '—' : 'Chưa ghi nhận'}</td>
              <td className={`${managementCell} whitespace-nowrap`}>{item.paidAt ? <time dateTime={item.paidAt}>{formatDateTimeVn(item.paidAt)}</time> : '—'}</td>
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
          empty="Chưa có giao dịch." unavailable="Chưa thể tải lịch sử giao dịch." />}
      </ManagementTable>
      {manager && (
        <RefundHistoryPanel
          className="mt-5"
          description="Lọc theo ngày chuyển tiền hoàn và nguồn hoàn tiền. Các khoản chờ hoàn nằm ở mục Đối soát."
        />
      )}
      {detail && <HistoryDetail item={detail} manager={manager} onClose={() => setDetail(undefined)} />}
    </Layout>
  )
}
