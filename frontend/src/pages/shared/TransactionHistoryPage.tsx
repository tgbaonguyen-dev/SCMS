import { useCallback, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementPagination, ManagementTable, ManagementTableState } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { getTransactionHistory } from '@/features/payments/api/paymentsApi'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateTimeVn } from '@/utils/date'
import { transactionMethods, transactionStatuses } from '@/utils/enumLabels'

const headers = ['Mã đơn', 'Mã giao dịch', 'Phương thức', 'Số tiền', 'Tạo mã QR', 'Thanh toán lúc', 'Trạng thái']

interface TransactionHistoryPageProps {
  portal: 'manager' | 'member'
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}

export function TransactionHistoryPage({ portal, onNavigate, onLoggedOut }: TransactionHistoryPageProps) {
  const [page, setPage] = useState(1)
  const load = useCallback((signal: AbortSignal) => getTransactionHistory(page, MANAGEMENT_PAGE_SIZE, signal), [page])
  const { resource, retry } = useManagementQuery(load)
  const result = resource.status === 'ready' ? resource.data : undefined
  const manager = portal === 'manager'
  const Layout = manager ? ManagerPortalLayout : MemberPortalLayout

  return (
    <Layout activeNav="transactions" title="Lịch sử giao dịch"
      subtitle={manager ? 'Giao dịch VietQR và tiền mặt của toàn trung tâm.' : 'Giao dịch VietQR và tiền mặt của bạn.'}
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
      <ManagementTable label="Danh sách giao dịch" headers={headers} busy={resource.status === 'loading'}
        footer={<ManagementPagination page={page} totalCount={result?.totalCount} onPage={setPage} />}>
        {result?.items.length ? result.items.map((item) => {
          const status = transactionStatuses[item.status]
          return (
            <tr key={JSON.stringify([item.orderCode, item.method, item.transactionCode])} className={managementRow}>
              <th scope="row" className={`${managementCell} font-medium text-text-primary`}>{item.orderCode}</th>
              <td className={managementCell}>{item.transactionCode ?? '—'}</td>
              <td className={managementCell}>{transactionMethods[item.method]}</td>
              <td className={`${managementCell} text-right tabular-nums text-text-primary`}>
                {formatVnd(item.amount)}
                {!item.paidAt && <span className="block text-xs text-text-muted">Yêu cầu</span>}
              </td>
              <td className={managementCell}>{item.qrCreatedAt ? <time dateTime={item.qrCreatedAt}>{formatDateTimeVn(item.qrCreatedAt)}</time>
                : item.method === 'CASH' ? '—' : 'Chưa ghi nhận'}</td>
              <td className={managementCell}>{item.paidAt ? <time dateTime={item.paidAt}>{formatDateTimeVn(item.paidAt)}</time> : '—'}</td>
              <td className={managementCell}><StatusDot tone={status?.tone} label={status?.label ?? 'Chưa xác định'} /></td>
            </tr>
          )
        }) : <ManagementTableState columns={headers.length} resource={resource} onRetry={retry}
          empty="Chưa có giao dịch." unavailable="Chưa thể tải lịch sử giao dịch." />}
      </ManagementTable>
    </Layout>
  )
}
