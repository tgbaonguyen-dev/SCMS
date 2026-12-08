import { useCallback, useRef, useState, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { getRoom, listAll, listRooms } from '@/features/catalog/api/catalogApi'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import {
  getSupportTicketsApi,
  mapSupportTicketDtoToUi,
  mapUiCategoryToApiCode,
  mapUiStatusToApiCode,
  replySupportTicketApi,
} from '@/features/support/api/supportApi'
import { useSupportTicketThread } from '@/features/support/hooks/useSupportTicketThread'
import {
  TICKET_CATEGORY,
  TICKET_LIMITS,
  TICKET_STATUS,
  type SupportTicket,
  type SupportTicketReply,
  type TicketCategory,
  type TicketStatus,
} from '@/features/support/types/support.types'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { readStoredSession } from '@/lib/http/sessionStorage'
import { formatDateVn } from '@/utils/date'

export interface MySupportTicketsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const FACILITY_ROOMS = [
  'Sàn Functional (Tầng 1)',
  'Phòng Ring A (Tầng 2)',
  'Studio Zen B (Tầng 3)',
  'Studio Pilates C (Tầng 3)',
  'Hồ bơi 25m (Tầng trệt)',
  'Khu tủ đồ & Phòng thay đồ',
] as const

const PAGE_SIZE = 10

const FACILITY_REQUIRED = 'Vui lòng chọn phòng và thiết bị.'
const EMPTY_REPLY = 'Vui lòng nhập nội dung phản hồi.'

function formatDateTimeVn(iso?: string): string {
  if (!iso) return '—'
  if (!iso.includes('T')) return formatDateVn(iso)
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return formatDateVn(iso)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(parsed)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const hour = get('hour') === '24' ? '00' : get('hour')
  return `${get('day')}/${get('month')}/${get('year')} ${hour}:${get('minute')}`
}

// Statuses only move forward, so whichever read is further along is the newer one.
const STATUS_ORDER: TicketStatus[] = [TICKET_STATUS.New, TICKET_STATUS.InProgress, TICKET_STATUS.Done]
const latestStatus = (a: TicketStatus, b: TicketStatus) =>
  STATUS_ORDER.indexOf(a) >= STATUS_ORDER.indexOf(b) ? a : b

/**
 * Inputs are not capped, so a long paste is never cut silently. The length is that of the trimmed
 * value that gets sent, in UTF-16 units like the backend validator.
 */
function lengthError(label: string, value: string, max: number) {
  const length = value.trim().length
  return length > max
    ? `${label} không được vượt quá ${max.toLocaleString('vi-VN')} ký tự (đang có ${length}).`
    : undefined
}

type CreateField = 'title' | 'content' | 'room' | 'equipment'
type CreateErrors = Partial<Record<CreateField, string>>

/** Identifies the sign-in that started a write, so its outcome is never shown to another one. */
function currentSignIn() {
  const stored = readStoredSession()
  return stored ? `${stored.user.id}:${stored.signInId ?? ''}` : ''
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={`${id}-error`} role="alert" className="font-sans text-[12px] text-status-danger">
      {message}
    </p>
  )
}

function fieldA11y(id: string, message?: string) {
  return { 'aria-invalid': Boolean(message), 'aria-describedby': message ? `${id}-error` : undefined }
}

const STATUS_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: TICKET_STATUS.New, label: 'Mới' },
  { id: TICKET_STATUS.InProgress, label: 'Đang xử lý' },
  { id: TICKET_STATUS.Done, label: 'Đã xong' },
] as const

const CATEGORY_OPTIONS: TicketCategory[] = [
  TICKET_CATEGORY.Payment,
  TICKET_CATEGORY.Class,
  TICKET_CATEGORY.Account,
  TICKET_CATEGORY.Facility,
  TICKET_CATEGORY.Other,
]

function getTicketStatusStyle(status: TicketStatus): {
  tone: 'success' | 'warning' | 'info'
  textClass: string
} {
  switch (status) {
    case TICKET_STATUS.Done:
      return { tone: 'success', textClass: 'text-status-success' }
    case TICKET_STATUS.InProgress:
      return { tone: 'warning', textClass: 'text-brand-orange' }
    default:
      return { tone: 'info', textClass: 'text-[#38bdf8]' }
  }
}

