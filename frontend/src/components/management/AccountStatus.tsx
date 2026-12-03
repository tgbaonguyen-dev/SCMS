import { accountStatuses } from './managementPresentation'
import { StatusDot } from '@/components/domain/StatusDot'

export function AccountStatus({ status }: { status: string }) {
  const label = accountStatuses.find((item) => item.value === status)?.label
  const tone = status === 'ACTIVE' ? 'success' : status === 'LOCKED' ? 'danger' : 'warning'
  return <StatusDot tone={tone} label={label ?? 'Chưa xác định'} textClassName="text-text-secondary" />
}
