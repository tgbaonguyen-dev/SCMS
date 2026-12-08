import { useCallback, useState, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { ManagementPagination, ManagementTable, ManagementTableState } from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { getTransactionHistory, type TransactionHistoryFilters, type TransactionHistoryItem } from '@/features/payments/api/paymentsApi'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateTimeVn } from '@/utils/date'
import { getEnumMeta, PAYMENT_METHOD_META, TRANSACTION_STATUS_META } from '@/utils/enumLabels'

const columns = ['Mã đơn', 'Mã giao dịch', 'Phương thức', 'Số tiền', 'Tạo mã QR', 'Thanh toán lúc', 'Trạng thái']
interface TransactionHistoryPageProps {
  portal: 'manager' | 'member'
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function HistoryDetail({ item, manager, onClose }: { item: TransactionHistoryItem; manager: boolean; onClose: () => void }) {
  const fields = [
    ['Mã đơn', item.orderCode],
    ...(manager ? [['Học viên', item.memberName + ' · ' + item.memberCode]] : []),
    ['Thời điểm tạo đơn', formatDateTimeVn(item.orderCreatedAt)],
    ['Thời điểm cấp mã QR', formatDateTimeVn(item.qrCreatedAt)],
    ['Thời điểm thanh toán', formatDateTimeVn(item.paidAt)],
    ['Số tiền', formatVnd(item.amount)],
    ['Phương thức', getEnumMeta(PAYMENT_METHOD_META, item.method).label],
    ['Mã giao dịch nhà cung cấp', item.providerTxnId ?? '—'],
    ['Trạng thái', getEnumMeta(TRANSACTION_STATUS_META, item.status).label],
  ]
  return <ManagementDialog title="Chi tiết giao dịch" compact onClose={onClose}>
    <dl className="divide-y divide-border-default">
      {fields.map(([label, value]) => <div key={label} className="grid gap-1 py-2 sm:grid-cols-2">
        <dt className="text-sm text-text-secondary">{label}</dt>
        <dd className="break-words font-medium">{value}</dd>
      </div>)}
    </dl>
  </ManagementDialog>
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
  const headers = manager ? [...columns, 'Học viên'] : columns

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setFilters({ ...draft, keyword: draft.keyword?.trim() })
  }

  return (
    <Layout activeNav="transactions" title="Lịch sử giao dịch"
      subtitle={manager ? 'Giao dịch VietQR và tiền mặt của toàn trung tâm.' : 'Giao dịch VietQR và tiền mặt của bạn.'}
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
      {manager && <form className="mb-4 flex flex-wrap items-end gap-3" onSubmit={applyFilters}>
        <label className="grid grow gap-1 text-sm">Tìm giao dịch<input type="search" className={managementControl}
          placeholder="Tên, mã học viên, mã đơn hoặc mã giao dịch" value={draft.keyword ?? ''}
          onChange={event => setDraft({ ...draft, keyword: event.target.value })} /></label>
        <label className="grid gap-1 text-sm">Phương thức<select className={managementControl} value={draft.method ?? ''}
          onChange={event => setDraft({ ...draft, method: event.target.value })}>
          <option value="">Tất cả</option>{Object.entries(PAYMENT_METHOD_META).map(([code, meta]) => <option key={code} value={code}>{meta.label}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Trạng thái<select className={managementControl} value={draft.status ?? ''}
          onChange={event => setDraft({ ...draft, status: event.target.value })}>
          <option value="">Tất cả</option>{Object.entries(TRANSACTION_STATUS_META).map(([code, meta]) => <option key={code} value={code}>{meta.label}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Từ ngày<input className={managementControl} type="date" value={draft.fromDate ?? ''} max={draft.toDate}
          onChange={event => setDraft({ ...draft, fromDate: event.target.value })} /></label>
        <label className="grid gap-1 text-sm">Đến ngày<input className={managementControl} type="date" value={draft.toDate ?? ''} min={draft.fromDate}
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
              <th scope="row" className={managementCell}><button type="button" className="font-medium text-brand-orange underline"
                onClick={() => setDetail(item)}>{item.orderCode}</button></th>
              <td className={managementCell}>{item.transactionCode ?? '—'}</td>
              <td className={managementCell}>{getEnumMeta(PAYMENT_METHOD_META, item.method).label}</td>
              <td className={`${managementCell} text-right tabular-nums text-text-primary`}>
                {formatVnd(item.amount)}
                {!item.paidAt && <span className="block text-xs text-text-muted">Yêu cầu</span>}
              </td>
              <td className={managementCell}>{item.qrCreatedAt ? <time dateTime={item.qrCreatedAt}>{formatDateTimeVn(item.qrCreatedAt)}</time>
                : item.method === 'CASH' ? '—' : 'Chưa ghi nhận'}</td>
              <td className={managementCell}>{item.paidAt ? <time dateTime={item.paidAt}>{formatDateTimeVn(item.paidAt)}</time> : '—'}</td>
              <td className={managementCell}><StatusDot tone={status.tone === 'neutral' ? 'muted' : status.tone} label={status.label} /></td>
              {manager && <td className={managementCell}>{item.memberName}<span className="block text-xs text-text-muted">{item.memberCode}</span></td>}
            </tr>
          )
        }) : <ManagementTableState columns={headers.length} resource={resource} onRetry={retry}
          empty="Chưa có giao dịch." unavailable="Chưa thể tải lịch sử giao dịch." />}
      </ManagementTable>
      {detail && <HistoryDetail item={detail} manager={manager} onClose={() => setDetail(undefined)} />}
    </Layout>
  )
}