interface TicketCardProps {
  ticket: SupportTicket
  isExpanded: boolean
  onToggle: () => void
  version: number
  mockReplies: SupportTicketReply[]
  draft: string
  onDraftChange: (value: string) => void
  isSending: boolean
  replyError?: string
  onSend: () => void
  /** Reads this ticket and the list again. */
  onRefresh: () => void
}

function TicketCard({
  ticket: listTicket,
  isExpanded,
  onToggle,
  version,
  mockReplies,
  draft,
  onDraftChange,
  isSending,
  replyError,
  onSend,
  onRefresh,
}: TicketCardProps) {
  const thread = useSupportTicketThread(
    !env.useMockApi && isExpanded ? listTicket.id : null,
    version,
  )
  // The list carries no content or replies, so a real thread shows only once it has loaded.
  const detail = env.useMockApi
    ? { ...listTicket, replies: [...listTicket.replies, ...mockReplies] }
    : thread.ticket
  // The list and the thread are read separately; either one may already know the ticket is closed.
  const status = detail ? latestStatus(detail.status, listTicket.status) : listTicket.status
  const ticket = { ...(detail ?? listTicket), status }
  const isDone = status === TICKET_STATUS.Done
  const replyLengthError = lengthError('Nội dung phản hồi', draft, TICKET_LIMITS.reply)
  const statusStyle = getTicketStatusStyle(ticket.status)
  const latestReply = ticket.replies[ticket.replies.length - 1]

  return (
    <article className="flex flex-col gap-[12px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[22px] py-[20px] backdrop-blur-[8px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
          #{ticket.ticketCode} · {ticket.category} · {formatDateTimeVn(ticket.createdAtIso)}
        </span>
        <StatusDot
          tone={statusStyle.tone}
          label={ticket.status}
          textClassName={statusStyle.textClass}
        />
      </div>

      <button type="button" aria-expanded={isExpanded} onClick={onToggle} className="text-left">
        <h2 className="font-display text-[20px] font-bold leading-[1.3] break-words text-text-primary transition-colors hover:text-brand-orange">
          {ticket.title}
        </h2>
      </button>

      {ticket.roomName || ticket.equipmentName ? (
        <div className="flex flex-wrap gap-[8px]">
          {ticket.roomName ? (
            <span className="rounded-[3px] border border-border-strong bg-bg-elevated px-[10px] py-[3px] font-sans text-[11px] font-medium text-text-secondary">
              Phòng: {ticket.roomName}
            </span>
          ) : null}
          {ticket.equipmentName ? (
            <span className="rounded-[3px] border border-border-strong bg-bg-elevated px-[10px] py-[3px] font-sans text-[11px] font-medium text-text-secondary">
              Thiết bị: {ticket.equipmentName}
            </span>
          ) : null}
        </div>
      ) : null}

      {!isExpanded && latestReply ? (
        <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
          <span className="font-semibold text-text-primary">
            {latestReply.authorRole} {latestReply.authorName}:
          </span>{' '}
          {latestReply.content}
        </p>
      ) : null}

      {isExpanded ? (
        <div className="flex flex-col gap-[12px] border-t border-border-subtle pt-[12px]">
          {thread.isLoading && (
            <p role="status" className="font-sans text-[12px] text-text-muted">
              Đang tải chuỗi phản hồi...
            </p>
          )}
          {thread.error && (
            <InlineBanner
              variant="error"
              title="Không tải được chi tiết phiếu"
              description={
                detail ? `${thread.error} Đang hiện nội dung đã tải trước đó.` : thread.error
              }
              actionLabel="Thử lại"
              onAction={onRefresh}
            />
          )}

          {detail && (
            <>
              <div>
                <p className="font-sans text-[11px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                  Nội dung yêu cầu
                </p>
                <p className="mt-[4px] font-sans text-[13px] leading-[1.6] break-words whitespace-pre-wrap text-text-secondary">
                  {detail.content}
                </p>
              </div>

              {detail.replies.length > 0 ? (
                <div className="flex flex-col gap-[8px]">
                  <p className="font-sans text-[11px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                    Phản hồi ({detail.replies.length})
                  </p>
                  {detail.replies.map((reply) => (
                    <div
                      key={reply.id}
                      className="rounded-[4px] border border-border-subtle bg-[#0e0e0e] p-[12px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans text-[12px] font-semibold text-text-primary">
                          {reply.authorRole} {reply.authorName}
                        </span>
                        <span className="font-sans text-[11px] text-text-muted">
                          {formatDateTimeVn(reply.createdAtIso)}
                        </span>
                      </div>
                      <p className="mt-[4px] font-sans text-[13px] leading-[1.55] break-words whitespace-pre-wrap text-text-secondary">
                        {reply.content}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-sans text-[12px] italic text-text-muted">
                  Chưa có phản hồi từ lễ tân.
                </p>
              )}

              {!env.useMockApi && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={thread.isLoading}
                  className="self-start font-sans text-[12px] font-semibold text-brand-orange disabled:opacity-60"
                >
                  Làm mới phản hồi
                </button>
              )}
            </>
          )}

          {replyError && (
            <InlineBanner variant="error" title="Chưa gửi được phản hồi" description={replyError} />
          )}

          {detail && !isDone && (
            <FieldError id={`reply-${ticket.id}`} message={replyLengthError} />
          )}

          {detail && !isDone ? (
            <div className="flex flex-col gap-[8px] border-t border-border-subtle pt-[10px]">
              <textarea
                rows={3}
                aria-label="Nội dung phản hồi"
                {...fieldA11y(`reply-${ticket.id}`, replyLengthError)}
                disabled={isSending}
                value={draft}
                onChange={(e) => onDraftChange(e.target.value)}
                placeholder="Nhập thêm thông tin hoặc phản hồi cho lễ tân..."
                className="w-full resize-y rounded-[4px] border border-[#2a2725] bg-[#151413] p-[12px] font-sans text-[13px] leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`font-sans text-[11px] ${
                    draft.trim().length > TICKET_LIMITS.reply
                      ? 'font-semibold text-status-danger'
                      : 'text-text-muted'
                  }`}
                >
                  {draft.trim().length.toLocaleString('vi-VN')} /{' '}
                  {TICKET_LIMITS.reply.toLocaleString('vi-VN')} ký tự
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  isLoading={isSending}
                  loadingText="ĐANG GỬI..."
                  onClick={onSend}
                >
                  GỬI PHẢN HỒI
                </Button>
              </div>
            </div>
          ) : null}

          {detail && isDone && (
            <div className="flex flex-col gap-[8px] border-t border-border-subtle pt-[10px]">
              <p className="font-sans text-[12px] text-text-muted">
                Phiếu đã xong nên chỉ xem được. Cần trao đổi tiếp, hãy tạo phiếu mới.
              </p>
              {draft.trim() && (
                <textarea
                  readOnly
                  rows={3}
                  aria-label="Nội dung chưa gửi"
                  value={draft}
                  className="w-full resize-none rounded-[4px] border border-[#2a2725] bg-[#151413] p-[12px] font-sans text-[13px] text-text-secondary"
                />
              )}
            </div>
          )}
        </div>
      ) : null}
    </article>
  )
}

/**
 * Screen: M12 · Phiếu hỗ trợ của tôi (Danh sách + Tạo phiếu nhanh) | UC17 | Figma: 37:301
 */
export function MySupportTicketsPage(props: MySupportTicketsPageProps) {
  const { session } = useAuth()
  // Filters, drafts and loaded threads belong to one signed-in account.
  return <SupportTicketsScreen key={session?.user.id} {...props} />
}

function SupportTicketsScreen({ onNavigate, onLoggedOut }: MySupportTicketsPageProps) {
  const { session } = useAuth()
  const { tickets: mockTickets, createSupportTicket } = useMemberPortal()
  const { showToast } = useToast()

  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all')
  const [categoryFilter, setCategoryFilter] = useState<'all' | TicketCategory>('all')
  const [page, setPage] = useState(1)
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null)
  const [replyDraftByTicket, setReplyDraftByTicket] = useState<Record<string, string>>({})
  const [replyErrorByTicket, setReplyErrorByTicket] = useState<Record<string, string>>({})
  const [threadVersionByTicket, setThreadVersionByTicket] = useState<Record<string, number>>({})
  const [mockRepliesByTicket, setMockRepliesByTicket] = useState<
    Record<string, SupportTicketReply[]>
  >({})
  const [sendingTicketIds, setSendingTicketIds] = useState<string[]>([])
  const sendingRef = useRef(new Set<string>())

  const [category, setCategory] = useState<TicketCategory>(TICKET_CATEGORY.Payment)
  const [selectedRoomId, setSelectedRoomId] = useState<string>('')
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>('')
  const [roomName, setRoomName] = useState<string>(FACILITY_ROOMS[0])
  const [equipmentName, setEquipmentName] = useState('')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<CreateErrors>({})
  const [isCreating, setIsCreating] = useState(false)
  const creatingRef = useRef(false)

  const isFacilityCategory = category === TICKET_CATEGORY.Facility
  // Length is reported as soon as it is exceeded, other problems on submit.
  const titleError = lengthError('Tiêu đề', title, TICKET_LIMITS.title) ?? fieldErrors.title
  const contentError =
    lengthError('Nội dung', content, TICKET_LIMITS.content) ?? fieldErrors.content
  const clearFieldError = (...fields: CreateField[]) =>
    setFieldErrors((prev) => {
      const next = { ...prev }
      for (const field of fields) delete next[field]
      return next
    })

  const loadTickets = useCallback(
    (signal: AbortSignal) =>
      getSupportTicketsApi(
        {
          page,
          pageSize: PAGE_SIZE,
          status: statusFilter === 'all' ? undefined : mapUiStatusToApiCode(statusFilter),
          category:
            categoryFilter === 'all' ? undefined : mapUiCategoryToApiCode(categoryFilter),
        },
        signal,
      ),
    [categoryFilter, page, statusFilter],
  )
  const list = useManagementQuery(env.useMockApi ? undefined : loadTickets, { auxiliary: true })
  // Reading the same query again keeps what is on screen, even if it fails. Another filter or
  // page starts empty.
  const [lastList, setLastList] = useState<{
    load: typeof loadTickets
    data: Awaited<ReturnType<typeof loadTickets>>
  }>()
  if (list.resource.status === 'ready' && lastList?.data !== list.resource.data) {
    setLastList({ load: loadTickets, data: list.resource.data })
  }
  const listData =
    list.resource.status === 'ready'
      ? list.resource.data
      : lastList?.load === loadTickets
        ? lastList.data
        : undefined

  const mockMatches = mockTickets.filter(
    (item) =>
      (statusFilter === 'all' || item.status === statusFilter) &&
      (categoryFilter === 'all' || item.category === categoryFilter),
  )
  const visibleTickets = env.useMockApi
    ? mockMatches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    : (listData?.items.map(mapSupportTicketDtoToUi) ?? [])
  const totalCount = env.useMockApi
    ? mockMatches.length
    : (listData?.totalCount ?? null)
  const totalPages = totalCount === null ? null : Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const rooms = useManagementQuery(
    !env.useMockApi && isFacilityCategory ? loadRooms : undefined,
    { auxiliary: true },
  )
  const loadRoom = useCallback(
    (signal: AbortSignal) => getRoom(Number(selectedRoomId), signal),
    [selectedRoomId],
  )
  const room = useManagementQuery(
    !env.useMockApi && isFacilityCategory && selectedRoomId ? loadRoom : undefined,
    { auxiliary: true },
  )
  const roomOptions = rooms.resource.status === 'ready' ? rooms.resource.data : []
  const equipmentOptions =
    room.resource.status === 'ready' && String(room.resource.data.id) === selectedRoomId
      ? (room.resource.data.equipments ?? [])
      : []
  // Only equipment installed in the selected room can be submitted.
  const equipmentId = equipmentOptions.some(
    (item) => String(item.equipmentId) === selectedEquipmentId,
  )
    ? selectedEquipmentId
    : ''

  // The only refresh: the list and one thread (the open one by default) are always read together.
  // Each read aborts its predecessor, so an older response is never applied.
  const refresh = (ticketId = expandedTicketId) => {
    if (env.useMockApi) return
    list.retry()
    if (ticketId) {
      setThreadVersionByTicket((prev) => ({ ...prev, [ticketId]: (prev[ticketId] ?? 0) + 1 }))
    }
  }
  const hiddenDraftTicketId =
    expandedTicketId &&
    replyDraftByTicket[expandedTicketId]?.trim() &&
    listData &&
    !visibleTickets.some((item) => item.id === expandedTicketId)
      ? expandedTicketId
      : null

  const changeFilters = (next: {
    status?: 'all' | TicketStatus
    category?: 'all' | TicketCategory
  }) => {
    if (next.status) setStatusFilter(next.status)
    if (next.category) setCategoryFilter(next.category)
    setPage(1)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (creatingRef.current) return
    setFormError(null)

    const trimmedTitle = title.trim()
    const trimmedContent = content.trim()
    const trimmedEquipment = equipmentName.trim()

    const errors: CreateErrors = {}
    if (!trimmedTitle) errors.title = 'Vui lòng nhập tiêu đề.'
    else errors.title = lengthError('Tiêu đề', title, TICKET_LIMITS.title)
    if (!trimmedContent) errors.content = 'Vui lòng nhập nội dung.'
    else errors.content = lengthError('Nội dung', content, TICKET_LIMITS.content)
    if (isFacilityCategory) {
      const missingRoom = env.useMockApi ? !roomName : !selectedRoomId
      const missingEquipment = env.useMockApi ? !trimmedEquipment : !equipmentId
      if (missingRoom) errors.room = FACILITY_REQUIRED
      if (missingEquipment) errors.equipment = FACILITY_REQUIRED
    }
    setFieldErrors(errors)
    if (Object.values(errors).some(Boolean)) return

    creatingRef.current = true
    setIsCreating(true)
    const signIn = currentSignIn()
    const result = await createSupportTicket({
      category,
      title: trimmedTitle,
      content: trimmedContent,
      roomId: isFacilityCategory && selectedRoomId ? selectedRoomId : undefined,
      roomName: isFacilityCategory && env.useMockApi ? roomName : undefined,
      equipmentId: isFacilityCategory && equipmentId ? equipmentId : undefined,
      equipmentName: isFacilityCategory && env.useMockApi ? trimmedEquipment : undefined,
    })
    creatingRef.current = false
    setIsCreating(false)

    if (currentSignIn() !== signIn) return

    if (!result.ok || !result.data) {
      // Everything typed stays in the form.
      const server = result.fieldErrors ?? {}
      const rejected: CreateErrors = {}
      if (server.title) rejected.title = server.title.join(' ')
      if (server.content) rejected.content = server.content.join(' ')
      if (server.roomId) rejected.room = FACILITY_REQUIRED
      if (server.equipmentId) rejected.equipment = FACILITY_REQUIRED
      setFieldErrors(rejected)
      const message = result.error ?? 'Không thể gửi phiếu hỗ trợ.'
      const unknownOutcome =
        !env.useMockApi && (!result.errorStatus || result.errorStatus >= 500)
      if (unknownOutcome) {
        refresh()
        setFormError(`${message} Hãy kiểm tra danh sách phiếu trước khi gửi lại.`)
        return
      }
      // The room or its equipment may have changed since it was loaded.
      if (isFacilityCategory && (result.errorStatus === 400 || result.errorStatus === 404)) {
        rooms.retry()
        room.retry()
      }
      if (Object.keys(rejected).length === 0) setFormError(message)
      return
    }

    setTitle('')
    setContent('')
    setEquipmentName('')
    setSelectedEquipmentId('')
    setExpandedTicketId(result.data.id)
    changeFilters({ status: 'all', category: 'all' })
    list.retry()

    showToast({
      variant: 'success',
      title: `Đã gửi phiếu hỗ trợ #${result.data.ticketCode}`,
      description: 'Phiếu đã được ghi nhận. Bấm Làm mới để xem phản hồi mới nhất.',
    })
  }

  const handleSendReply = async (ticket: SupportTicket) => {
    const draft = (replyDraftByTicket[ticket.id] ?? '').trim()
    const setReplyError = (message: string) =>
      setReplyErrorByTicket((prev) => ({ ...prev, [ticket.id]: message }))
    if (!draft) {
      setReplyError(EMPTY_REPLY)
      return
    }
    // The composer already shows this one.
    if (draft.length > TICKET_LIMITS.reply) return
    if (sendingRef.current.has(ticket.id)) return

    sendingRef.current.add(ticket.id)
    setSendingTicketIds([...sendingRef.current])
    setReplyError('')
    const signIn = currentSignIn()
    // Status and replies are read from the server again after every attempt.
    try {
      if (env.useMockApi) {
        const mockReply = {
          id: `rep-${Date.now()}`,
          authorName: session?.user.fullName ?? 'Học viên',
          authorRole: 'Học viên',
          content: draft,
          createdAtIso: new Date().toISOString(),
        }
        setMockRepliesByTicket((prev) => ({
          ...prev,
          [ticket.id]: [...(prev[ticket.id] ?? []), mockReply],
        }))
      } else {
        await replySupportTicketApi(ticket.id, draft)
      }
      if (currentSignIn() !== signIn) return

      setReplyDraftByTicket((prev) => ({ ...prev, [ticket.id]: '' }))
      refresh(ticket.id)
      showToast({
        variant: 'success',
        title: 'Đã gửi phản hồi',
        description: `Phản hồi cho phiếu #${ticket.ticketCode} đã được ghi nhận.`,
      })
    } catch (error) {
      if (currentSignIn() !== signIn) return
      // The draft stays. Without a response the reply may still have been saved.
      const apiError = error instanceof ApiError ? error : undefined
      const unknownOutcome = !apiError || apiError.status === 0 || apiError.status >= 500
      const message =
        apiError?.fieldErrors?.content?.join(' ') ?? apiError?.message ?? 'Vui lòng thử lại sau.'
      setReplyError(
        unknownOutcome ? `${message} Hãy kiểm tra chuỗi phản hồi trước khi gửi lại.` : message,
      )
      // A closed ticket can leave the filtered list, taking the inline message with it.
      if (apiError?.code === 'BUSINESS_RULE_VIOLATION') {
        showToast({ variant: 'warning', title: `Phiếu #${ticket.ticketCode}`, description: message })
      }
      refresh(ticket.id)
    } finally {
      sendingRef.current.delete(ticket.id)
      setSendingTicketIds([...sendingRef.current])
    }
  }

  return (
    <MemberPortalLayout
      activeNav="support"
      title="PHIẾU HỖ TRỢ CỦA TÔI"
      subtitle="Gửi yêu cầu tới lễ tân và theo dõi phản hồi. Bấm Làm mới để xem cập nhật mới nhất."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="grid grid-cols-1 items-start gap-[24px] xl:grid-cols-[1fr_420px]">
        {/* Left: My Tickets List (Figma 37:338) */}
        <section className="flex min-w-0 flex-col gap-[16px]">
          <div className="flex flex-wrap items-center gap-[8px]">
            {STATUS_FILTERS.map((pill) => (
              <button
                key={pill.id}
                type="button"
                aria-pressed={statusFilter === pill.id}
                onClick={() => changeFilters({ status: pill.id })}
                className={`rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase transition-colors ${
                  statusFilter === pill.id
                    ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                    : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                {pill.label}
              </button>
            ))}
            <select
              aria-label="Lọc theo loại yêu cầu"
              value={categoryFilter}
              onChange={(e) =>
                changeFilters({ category: e.target.value as 'all' | TicketCategory })
              }
              className="h-[36px] rounded-[4px] border border-border-subtle bg-bg-elevated px-[10px] font-sans text-[12px] text-text-primary"
            >
              <option value="all">Mọi loại yêu cầu</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {!env.useMockApi && (
              <button
                type="button"
                onClick={() => refresh()}
                className="ml-auto font-sans text-[12px] font-semibold text-brand-orange"
              >
                Làm mới danh sách
              </button>
            )}
          </div>

          {list.resource.status === 'loading' && listData && (
            <p role="status" className="font-sans text-[12px] text-text-muted">
              Đang cập nhật danh sách...
            </p>
          )}
          {list.resource.status === 'error' && (
            <InlineBanner
              variant="error"
              title="Không tải được danh sách phiếu"
              description={
                listData
                  ? `${list.resource.message} Đang hiện danh sách đã tải trước đó.`
                  : list.resource.message
              }
              actionLabel="Thử lại"
              onAction={() => refresh()}
            />
          )}
          {hiddenDraftTicketId && (
            <p role="status" className="font-sans text-[12px] text-status-warning">
              Nội dung phản hồi chưa gửi của phiếu #HT-{hiddenDraftTicketId} vẫn được giữ. Phiếu không
              có trong danh sách đang xem; bỏ bộ lọc để mở lại.
            </p>
          )}
          {list.resource.status === 'loading' && !listData ? (
            <p role="status" className="font-sans text-[14px] text-text-secondary">
              Đang tải phiếu hỗ trợ...
            </p>
          ) : list.resource.status === 'error' && !listData ? null : visibleTickets.length === 0 ? (
            <div className="rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] text-center">
              <p className="font-sans text-[14px] text-text-secondary">
                {statusFilter === 'all' && categoryFilter === 'all' && page === 1
                  ? 'Bạn chưa có phiếu hỗ trợ nào.'
                  : 'Không có phiếu hỗ trợ nào khớp bộ lọc hoặc trang này.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-[14px]">
              {visibleTickets.map((ticket) => (
                <TicketCard
                  key={ticket.id}
                  ticket={ticket}
                  isExpanded={expandedTicketId === ticket.id}
                  onToggle={() =>
                    setExpandedTicketId(expandedTicketId === ticket.id ? null : ticket.id)
                  }
                  version={threadVersionByTicket[ticket.id] ?? 0}
                  mockReplies={mockRepliesByTicket[ticket.id] ?? []}
                  draft={replyDraftByTicket[ticket.id] ?? ''}
                  onDraftChange={(value) => {
                    setReplyDraftByTicket((prev) => ({ ...prev, [ticket.id]: value }))
                    setReplyErrorByTicket((prev) => ({ ...prev, [ticket.id]: '' }))
                  }}
                  isSending={sendingTicketIds.includes(ticket.id)}
                  replyError={replyErrorByTicket[ticket.id]}
                  onSend={() => {
                    void handleSendReply(ticket)
                  }}
                  onRefresh={() => refresh(ticket.id)}
                />
              ))}
            </div>
          )}

          {totalPages !== null && (totalPages > 1 || page > 1) && (
            <nav aria-label="Phân trang phiếu hỗ trợ" className="flex items-center gap-[12px]">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage(Math.min(page - 1, totalPages))}
              >
                Trang trước
              </Button>
              <span className="font-sans text-[13px] text-text-secondary">
                Trang {page} / {totalPages} · {totalCount} phiếu
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </Button>
            </nav>
          )}
        </section>

        {/* Right: Quick Create Ticket Form (Figma 37:355) */}
        <aside className="sticky top-[24px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
          <form onSubmit={handleSubmit} noValidate>
            {/* Locked while sending: success clears the form, so later edits would be lost. */}
            <fieldset disabled={isCreating} className="flex min-w-0 flex-col gap-[16px]">
              <div>
                <h2 className="font-display text-[22px] font-bold uppercase text-text-primary">
                  TẠO PHIẾU NHANH
                </h2>
                <p className="mt-[2px] font-sans text-[13px] text-text-muted">
                  <span className="text-brand-orange">*</span> Thông tin bắt buộc
                </p>
              </div>

              {formError ? (
                <InlineBanner
                  variant="error"
                  title="Chưa gửi được phiếu hỗ trợ"
                  description={formError}
                />
              ) : null}

              <div className="flex flex-col gap-[6px]">
                <label
                  htmlFor="ticket-category"
                  className="font-sans text-[13px] font-medium text-text-primary"
                >
                  Loại yêu cầu <span className="text-brand-orange">*</span>
                </label>
                <select
                  id="ticket-category"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value as TicketCategory)
                    clearFieldError('room', 'equipment')
                  }}
                  className="h-[44px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[14px] font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {/* Conditional Facility Fields (UC17) */}
              {isFacilityCategory ? (
                <div className="flex flex-col gap-[12px] rounded-[4px] border border-brand-orange/35 bg-brand-orange/5 p-[14px]">
                  <p className="font-sans text-[11px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                    Thông tin cơ sở vật chất
                  </p>

                  {rooms.resource.status === 'error' && (
                    <InlineBanner
                      variant="error"
                      title="Không tải được danh sách phòng"
                      description={rooms.resource.message}
                      actionLabel="Thử lại"
                      onAction={rooms.retry}
                    />
                  )}
                  <div className="flex flex-col gap-[6px]">
                    <label
                      htmlFor="ticket-room"
                      className="font-sans text-[13px] font-medium text-text-primary"
                    >
                      Phòng tập / Khu vực <span className="text-brand-orange">*</span>
                    </label>
                    {env.useMockApi ? (
                      <select
                        id="ticket-room"
                        value={roomName}
                        {...fieldA11y('ticket-room', fieldErrors.room)}
                        onChange={(e) => {
                          setRoomName(e.target.value)
                          clearFieldError('room')
                        }}
                        className="h-[42px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-60"
                      >
                        {FACILITY_ROOMS.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        id="ticket-room"
                        value={selectedRoomId}
                        disabled={rooms.resource.status !== 'ready'}
                        {...fieldA11y('ticket-room', fieldErrors.room)}
                        onChange={(e) => {
                          setSelectedRoomId(e.target.value)
                          setSelectedEquipmentId('')
                          clearFieldError('room', 'equipment')
                        }}
                        className="h-[42px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-60"
                      >
                        <option value="">
                          {rooms.resource.status === 'loading' ? 'Đang tải phòng...' : 'Chọn phòng'}
                        </option>
                        {roomOptions.map((item) => (
                          <option key={item.id} value={String(item.id)}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <FieldError id="ticket-room" message={fieldErrors.room} />
                  </div>

                  {room.resource.status === 'error' && (
                    <InlineBanner
                      variant="error"
                      title="Không tải được thiết bị của phòng"
                      description={room.resource.message}
                      actionLabel="Thử lại"
                      onAction={room.retry}
                    />
                  )}
                  <div className="flex flex-col gap-[6px]">
                    <label
                      htmlFor="ticket-equipment"
                      className="font-sans text-[13px] font-medium text-text-primary"
                    >
                      Thiết bị gặp sự cố <span className="text-brand-orange">*</span>
                    </label>
                    {env.useMockApi ? (
                      <input
                        id="ticket-equipment"
                        type="text"
                        value={equipmentName}
                        {...fieldA11y('ticket-equipment', fieldErrors.equipment)}
                        onChange={(e) => {
                          setEquipmentName(e.target.value)
                          clearFieldError('equipment')
                        }}
                        placeholder="VD: Máy chạy bộ số 3, Bao cát nặng #5..."
                        className="h-[42px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-60 placeholder:text-text-muted"
                      />
                    ) : (
                      <select
                        id="ticket-equipment"
                        value={equipmentId}
                        disabled={equipmentOptions.length === 0}
                        {...fieldA11y('ticket-equipment', fieldErrors.equipment)}
                        onChange={(e) => {
                          setSelectedEquipmentId(e.target.value)
                          clearFieldError('equipment')
                        }}
                        className="h-[42px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-60"
                      >
                        <option value="">
                          {room.resource.status === 'loading' ? 'Đang tải thiết bị...' : 'Chọn thiết bị'}
                        </option>
                        {equipmentOptions.map((item) => (
                          <option key={item.equipmentId} value={String(item.equipmentId)}>
                            {item.equipmentName}
                          </option>
                        ))}
                      </select>
                    )}
                    <FieldError id="ticket-equipment" message={fieldErrors.equipment} />
                    {room.resource.status === 'ready' && equipmentOptions.length === 0 && (
                      <p role="status" className="font-sans text-[12px] text-status-warning">
                        Phòng này chưa có thiết bị trong hệ thống nên chưa thể gửi phiếu báo hỏng.
                        Bạn có thể chọn loại Khác và mô tả sự cố.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-[6px]">
                <label
                  htmlFor="ticket-title"
                  className="font-sans text-[13px] font-medium text-text-primary"
                >
                  Tiêu đề <span className="text-brand-orange">*</span>
                </label>
                <input
                  id="ticket-title"
                  type="text"
                  value={title}
                  {...fieldA11y('ticket-title', titleError)}
                  onChange={(e) => {
                    setTitle(e.target.value)
                    clearFieldError('title')
                  }}
                  placeholder="Nhập tóm tắt vấn đề cần hỗ trợ"
                  className="h-[44px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[14px] font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                />
                <FieldError id="ticket-title" message={titleError} />
              </div>

              <div className="flex flex-col gap-[6px]">
                <label
                  htmlFor="ticket-content"
                  className="font-sans text-[13px] font-medium text-text-primary"
                >
                  Nội dung chi tiết <span className="text-brand-orange">*</span>
                </label>
                <textarea
                  id="ticket-content"
                  rows={4}
                  value={content}
                  {...fieldA11y('ticket-content', contentError)}
                  onChange={(e) => {
                    setContent(e.target.value)
                    clearFieldError('content')
                  }}
                  placeholder="Mô tả rõ tình huống, mã đơn hoặc phòng tập..."
                  className="w-full resize-none rounded-[4px] border border-[#2a2725] bg-[#151413] p-[14px] font-sans text-[14px] leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                />
                <FieldError id="ticket-content" message={contentError} />
              </div>

              <Button
                type="submit"
                variant="primary"
                fullWidth
                isLoading={isCreating}
                loadingText="ĐANG GỬI..."
              >
                GỬI PHIẾU HỖ TRỢ
              </Button>
            </fieldset>
          </form>
        </aside>
      </div>
    </MemberPortalLayout>
  )
}
