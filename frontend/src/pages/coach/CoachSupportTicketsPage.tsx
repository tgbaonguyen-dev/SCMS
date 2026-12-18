import { useCallback, useState } from 'react'
import { readTicketParam } from '@/features/notifications/notificationTarget'
import { StatusFilter } from '@/components/management/StatusFilter'
import { Eye } from 'lucide-react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { PaginatedRows, type RowSort } from '@/components/management/PaginatedRows'
import {
  ManagementTable,
  ManagementTableState,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { Button } from '@/components/ui/Button'
import { ListRowsSkeleton } from '@/components/ui/Skeleton'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getSupportTicketsApi,
  mapSupportTicketDtoToUi,
  replySupportTicketApi,
} from '@/features/support/api/supportApi'
import { TicketImages } from '@/features/support/components/TicketImages'
import { useSupportTicketThread } from '@/features/support/hooks/useSupportTicketThread'
import {
  TICKET_LIMITS,
  TICKET_STATUS,
  type SupportTicket,
  type TicketStatus,
} from '@/features/support/types/support.types'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { formatDateTimeVn } from '@/utils/date'
import { TICKET_STATUS_META } from '@/utils/enumLabels'

const columns = ['Mã phiếu', 'Tiêu đề', 'Trạng thái', 'Gửi lúc', 'Thao tác']

const STATUS_CODE: Record<TicketStatus, string> = {
  [TICKET_STATUS.New]: 'NEW',
  [TICKET_STATUS.InProgress]: 'IN_PROGRESS',
  [TICKET_STATUS.Done]: 'DONE',
}

const STATUS_TONE: Record<TicketStatus, 'info' | 'warning' | 'success'> = {
  [TICKET_STATUS.New]: 'info',
  [TICKET_STATUS.InProgress]: 'warning',
  [TICKET_STATUS.Done]: 'success',
}

