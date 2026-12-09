import { useCallback, useRef, useState, type FormEvent, type Ref } from 'react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot, type StatusDotTone } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { managementControl } from '@/components/management/managementPresentation'
import { ManagementHeading, ManagementPagination } from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { MANAGEMENT_PAGE_SIZE, type ManagementResource } from '@/features/management/managementQuery'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import {
  getSupportTicketDetailApi,
  getSupportTicketsApi,
  mapUiCategoryToApiCode,
  replySupportTicketApi,
  updateSupportTicketStatusApi,
  type BackendSupportTicketDto,
} from '@/features/support/api/supportApi'
import { TICKET_CATEGORY, TICKET_LIMITS, TICKET_STATUS } from '@/features/support/types/support.types'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { formatDateTimeVn } from '@/utils/date'

const statuses = {
  NEW: { label: TICKET_STATUS.New, tone: 'muted' },
  OPEN: { label: TICKET_STATUS.New, tone: 'muted' },
  IN_PROGRESS: { label: TICKET_STATUS.InProgress, tone: 'orange' },
  DONE: { label: TICKET_STATUS.Done, tone: 'success' },
  RESOLVED: { label: TICKET_STATUS.Done, tone: 'success' },
  CLOSED: { label: TICKET_STATUS.Done, tone: 'success' },
} satisfies Record<string, { label: string; tone: StatusDotTone }>

const filterStatuses = [
  ['NEW', TICKET_STATUS.New],
  ['IN_PROGRESS', TICKET_STATUS.InProgress],
  ['DONE', TICKET_STATUS.Done],
] as const

const filterCategories = Object.values(TICKET_CATEGORY).map(
  (category): [string, string] => [mapUiCategoryToApiCode(category), category],
)

const categories = new Map<string, string>([
  ...filterCategories,
  ['GENERAL', 'Chung / Khác'],
])

const panel = 'min-w-0 rounded border border-border-subtle bg-[#101620]/80 backdrop-blur-sm'

function isTicketDone(status: string): boolean {
  const code = status.trim().toUpperCase()
  return code === 'DONE' || code === 'RESOLVED' || code === 'CLOSED'
}

function TicketStatus({ code }: { code: string }) {
  const status = statuses[code as keyof typeof statuses]
  return <StatusDot tone={status?.tone} label={status?.label ?? code} />
}

