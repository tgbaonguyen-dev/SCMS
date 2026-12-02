import { ApiError } from '@/lib/http/httpClient'
import { createPortalSeed } from './memberPortalSeed'

export type PortalData = ReturnType<typeof createPortalSeed>
export type PortalState = Omit<PortalData, 'plans' | 'classes'>
export type PortalSnapshot = PortalData & { revision: number }

const snapshots = new Map<string, PortalSnapshot>()

export function getPortalData(memberId?: string): PortalSnapshot {
  if (!memberId) return { ...createPortalSeed(false), revision: 0 }
  const saved = snapshots.get(memberId)
  if (saved) return saved
  const initial = { ...createPortalSeed(memberId === 'mock-member-001'), revision: 0 }
  snapshots.set(memberId, initial)
  return initial
}

export function getPortalState(memberId: string): PortalState {
  return getPortalData(memberId)
}

export function setPortalState(memberId: string, data: PortalState, expected: unknown) {
  const current = getPortalData(memberId)
  if (current.revision !== expected) {
    throw new ApiError({ status: 409, code: 'CONFLICT', message: 'Dữ liệu đã thay đổi ở phiên khác.' })
  }
  if (!data) {
    throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Thiếu dữ liệu cổng học viên.' })
  }
  const collections = [data.membershipHistory, data.enrollments, data.sessions,
    data.cancelledChoices, data.orders, data.receipts, data.tickets]
  if (!collections.every((collection) => Array.isArray(collection) &&
      collection.every((item: unknown) => item !== null && typeof item === 'object')) ||
      !Number.isSafeInteger(data.orderSeq) || !Number.isSafeInteger(data.ticketSeq)) {
    throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Dữ liệu cổng học viên không hợp lệ.' })
  }
  snapshots.set(memberId, {
    plans: current.plans, classes: current.classes, revision: current.revision + 1,
    membershipHistory: data.membershipHistory, enrollments: data.enrollments, sessions: data.sessions,
    cancelledChoices: data.cancelledChoices, orders: data.orders, receipts: data.receipts,
    tickets: data.tickets, orderSeq: data.orderSeq, ticketSeq: data.ticketSeq,
  })
  return { revision: current.revision + 1 }
}
