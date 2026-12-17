import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult, PaginationQuery } from '@/types/api.types'
import {
  TICKET_CATEGORY,
  TICKET_STATUS,
  type SupportTicket,
  type TicketImage,
  type TicketCategory,
  type TicketStatus,
} from '../types/support.types'

/* --- Backend DTO Contracts (SCMS.Business.Services.Support & Catalog) --- */

/** Matches SupportTicketReplyDto */
export interface BackendSupportTicketReplyDto {
  id: number
  ticketId: number
  authorId: number
  authorName: string
  content: string
  statusAfter?: string | null
  createdAt: string
}

/** Matches SupportTicketListItemDto & SupportTicketDetailDto */
export interface BackendSupportTicketDto {
  images?: TicketImage[]
  id: number
  ownerId: number
  ownerName: string
  category: string
  title: string
  content?: string
  roomId?: number | null
  roomName?: string | null
  equipmentId?: number | null
  equipmentName?: string | null
  status: string
  createdAt: string
  updatedAt: string
  replies?: BackendSupportTicketReplyDto[]
}

export interface SupportTicketsQuery extends PaginationQuery {
  status?: string
  category?: string
  memberId?: number
}

/** Matches CreateSupportTicketRequest (FACILITY requires both roomId > 0 and equipmentId > 0) */
export interface CreateSupportTicketRequestDto {
  images?: TicketImage[]
  ownerId?: number
  category: 'PAYMENT' | 'CLASS' | 'ACCOUNT' | 'FACILITY' | 'OTHER'
  title: string
  content: string
  roomId?: number
  equipmentId?: number
}

/* --- Mappers --- */

export function mapUiCategoryToApiCode(
  category: TicketCategory,
): CreateSupportTicketRequestDto['category'] {
  switch (category) {
    case TICKET_CATEGORY.Payment:
      return 'PAYMENT'
    case TICKET_CATEGORY.Class:
      return 'CLASS'
    case TICKET_CATEGORY.Account:
      return 'ACCOUNT'
    case TICKET_CATEGORY.Facility:
      return 'FACILITY'
    default:
      return 'OTHER'
  }
}

export function mapUiStatusToApiCode(status: TicketStatus): 'NEW' | 'IN_PROGRESS' | 'DONE' {
  if (status === TICKET_STATUS.InProgress) return 'IN_PROGRESS'
  return status === TICKET_STATUS.Done ? 'DONE' : 'NEW'
}

function mapApiCategoryToUi(category: string): TicketCategory {
  const upper = category.trim().toUpperCase()
  if (upper === 'PAYMENT' || category === TICKET_CATEGORY.Payment) return TICKET_CATEGORY.Payment
  if (upper === 'CLASS' || category === TICKET_CATEGORY.Class) return TICKET_CATEGORY.Class
  if (upper === 'ACCOUNT' || category === TICKET_CATEGORY.Account) return TICKET_CATEGORY.Account
  if (upper === 'FACILITY' || category === TICKET_CATEGORY.Facility) return TICKET_CATEGORY.Facility
  return TICKET_CATEGORY.Other
}

function mapApiStatusToUi(status: string): TicketStatus {
  const upper = status.trim().toUpperCase()
  if (upper === 'IN_PROGRESS' || upper === 'INPROGRESS') return TICKET_STATUS.InProgress
  if (upper === 'RESOLVED' || upper === 'CLOSED' || upper === 'DONE') return TICKET_STATUS.Done
  return TICKET_STATUS.New
}

export function mapSupportTicketDtoToUi(dto: BackendSupportTicketDto): SupportTicket {
  return {
    id: String(dto.id),
    ticketCode: `HT-${dto.id}`,
    category: mapApiCategoryToUi(dto.category),
    title: dto.title,
    content: dto.content ?? '',
    images: dto.images,
    roomName: dto.roomName ?? undefined,
    equipmentName: dto.equipmentName ?? undefined,
    status: mapApiStatusToUi(dto.status),
    createdAtIso: dto.createdAt,
    replies: (dto.replies ?? []).map((reply) => ({
      id: String(reply.id),
      authorName: reply.authorName,
      authorRole: reply.authorId === dto.ownerId ? 'Học viên' : 'Nhân viên hỗ trợ',
      content: reply.content,
      createdAtIso: reply.createdAt,
    })),
  }
}

/* --- REST API Functions --- */

/** UC17 (M12) — GET /api/support-tickets (Authorize) */
export function getSupportTicketsApi(
  query: SupportTicketsQuery = {},
  signal?: AbortSignal,
): Promise<PagedResult<BackendSupportTicketDto>> {
  return httpRequest<PagedResult<BackendSupportTicketDto>>('/api/support-tickets', {
    method: 'GET',
    auth: true,
    query: {
      status: query.status,
      category: query.category,
      memberId: query.memberId,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 50,
    },
    signal,
  })
}

/** UC17 (M12) — GET /api/support-tickets/{id} (Authorize) */
export function getSupportTicketDetailApi(
  ticketId: number | string,
  signal?: AbortSignal,
): Promise<BackendSupportTicketDto> {
  return httpRequest<BackendSupportTicketDto>(
    `/api/support-tickets/${encodeURIComponent(String(ticketId))}`,
    {
      method: 'GET',
      auth: true,
      signal,
    },
  )
}

/** UC17 (M12) — POST /api/support-tickets (Authorize) */
export function createSupportTicketApi(
  payload: CreateSupportTicketRequestDto,
  signal?: AbortSignal,
): Promise<BackendSupportTicketDto> {
  return httpRequest<BackendSupportTicketDto>('/api/support-tickets', {
    method: 'POST',
    auth: true,
    body: {
      ownerId: payload.ownerId,
      category: payload.category,
      title: payload.title,
      content: payload.content,
      images: payload.images?.length ? payload.images : undefined,
      roomId: payload.roomId !== undefined ? Number(payload.roomId) : undefined,
      equipmentId: payload.equipmentId !== undefined ? Number(payload.equipmentId) : undefined,
    },
    signal,
  })
}

/** UC17 (M12 / R10) — POST /api/support-tickets/{id}/replies (Authorize) */
export function replySupportTicketApi(
  ticketId: number | string,
  content: string,
  signal?: AbortSignal,
): Promise<BackendSupportTicketReplyDto> {
  return httpRequest<BackendSupportTicketReplyDto>(
    `/api/support-tickets/${encodeURIComponent(String(ticketId))}/replies`,
    {
      method: 'POST',
      auth: true,
      body: { content },
      signal,
    },
  )
}

/** UC17 (R10) — PATCH /api/support-tickets/{id}/status (ticket.handle, 1-way NEW -> IN_PROGRESS -> DONE) */
export function updateSupportTicketStatusApi(
  ticketId: number | string,
  status: 'IN_PROGRESS' | 'DONE',
  signal?: AbortSignal,
): Promise<BackendSupportTicketDto> {
  return httpRequest<BackendSupportTicketDto>(
    `/api/support-tickets/${encodeURIComponent(String(ticketId))}/status`,
    {
      method: 'PATCH',
      auth: true,
      body: { status },
      signal,
    },
  )
}
