import type { StatusDotTone } from '@/components/domain/StatusDot'

export const transactionStatuses: Readonly<Partial<Record<string, { label: string; tone: StatusDotTone }>>> = {
  PENDING: { label: 'Chờ thanh toán', tone: 'warning' },
  PAID: { label: 'Đã thanh toán', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
  EXPIRED: { label: 'Hết hạn', tone: 'warning' },
  NEEDS_REVIEW: { label: 'Cần xử lý', tone: 'warning' },
  RESOLVED: { label: 'Đã xử lý', tone: 'info' },
  DUPLICATE: { label: 'Giao dịch trùng', tone: 'warning' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'info' },
}

export const transactionMethods = { VIETQR: 'VietQR', CASH: 'Tiền mặt' } as const
