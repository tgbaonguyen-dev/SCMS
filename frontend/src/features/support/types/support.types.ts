export const TICKET_CATEGORY = {
  Payment: 'Thanh toán',
  Class: 'Lớp học',
  Account: 'Tài khoản',
  Facility: 'Cơ sở vật chất',
  Other: 'Khác',
} as const

export type TicketCategory = (typeof TICKET_CATEGORY)[keyof typeof TICKET_CATEGORY]

export const TICKET_STATUS = {
  New: 'Mới',
  InProgress: 'Đang xử lý',
  Done: 'Đã xong',
} as const

export type TicketStatus = (typeof TICKET_STATUS)[keyof typeof TICKET_STATUS]

/** UC17 input limits, matching the backend validators. */
export const TICKET_LIMITS = { title: 150, content: 2000, reply: 2000 } as const

export interface SupportTicketReply {
  id: string
  authorName: string
  authorRole: string
  content: string
  createdAtIso: string
}

export interface TicketImage {
  contentType: string
  content: string
}

export interface SupportTicket {
  images?: TicketImage[]
  id: string
  ticketCode: string
  category: TicketCategory
  title: string
  content: string
  roomName?: string
  equipmentName?: string
  status: TicketStatus
  createdAtIso: string
  replies: SupportTicketReply[]
}

export interface CreateSupportTicketInput {
  images?: TicketImage[]
  category: TicketCategory
  title: string
  content: string
  roomId?: string
  roomName?: string
  equipmentId?: string
  equipmentName?: string
}