function TicketDetailContent({
  ticket,
  canHandle,
  onMutated,
}: {
  ticket: BackendSupportTicketDto
  canHandle: boolean
  onMutated: () => void
}) {
  const { showToast } = useToast()
  const [replyText, setReplyText] = useState('')
  const [submittingReply, setSubmittingReply] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState<'IN_PROGRESS' | 'DONE' | null>(null)
  const [actionError, setActionError] = useState('')

  const done = isTicketDone(ticket.status)
  const normalizedStatus = ticket.status.trim().toUpperCase()
  const isNew = normalizedStatus === 'NEW' || normalizedStatus === 'OPEN'
  const busy = submittingReply || updatingStatus !== null

  const handleStatusChange = async (nextStatus: 'IN_PROGRESS' | 'DONE') => {
    if (!canHandle || done || busy) return
    setActionError('')
    setUpdatingStatus(nextStatus)
    try {
      await updateSupportTicketStatusApi(ticket.id, nextStatus)
      showToast({
        variant: 'success',
        title:
          nextStatus === 'IN_PROGRESS'
            ? `Đã chuyển HT-${ticket.id} sang Đang xử lý`
            : `Đã đánh dấu hoàn tất HT-${ticket.id}`,
      })
      onMutated()
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Không thể cập nhật trạng thái phiếu.',
      )
    } finally {
      setUpdatingStatus(null)
    }
  }

  const handleReplySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canHandle || done || busy) return
    const trimmed = replyText.trim()
    if (!trimmed) {
      setActionError('Vui lòng nhập nội dung phản hồi.')
      return
    }
    if (trimmed.length > TICKET_LIMITS.reply) {
      setActionError(
        `Nội dung phản hồi không được vượt quá ${TICKET_LIMITS.reply.toLocaleString('vi-VN')} ký tự.`,
      )
      return
    }
    setActionError('')
    setSubmittingReply(true)
    try {
      await replySupportTicketApi(ticket.id, trimmed)
      setReplyText('')
      showToast({
        variant: 'success',
        title: `Đã gửi phản hồi cho phiếu HT-${ticket.id}`,
      })
      onMutated()
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Không thể gửi phản hồi.')
    } finally {
      setSubmittingReply(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase text-brand-orange">
          HT-{ticket.id} · {categories.get(ticket.category) ?? ticket.category}
        </p>
        <TicketStatus code={ticket.status} />
      </div>
      <h2 className="break-words font-display text-2xl font-bold">{ticket.title}</h2>
      <dl className="grid gap-1 text-sm text-text-secondary">
        <div>
          <dt className="inline">Người đứng tên </dt>
          <dd className="inline font-medium text-text-primary">{ticket.ownerName}</dd>
        </div>
        <div>
          <dt className="inline">Thời điểm tạo </dt>
          <dd className="inline">{formatDateTimeVn(ticket.createdAt)}</dd>
        </div>
        {ticket.roomName && (
          <div>
            <dt className="inline">Phòng </dt>
            <dd className="inline">{ticket.roomName}</dd>
          </div>
        )}
        {ticket.equipmentName && (
          <div>
            <dt className="inline">Thiết bị </dt>
            <dd className="inline">{ticket.equipmentName}</dd>
          </div>
        )}
      </dl>
      <p className="whitespace-pre-wrap break-words text-sm text-text-primary">{ticket.content}</p>

      {actionError && (
        <InlineBanner variant="error" title="Không thể thực hiện thao tác" description={actionError} />
      )}

      {/* One-way status transitions: NEW -> IN_PROGRESS -> DONE */}
      {canHandle && !done && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border-divider pt-4">
          {isNew && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              isLoading={updatingStatus === 'IN_PROGRESS'}
              loadingText="Đang cập nhật…"
              onClick={() => void handleStatusChange('IN_PROGRESS')}
            >
              Tiếp nhận xử lý
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            disabled={busy}
            isLoading={updatingStatus === 'DONE'}
            loadingText="Đang hoàn tất…"
            onClick={() => void handleStatusChange('DONE')}
          >
            Đánh dấu đã xong
          </Button>
        </div>
      )}

      {done && (
        <p
          role="status"
          data-testid="ticket-done-lock"
          className="rounded border border-border-divider bg-bg-elevated/40 px-3.5 py-2.5 text-xs text-text-muted"
        >
          Phiếu hỗ trợ đã hoàn tất — không thể thêm phản hồi hoặc đổi trạng thái.
        </p>
      )}

      <section className="space-y-3 border-t border-border-divider pt-4" aria-label="Lịch sử phản hồi">
        <h3 className="font-display text-lg font-bold">Lịch sử phản hồi</h3>
        {!ticket.replies?.length && <p className="text-sm text-text-secondary">Chưa có phản hồi.</p>}
        <ul className="space-y-3">
          {ticket.replies?.map((reply) => (
            <li
              key={reply.id}
              className="space-y-2 rounded border border-border-divider bg-bg-elevated/40 p-3 text-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold">{reply.authorName}</p>
                <time dateTime={reply.createdAt} className="text-xs text-text-muted">
                  {formatDateTimeVn(reply.createdAt)}
                </time>
              </div>
              <p className="whitespace-pre-wrap break-words text-text-secondary">{reply.content}</p>
            </li>
          ))}
        </ul>

        {canHandle && !done && (
          <form onSubmit={(e) => void handleReplySubmit(e)} className="space-y-2 pt-2">
            <label htmlFor={`reply-ticket-${ticket.id}`} className="block text-xs font-medium text-text-secondary">
              Phản hồi cho phiếu hỗ trợ ({replyText.length}/{TICKET_LIMITS.reply.toLocaleString('vi-VN')})
            </label>
            <textarea
              id={`reply-ticket-${ticket.id}`}
              rows={3}
              maxLength={TICKET_LIMITS.reply}
              value={replyText}
              disabled={busy}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Nhập nội dung phản hồi cho học viên hoặc HLV…"
              className={`${managementControl} w-full resize-y`}
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                disabled={busy || !replyText.trim()}
                isLoading={submittingReply}
                loadingText="Đang gửi…"
              >
                Gửi phản hồi
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

function TicketDetail({
  resource,
  canHandle,
  retry,
  onMutated,
  panelRef,
}: {
  resource: ManagementResource<BackendSupportTicketDto>
  canHandle: boolean
  retry: () => void
  onMutated: () => void
  panelRef: Ref<HTMLElement>
}) {
  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      className={`${panel} scroll-mt-4 p-5 sm:p-6`}
      aria-label="Chi tiết phiếu hỗ trợ"
      aria-busy={resource.status === 'loading'}
    >
      {resource.status === 'unavailable' && (
        <p className="text-sm text-text-secondary">Chọn phiếu để xem chi tiết.</p>
      )}
      {resource.status === 'loading' && (
        <p role="status" className="text-sm text-text-secondary">
          Đang tải chi tiết phiếu…
        </p>
      )}
      {resource.status === 'error' && (
        <InlineBanner
          variant="error"
          title="Không tải được chi tiết phiếu"
          description={resource.message}
          actionLabel="Thử lại"
          onAction={retry}
        />
      )}
      {resource.status === 'ready' && (
        <TicketDetailContent
          key={resource.data.id}
          ticket={resource.data}
          canHandle={canHandle}
          onMutated={onMutated}
        />
      )}
    </section>
  )
}

export function SupportQueuePage() {
  const { hasPermission } = usePortalPermissionCheck()
  const canHandle = hasPermission('ticket.handle')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<number>()
  const detailRef = useRef<HTMLElement>(null)
  const load = useCallback(
    (signal: AbortSignal) =>
      getSupportTicketsApi(
        {
          status: status || undefined,
          category: category || undefined,
          page,
          pageSize: MANAGEMENT_PAGE_SIZE,
        },
        signal,
      ),
    [status, category, page],
  )
  const { resource, retry } = useManagementQuery(load)
  const data = resource.status === 'ready' ? resource.data : undefined
  const loadDetail = useCallback(
    (signal: AbortSignal) => getSupportTicketDetailApi(selectedId!, signal),
    [selectedId],
  )
  const detail = useManagementQuery(selectedId === undefined ? undefined : loadDetail, {
    auxiliary: true,
  })

  function goToPage(nextPage: number) {
    setPage(nextPage)
    setSelectedId(undefined)
  }

  function selectTicket(id: number) {
    setSelectedId(id)
    if (window.matchMedia('(width < 64rem)').matches) {
      detailRef.current?.focus({ preventScroll: true })
      detailRef.current?.scrollIntoView({ block: 'start' })
    }
  }

  function refresh() {
    retry()
    if (selectedId !== undefined) detail.retry()
  }

  return (
    <>
      <ManagementHeading
        title="Hàng đợi phiếu hỗ trợ"
        description="Tiếp nhận, phản hồi và cập nhật trạng thái xử lý phiếu hỗ trợ học viên và báo hỏng thiết bị."
        action={
          <Button variant="secondary" onClick={refresh}>
            Làm mới
          </Button>
        }
      />
      <div className="flex flex-wrap gap-3">
        <select
          className={managementControl}
          aria-label="Lọc phiếu theo trạng thái"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value)
            goToPage(1)
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {filterStatuses.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <select
          className={managementControl}
          aria-label="Lọc phiếu theo loại"
          value={category}
          onChange={(event) => {
            setCategory(event.target.value)
            goToPage(1)
          }}
        >
          <option value="">Tất cả loại phiếu</option>
          {filterCategories.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,4fr)]">
        <section
          className="min-w-0 space-y-3"
          aria-label="Danh sách phiếu hỗ trợ"
          aria-busy={resource.status === 'loading'}
        >
          {resource.status === 'loading' && (
            <p role="status" className="text-sm text-text-secondary">
              Đang tải phiếu hỗ trợ…
            </p>
          )}
          {resource.status === 'error' && (
            <InlineBanner
              variant="error"
              title="Không tải được hàng đợi"
              description={resource.message}
              actionLabel="Thử lại"
              onAction={retry}
            />
          )}
          {data && (
            <>
              {data.items.length === 0 && (
                <p role="status" className={`${panel} p-4 text-sm text-text-secondary`}>
                  Không tìm thấy phiếu phù hợp.
                </p>
              )}
              <ul className="space-y-3">
                {data.items.map((ticket) => (
                  <li key={ticket.id}>
                    <button
                      type="button"
                      aria-pressed={ticket.id === selectedId}
                      onClick={() => selectTicket(ticket.id)}
                      className={`${panel} grid w-full cursor-pointer gap-2 px-4 py-3 text-left transition-colors hover:border-text-muted focus-visible:outline-2 focus-visible:outline-brand-orange aria-pressed:border-brand-orange`}
                    >
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-text-secondary">
                          HT-{ticket.id} · {categories.get(ticket.category) ?? ticket.category}
                        </span>
                        <TicketStatus code={ticket.status} />
                      </span>
                      <span className="break-words text-sm font-medium">{ticket.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {(page > 1 || data.totalCount > MANAGEMENT_PAGE_SIZE) && (
                <ManagementPagination
                  page={page}
                  totalCount={data.totalCount}
                  onPage={goToPage}
                />
              )}
            </>
          )}
        </section>
        <TicketDetail
          resource={detail.resource}
          canHandle={canHandle}
          retry={detail.retry}
          onMutated={refresh}
          panelRef={detailRef}
        />
      </div>
    </>
  )
}
