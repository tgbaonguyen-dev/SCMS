import type { BackendCoachMessageDto } from '@/features/training/api/trainingApi'
import { formatMessageAudience, formatReadProgress } from '@/features/training/utils/classMessage'
import { formatDateTimeVn, formatDateVn } from '@/utils/date'

/** Messages and homework already sent to a class, newest first. */
export function ClassMessageList({ messages, totalCount }: { messages: BackendCoachMessageDto[]; totalCount: number }) {
  return (
    <section aria-label="Tin đã gửi" className="rounded border border-border-default bg-bg-surface p-5">
      {messages.length ? (
        <ul className="flex flex-col divide-y divide-border-default">
          {messages.map((message) => (
            <li key={message.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <p className="break-words text-sm font-semibold text-text-primary">{message.title}</p>
              <p className="text-xs text-text-muted">
                {[
                  formatDateTimeVn(message.sentAt),
                  formatMessageAudience(message),
                  message.isHomework
                    ? `Bài tập${message.dueDate ? ` · hạn ${formatDateVn(message.dueDate)}` : ''}`
                    : undefined,
                  formatReadProgress(message),
                ].filter(Boolean).join(' · ')}
              </p>
              <p className="whitespace-pre-wrap break-words text-sm text-text-secondary">{message.content}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-text-secondary">Chưa có tin nào được gửi cho lớp này.</p>
      )}
      {totalCount > messages.length && (
        <p className="pt-3 text-xs text-text-muted">Đang hiện {messages.length} tin mới nhất trên {totalCount} tin.</p>
      )}
    </section>
  )
}
