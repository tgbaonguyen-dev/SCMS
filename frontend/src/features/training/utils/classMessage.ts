import type { BackendCoachMessageDto } from '@/features/training/api/trainingApi'

type MessageStats = Pick<BackendCoachMessageDto, 'readCount' | 'totalRecipients'>
type MessageAudience = Pick<BackendCoachMessageDto, 'isClassWide' | 'recipientNames'>

/** "1/12 đã xem"; null when the server reported no recipients, so nothing misleading such as "0/0" is shown. */
export function formatReadProgress(message: Partial<MessageStats>): string | null {
  const total = message.totalRecipients
  if (typeof total !== 'number' || !Number.isFinite(total) || total <= 0) return null
  const raw = typeof message.readCount === 'number' && Number.isFinite(message.readCount) ? message.readCount : 0
  const read = Math.min(Math.max(raw, 0), total)
  return `${read}/${total} đã xem`
}

/** Audience label: the whole class, or the names the server returned for a personal message. */
export function formatMessageAudience(message: Partial<MessageAudience>): string {
  if (message.isClassWide) return 'Cả lớp'
  const names = (message.recipientNames ?? []).filter((name) => name.trim().length > 0)
  return names.length > 0 ? `Gửi riêng: ${names.join(', ')}` : 'Học viên được chọn'
}
