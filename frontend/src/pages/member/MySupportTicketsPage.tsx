import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getFacilityEquipmentApi,
  getFacilityRoomsApi,
  getSupportTicketDetailApi,
  mapSupportTicketDtoToUi,
  replySupportTicketApi,
  type BackendEquipmentDto,
  type BackendRoomDto,
} from '@/features/support/api/supportApi'
import {
  TICKET_CATEGORY,
  TICKET_STATUS,
  type SupportTicket,
  type TicketCategory,
  type TicketStatus,
} from '@/features/support/types/support.types'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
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

/**
 * Screen: M12 · Phiếu hỗ trợ của tôi (Danh sách + Tạo phiếu nhanh) | UC17 | Figma: 37:301
 */
export function MySupportTicketsPage({ onNavigate, onLoggedOut }: MySupportTicketsPageProps) {
  const { session } = useAuth()
  const { tickets, createSupportTicket } = useMemberPortal()
  const { showToast } = useToast()

  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all')
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(
    () => tickets[0]?.id ?? null,
  )
  const [replyDraftByTicket, setReplyDraftByTicket] = useState<Record<string, string>>({})
  const [isReplyingTicketId, setIsReplyingTicketId] = useState<string | null>(null)

  const [category, setCategory] = useState<TicketCategory>(TICKET_CATEGORY.Payment)
  const [rooms, setRooms] = useState<BackendRoomDto[]>([])
  const [equipments, setEquipments] = useState<BackendEquipmentDto[]>([])
  const [selectedRoomId, setSelectedRoomId] = useState<string>('')
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>('')
  const [roomName, setRoomName] = useState<string>(FACILITY_ROOMS[0])
  const [equipmentName, setEquipmentName] = useState('')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [ticketDetailsById, setTicketDetailsById] = useState<Record<string, SupportTicket>>({})

  const isFacilityCategory = category === TICKET_CATEGORY.Facility

  useEffect(() => {
    if (env.useMockApi || !isFacilityCategory) return
    if (rooms.length > 0 && equipments.length > 0) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void Promise.allSettled([
        getFacilityRoomsApi(controller.signal),
        getFacilityEquipmentApi(controller.signal),
      ]).then(([roomsRes, eqRes]) => {
        if (roomsRes.status === 'fulfilled' && roomsRes.value.items.length > 0) {
          setRooms(roomsRes.value.items)
          setSelectedRoomId((prev) => prev || String(roomsRes.value.items[0].id))
          setRoomName(roomsRes.value.items[0].name)
        }
        if (eqRes.status === 'fulfilled' && eqRes.value.items.length > 0) {
          setEquipments(eqRes.value.items)
          setSelectedEquipmentId((prev) => prev || String(eqRes.value.items[0].id))
          setEquipmentName(eqRes.value.items[0].name)
        }
      })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [equipments.length, isFacilityCategory, rooms.length])

  useEffect(() => {
    if (env.useMockApi || !expandedTicketId) return
    if (ticketDetailsById[expandedTicketId]) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getSupportTicketDetailApi(expandedTicketId, controller.signal)
        .then((dto) => {
          setTicketDetailsById((prev) => ({
            ...prev,
            [expandedTicketId]: mapSupportTicketDtoToUi(dto),
          }))
        })
        .catch(() => {
          // keep list item fallback
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [expandedTicketId, ticketDetailsById])

  const filteredTickets = useMemo(
    () =>
      tickets
        .map((item) => ticketDetailsById[item.id] ?? item)
        .filter((item) => (statusFilter === 'all' ? true : item.status === statusFilter)),
    [statusFilter, ticketDetailsById, tickets],
  )

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    const trimmedTitle = title.trim()
    const trimmedContent = content.trim()
    const trimmedEquipment = equipmentName.trim()

    if (trimmedTitle.length < 5) {
      setFormError('Vui lòng nhập tiêu đề tối thiểu 5 ký tự.')
      return
    }
    if (trimmedContent.length < 10) {
      setFormError('Vui lòng mô tả chi tiết vấn đề tối thiểu 10 ký tự.')
      return
    }
    if (isFacilityCategory) {
      if (!env.useMockApi) {
        if (!selectedRoomId || !selectedEquipmentId) {
          setFormError(
            'Phiếu báo hỏng cơ sở vật chất (FACILITY) bắt buộc chọn cả phòng tập và thiết bị.',
          )
          return
        }
      } else if (!roomName || trimmedEquipment.length < 2) {
        setFormError('Với yêu cầu Cơ sở vật chất, vui lòng chọn phòng tập và ghi rõ tên thiết bị.')
        return
      }
    }

    const chosenRoom = rooms.find((r) => String(r.id) === selectedRoomId)
    const chosenEquipment = equipments.find((eq) => String(eq.id) === selectedEquipmentId)

    const result = await createSupportTicket({
      category,
      title: trimmedTitle,
      content: trimmedContent,
      roomId: isFacilityCategory && selectedRoomId ? selectedRoomId : undefined,
      roomName: isFacilityCategory ? (chosenRoom?.name ?? roomName) : undefined,
      equipmentId: isFacilityCategory && selectedEquipmentId ? selectedEquipmentId : undefined,
      equipmentName: isFacilityCategory ? (chosenEquipment?.name ?? trimmedEquipment) : undefined,
    })

    if (!result.ok || !result.data) {
      setFormError(result.error ?? 'Không thể gửi phiếu hỗ trợ.')
      return
    }

    setTitle('')
    setContent('')
    setEquipmentName('')
    setExpandedTicketId(result.data.id)
    setStatusFilter('all')

    showToast({
      variant: 'success',
      title: `Đã gửi phiếu hỗ trợ #${result.data.ticketCode}`,
      description: 'Lễ tân đã nhận được yêu cầu và sẽ phản hồi trong thời gian sớm nhất.',
    })
  }

  const handleSendReply = async (ticket: SupportTicket) => {
    const draft = (replyDraftByTicket[ticket.id] ?? '').trim()
    if (draft.length < 2) {
      showToast({
        variant: 'warning',
        title: 'Nội dung phản hồi quá ngắn',
        description: 'Vui lòng nhập nội dung phản hồi trước khi gửi.',
      })
      return
    }

    setIsReplyingTicketId(ticket.id)
    try {
      if (env.useMockApi) {
        const mockReply = {
          id: `rep-${Date.now()}`,
          authorName: session?.user.fullName ?? 'Học viên',
          authorRole: 'Học viên',
          content: draft,
          createdAtIso: new Date().toISOString(),
        }
        setTicketDetailsById((prev) => {
          const base = prev[ticket.id] ?? ticket
          return {
            ...prev,
            [ticket.id]: { ...base, replies: [...base.replies, mockReply] },
          }
        })
      } else {
        const dto = await replySupportTicketApi(ticket.id, draft)
        const nextReply = {
          id: String(dto.id),
          authorName: dto.authorName,
          authorRole: 'Học viên',
          content: dto.content,
          createdAtIso: dto.createdAt,
        }
        setTicketDetailsById((prev) => {
          const base = prev[ticket.id] ?? ticket
          return {
            ...prev,
            [ticket.id]: { ...base, replies: [...base.replies, nextReply] },
          }
        })
      }

      setReplyDraftByTicket((prev) => ({ ...prev, [ticket.id]: '' }))
      showToast({
        variant: 'success',
        title: 'Đã gửi phản hồi',
        description: `Phản hồi cho phiếu #${ticket.ticketCode} đã được ghi nhận.`,
      })
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Không thể gửi phản hồi',
        description: error instanceof ApiError ? error.message : 'Vui lòng thử lại sau.',
      })
    } finally {
      setIsReplyingTicketId(null)
    }
  }

  return (
    <MemberPortalLayout
      activeNav="support"
      title="PHIẾU HỖ TRỢ CỦA TÔI"
      subtitle="Gửi yêu cầu trực tiếp tới lễ tân và theo dõi phản hồi xử lý theo thời gian thực."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="grid grid-cols-1 items-start gap-[24px] xl:grid-cols-[1fr_420px]">
        {/* Left: My Tickets List (Figma 37:338) */}
        <section className="flex flex-col gap-[16px]">
          <div className="flex flex-wrap items-center gap-[8px]">
            {(
              [
                { id: 'all', label: `Tất cả (${tickets.length})` },
                {
                  id: TICKET_STATUS.New,
                  label: `Mới (${tickets.filter((t) => t.status === TICKET_STATUS.New).length})`,
                },
                {
                  id: TICKET_STATUS.InProgress,
                  label: `Đang xử lý (${tickets.filter((t) => t.status === TICKET_STATUS.InProgress).length})`,
                },
                {
                  id: TICKET_STATUS.Done,
                  label: `Đã xong (${tickets.filter((t) => t.status === TICKET_STATUS.Done).length})`,
                },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase transition-colors ${
                  statusFilter === pill.id
                    ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                    : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {filteredTickets.length === 0 ? (
            <div className="rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] text-center">
              <p className="font-sans text-[14px] text-text-secondary">
                Chưa có phiếu hỗ trợ nào ở trạng thái này.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-[14px]">
              {filteredTickets.map((ticket) => {
                const statusStyle = getTicketStatusStyle(ticket.status)
                const isExpanded = expandedTicketId === ticket.id
                const latestReply = ticket.replies[ticket.replies.length - 1]

                return (
                  <article
                    key={ticket.id}
                    className="flex flex-col gap-[12px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[22px] py-[20px] backdrop-blur-[8px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                        #{ticket.ticketCode} · {ticket.category} · {formatDateVn(ticket.createdAtIso)}
                      </span>
                      <StatusDot
                        tone={statusStyle.tone}
                        label={ticket.status}
                        textClassName={statusStyle.textClass}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedTicketId(isExpanded ? null : ticket.id)}
                      className="text-left"
                    >
                      <h2 className="font-display text-[20px] font-bold leading-[1.3] text-text-primary transition-colors hover:text-brand-orange">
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
                        <div>
                          <p className="font-sans text-[11px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                            Nội dung yêu cầu
                          </p>
                          <p className="mt-[4px] font-sans text-[13px] leading-[1.6] text-text-secondary">
                            {ticket.content}
                          </p>
                        </div>

                        {ticket.replies.length > 0 ? (
                          <div className="flex flex-col gap-[8px]">
                            <p className="font-sans text-[11px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                              Phản hồi từ trung tâm ({ticket.replies.length})
                            </p>
                            {ticket.replies.map((reply) => (
                              <div
                                key={reply.id}
                                className="rounded-[4px] border border-border-subtle bg-[#0e0e0e] p-[12px]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-sans text-[12px] font-semibold text-text-primary">
                                    {reply.authorRole} {reply.authorName}
                                  </span>
                                  <span className="font-sans text-[11px] text-text-muted">
                                    {formatDateVn(reply.createdAtIso)}
                                  </span>
                                </div>
                                <p className="mt-[4px] font-sans text-[13px] leading-[1.55] text-text-secondary">
                                  {reply.content}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="font-sans text-[12px] italic text-text-muted">
                            Chưa có phản hồi từ lễ tân. Yêu cầu đang nằm trong hàng đợi tiếp nhận.
                          </p>
                        )}

                        {ticket.status !== TICKET_STATUS.Done ? (
                          <div className="flex flex-col gap-[8px] border-t border-border-subtle pt-[10px] sm:flex-row">
                            <input
                              type="text"
                              value={replyDraftByTicket[ticket.id] ?? ''}
                              onChange={(e) =>
                                setReplyDraftByTicket((prev) => ({
                                  ...prev,
                                  [ticket.id]: e.target.value,
                                }))
                              }
                              placeholder="Nhập thêm thông tin hoặc phản hồi cho lễ tân..."
                              className="h-[40px] flex-1 rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              isLoading={isReplyingTicketId === ticket.id}
                              loadingText="ĐANG GỬI..."
                              onClick={() => {
                                void handleSendReply(ticket)
                              }}
                            >
                              GỬI PHẢN HỒI
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                )
              })}
            </div>
          )}
        </section>

        {/* Right: Quick Create Ticket Form (Figma 37:355) */}
        <aside className="sticky top-[24px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
          <form onSubmit={handleSubmit} className="flex flex-col gap-[16px]" noValidate>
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
                title="Thiếu thông tin phiếu hỗ trợ"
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
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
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
                  Thông tin cơ sở vật chất (UC17)
                </p>

                <div className="flex flex-col gap-[6px]">
                  <label
                    htmlFor="ticket-room"
                    className="font-sans text-[13px] font-medium text-text-primary"
                  >
                    Phòng tập / Khu vực <span className="text-brand-orange">*</span>
                  </label>
                  {rooms.length > 0 ? (
                    <select
                      id="ticket-room"
                      value={selectedRoomId}
                      onChange={(e) => {
                        setSelectedRoomId(e.target.value)
                        const found = rooms.find((r) => String(r.id) === e.target.value)
                        if (found) setRoomName(found.name)
                      }}
                      className="h-[42px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                    >
                      {rooms.map((room) => (
                        <option key={room.id} value={String(room.id)}>
                          {room.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      id="ticket-room"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      className="h-[42px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                    >
                      {FACILITY_ROOMS.map((room) => (
                        <option key={room} value={room}>
                          {room}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex flex-col gap-[6px]">
                  <label
                    htmlFor="ticket-equipment"
                    className="font-sans text-[13px] font-medium text-text-primary"
                  >
                    Thiết bị gặp sự cố <span className="text-brand-orange">*</span>
                  </label>
                  {equipments.length > 0 ? (
                    <select
                      id="ticket-equipment"
                      value={selectedEquipmentId}
                      onChange={(e) => {
                        setSelectedEquipmentId(e.target.value)
                        const found = equipments.find((eq) => String(eq.id) === e.target.value)
                        if (found) setEquipmentName(found.name)
                      }}
                      className="h-[42px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                    >
                      {equipments.map((eq) => (
                        <option key={eq.id} value={String(eq.id)}>
                          {eq.name} ({eq.category})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="ticket-equipment"
                      type="text"
                      value={equipmentName}
                      onChange={(e) => setEquipmentName(e.target.value)}
                      placeholder="VD: Máy chạy bộ số 3, Bao cát nặng #5..."
                      className="h-[42px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[12px] font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                    />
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
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nhập tóm tắt vấn đề cần hỗ trợ"
                className="h-[44px] w-full rounded-[4px] border border-[#2a2725] bg-[#151413] px-[14px] font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
              />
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
                onChange={(e) => setContent(e.target.value)}
                placeholder="Mô tả rõ tình huống, mã đơn hoặc phòng tập..."
                className="w-full resize-none rounded-[4px] border border-[#2a2725] bg-[#151413] p-[14px] font-sans text-[14px] leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
              />
            </div>

            <Button type="submit" variant="primary" fullWidth>
              GỬI PHIẾU HỖ TRỢ
            </Button>
          </form>
        </aside>
      </div>
    </MemberPortalLayout>
  )
}