function TicketThreadDialog({ ticket, onClose, onChanged }: {
  ticket: SupportTicket
  onClose: () => void
  onChanged: () => void
}) {
  const { showToast } = useToast()
  const [version, setVersion] = useState(0)
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState<string>()
  const thread = useSupportTicketThread(ticket.id, version)
  const detail = thread.ticket
  const status = detail?.status ?? ticket.status
  const isDone = status === TICKET_STATUS.Done
  const trimmed = draft.trim()
  const lengthError = trimmed.length > TICKET_LIMITS.reply
    ? `Nội dung phản hồi không được vượt quá ${TICKET_LIMITS.reply.toLocaleString('vi-VN')} ký tự (đang có ${trimmed.length}).`
    : undefined

  async function send() {
    if (!trimmed) {
      setSendError('Vui lòng nhập nội dung phản hồi.')
      return
    }
    if (lengthError) return
    setIsSending(true)
    setSendError(undefined)
    try {
      await replySupportTicketApi(ticket.id, trimmed)
      setDraft('')
      setVersion((previous) => previous + 1)
      onChanged()
      showToast({ variant: 'success', title: 'Đã gửi phản hồi' })
    } catch (error) {
      setSendError(error instanceof ApiError ? error.message : 'Không thể gửi phản hồi. Vui lòng thử lại.')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <ManagementDialog size="standard" title={`#${ticket.ticketCode} · ${ticket.title}`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-secondary">
          <StatusDot tone={STATUS_TONE[status]} textClassName="text-text-secondary" label={status} />
          <span>{ticket.category}</span>
          <span className="tabular-nums">{formatDateTimeVn(ticket.createdAtIso)}</span>
        </div>
        {ticket.roomName || ticket.equipmentName ? (
          <p className="text-sm text-text-secondary">
            {ticket.roomName ? `Phòng: ${ticket.roomName}` : null}
            {ticket.roomName && ticket.equipmentName ? ' · ' : null}
            {ticket.equipmentName ? `Thiết bị: ${ticket.equipmentName}` : null}
          </p>
        ) : null}

        {thread.isLoading && <ListRowsSkeleton rows={3} label="Đang tải chi tiết phiếu..." />}
        {thread.error && (
          <InlineBanner variant="error" title="Không tải được chi tiết phiếu" description={thread.error}
            actionLabel="Thử lại" onAction={thread.reload} />
        )}

        {detail && (
          <>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.48px] text-text-muted">Nội dung yêu cầu</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-[1.6] text-text-secondary">{detail.content}</p>
            </div>
            <TicketImages images={detail.images} />
            {detail.replies.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.48px] text-brand-orange">
                  Phản hồi ({detail.replies.length})
                </p>
                {detail.replies.map((reply) => (
                  <div key={reply.id} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-text-primary">
                        {reply.authorName}
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-text-muted">
                        {formatDateTimeVn(reply.createdAtIso)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-[1.55] text-text-secondary">{reply.content}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs italic text-text-muted">Chưa có phản hồi.</p>
            )}

            {isDone ? (
              <p className="border-t border-white/[0.07] pt-3 text-xs text-text-muted">
                Phiếu đã xong nên chỉ xem được. Cần trao đổi tiếp, hãy gửi phiếu mới.
              </p>
            ) : (
              <div className="flex flex-col gap-2 border-t border-white/[0.07] pt-3">
                {sendError && <InlineBanner variant="error" title="Chưa gửi được phản hồi" description={sendError} />}
                <textarea rows={3} aria-label="Nội dung phản hồi" disabled={isSending} value={draft}
                  aria-invalid={Boolean(lengthError)}
                  onChange={(event) => { setDraft(event.target.value); setSendError(undefined) }}
                  placeholder="Nhập thêm thông tin hoặc phản hồi…"
                  className="w-full resize-y rounded-lg border border-white/[0.09] bg-[#0b0d12] p-3 text-sm leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none" />
                {lengthError && <p role="alert" className="text-xs text-status-danger">{lengthError}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs tabular-nums ${lengthError ? 'font-semibold text-status-danger' : 'text-text-muted'}`}>
                    {trimmed.length.toLocaleString('vi-VN')} / {TICKET_LIMITS.reply.toLocaleString('vi-VN')} ký tự
                  </span>
                  <Button type="button" variant="secondary" isLoading={isSending} loadingText="Đang gửi..." onClick={() => void send()}>
                    Gửi phản hồi
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </ManagementDialog>
  )
}

const MAX_TICKET_PAGE = 100

/** A coach's own tickets are few, so all of them are read and searched, filtered and sorted here. */
async function loadAllTickets(signal: AbortSignal) {
  const tickets: SupportTicket[] = []
  for (let page = 1; ; page += 1) {
    const result = await getSupportTicketsApi({ page, pageSize: MAX_TICKET_PAGE }, signal)
    tickets.push(...result.items.map(mapSupportTicketDtoToUi))
    if (!result.items.length || tickets.length >= result.totalCount) return tickets
  }
}

const byDate = (a: SupportTicket, b: SupportTicket) => a.createdAtIso.localeCompare(b.createdAtIso)
const STATUS_RANK: Record<TicketStatus, number> = {
  [TICKET_STATUS.New]: 0,
  [TICKET_STATUS.InProgress]: 1,
  [TICKET_STATUS.Done]: 2,
}
const SORTS: RowSort<SupportTicket>[] = [
  { key: 'newest', label: 'Mới nhất trước', compare: (a, b) => byDate(b, a) },
  { key: 'oldest', label: 'Cũ nhất trước', compare: byDate },
  { key: 'status', label: 'Trạng thái: chưa xong trước', compare: (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || byDate(b, a) },
  { key: 'title', label: 'Tiêu đề A → Z', compare: (a, b) => a.title.localeCompare(b.title, 'vi') },
  { key: 'title-desc', label: 'Tiêu đề Z → A', compare: (a, b) => b.title.localeCompare(a.title, 'vi') },
]
const COLUMN_SORTS = {
  'Tiêu đề': { asc: 'title', desc: 'title-desc' },
  'Trạng thái': { asc: 'status' },
  'Gửi lúc': { asc: 'oldest', desc: 'newest', first: 'desc' as const },
}

/** Coach · Phiếu đã gửi: the tickets this coach filed, with their replies. */
export function CoachSupportTicketsPage({ onNavigate, onLoggedOut }: {
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}) {
  const [status, setStatus] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedId, setSelectedId] = useState<string | undefined>(readTicketParam)

  // `reloadKey` makes the loader a new function, so a reply refreshes the list status.
  const load = useCallback((signal: AbortSignal) => {
    void reloadKey
    return loadAllTickets(signal)
  }, [reloadKey])
  const { resource, retry } = useManagementQuery(load)
  const all = resource.status === 'ready' ? resource.data : []
  const selected = selectedId ? all.find((ticket) => ticket.id === selectedId) : undefined
  const rows = all.filter((ticket) =>
    !status || STATUS_CODE[ticket.status] === status)
  const isFiltered = Boolean(status)
  const clear = () => setStatus('')

  return (
    <CoachPortalLayout activeNav="support" title="Phiếu Đã Gửi" onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
      <div className="flex flex-col gap-4">
        <PaginatedRows rows={rows} resetKey={status} sorts={SORTS} sortInHeaders
          toolbarFrame extraFiltered={isFiltered} onClear={clear}
          toolbarExtra={(
            <StatusFilter label="Lọc theo trạng thái phiếu" value={status} onChange={(next) => setStatus(next)}
              options={Object.entries(TICKET_STATUS_META).map(([value, meta]) => ({ value, label: meta.label }))} />
          )}
          searchLabel="Tìm phiếu" searchPlaceholder="Tìm theo tiêu đề, mã phiếu, phòng, thiết bị…"
          searchText={(ticket) => `${ticket.title} ${ticket.ticketCode} ${ticket.roomName ?? ''} ${ticket.equipmentName ?? ''}`}>
          {(visible, pagination) => (
            <ManagementTable label="Danh sách phiếu đã gửi" headers={columns} columnSorts={COLUMN_SORTS} busy={resource.status === 'loading'} footer={pagination}>
              {visible.length ? visible.map((ticket) => (
                <tr key={ticket.id} className={managementRow}>
                  <td className={`${managementCell} whitespace-nowrap tabular-nums`}>#{ticket.ticketCode}</td>
                  <td className={`${managementCell} max-w-[320px] break-words font-semibold text-text-primary`}>{ticket.title}</td>
                  <td className={managementCell}>
                    <StatusDot tone={STATUS_TONE[ticket.status]} textClassName="text-text-secondary" label={ticket.status} />
                  </td>
                  <td className={`${managementCell} tabular-nums`}>{formatDateTimeVn(ticket.createdAtIso)}</td>
                  <td className={`${managementCell} text-right`}>
                    <TableActionGroup>
                      <TableIconAction label={`Xem phiếu ${ticket.ticketCode}`}
                        icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setSelectedId(ticket.id)} />
                    </TableActionGroup>
                  </td>
                </tr>
              )) : (
                <ManagementTableState columns={columns.length} resource={resource.status === 'ready' ? { status: 'ready', data: [] } : resource}
                  unavailable="Danh sách phiếu chưa khả dụng." onRetry={retry}
                  empty={all.length ? 'Không có phiếu phù hợp với bộ lọc hoặc từ khóa.' : 'Bạn chưa gửi phiếu nào.'}
                  onClear={isFiltered ? clear : undefined} />
              )}
            </ManagementTable>
          )}
        </PaginatedRows>
      </div>
      {selected && (
        <TicketThreadDialog ticket={selected} onClose={() => setSelectedId(undefined)}
          onChanged={() => setReloadKey((previous) => previous + 1)} />
      )}
    </CoachPortalLayout>
  )
}
