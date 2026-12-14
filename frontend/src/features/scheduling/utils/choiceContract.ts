import { ApiError } from '@/lib/http/httpClient'
import type {
  BackendEnrollmentResultDto,
  BackendMemberDashboardResponse,
  BackendMemberPendingOrderDto,
  BackendMemberTodoItemDto,
} from '@/features/scheduling/api/schedulingApi'

/**
 * What the backend promises for POST /api/enrollments/{id}/cancelled-class-choice (EnrollmentService.ChooseCancelledClass…,
 * EnrollmentResultDto, GlobalExceptionMiddleware). HTTP 200 alone proves nothing: the body must match the contract.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const isPositiveInt = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0

const isIsoDate = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value))

export type ChoiceResponse =
  | { kind: 'refund' }
  | { kind: 'free-transfer' }
  | { kind: 'paid-transfer'; orderId: number; orderCode: string; amount: number; expiresAt: string }

/**
 * Refund: EnrollmentResultDto of the source enrolment with Status AWAITING_REFUND.
 * Transfer: ClassId is the target class; a free transfer is ENROLLED with no order, a paid one is PENDING_PAYMENT with
 * OrderId, OrderCode, Amount, ExpiresAt and PriceDiff equal to Amount.
 * Anything else (null body, empty object, another status, a missing field) is not a success: returns null.
 */
export function validateChoiceResponse(
  body: unknown,
  expected: { noticeId: string; choice: 'REFUND' | 'TRANSFER'; targetClassId?: string },
): ChoiceResponse | null {
  if (!isRecord(body)) return null
  const dto = body as Partial<BackendEnrollmentResultDto> & Record<string, unknown>
  if (!isPositiveInt(dto.enrollmentId) || String(dto.enrollmentId) !== expected.noticeId) return null
  if (typeof dto.status !== 'string' || !isPositiveInt(dto.classId) || !isPositiveInt(dto.memberId)) return null

  if (expected.choice === 'REFUND') {
    return dto.status === 'AWAITING_REFUND' ? { kind: 'refund' } : null
  }

  if (String(dto.classId) !== expected.targetClassId) return null
  if (!isPositiveInt(dto.transferredToEnrollmentId)) return null
  if (dto.status === 'ENROLLED') {
    // A free transfer carries no order and no positive price difference.
    const noOrder = dto.orderId === null || dto.orderId === undefined
    const noDiff = dto.priceDiff === null || dto.priceDiff === undefined || (typeof dto.priceDiff === 'number' && dto.priceDiff <= 0)
    return noOrder && noDiff ? { kind: 'free-transfer' } : null
  }
  if (dto.status === 'PENDING_PAYMENT') {
    if (
      isPositiveInt(dto.orderId) &&
      typeof dto.orderCode === 'string' &&
      dto.orderCode.length > 0 &&
      isPositiveInt(dto.amount) &&
      dto.priceDiff === dto.amount &&
      isIsoDate(dto.expiresAt)
    ) {
      return { kind: 'paid-transfer', orderId: dto.orderId, orderCode: dto.orderCode, amount: dto.amount, expiresAt: dto.expiresAt }
    }
  }
  return null
}

/**
 * A rejection that proves this request changed nothing. The service throws every business error before SaveChanges, and
 * the middleware answers with the exception's own status and code. Only these (status, code) pairs are trusted:
 * 400 BUSINESS_RULE_VIOLATION / VALIDATION_ERROR / BAD_REQUEST, 403 FORBIDDEN, 404 NOT_FOUND and 409 CONFLICT.
 * A 409 CONCURRENCY_CONFLICT means another write interleaved, so the state is unknown. A code the client synthesized
 * (HTTP_<status>, from a proxy or a body that was not JSON), 401, 408, 429 and every 5xx are not trusted either.
 */
export function isConfirmedRejection(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false
  const { status, code } = error
  if (status === 400) return code === 'BUSINESS_RULE_VIOLATION' || code === 'VALIDATION_ERROR' || code === 'BAD_REQUEST'
  if (status === 403) return code === 'FORBIDDEN'
  if (status === 404) return code === 'NOT_FOUND'
  if (status === 409) return code === 'CONFLICT'
  return false
}

export interface DashboardSnapshot {
  todoItems: BackendMemberTodoItemDto[]
  pendingOrders: BackendMemberPendingOrderDto[]
}

const isTodo = (value: unknown): value is BackendMemberTodoItemDto =>
  isRecord(value) && typeof value.type === 'string' && (typeof value.referenceId === 'number' || typeof value.referenceId === 'string')

const isPendingOrder = (value: unknown): value is BackendMemberPendingOrderDto =>
  isRecord(value) &&
  (typeof value.orderId === 'number' || typeof value.orderId === 'string') &&
  typeof value.orderType === 'string' &&
  typeof value.orderCode === 'string' &&
  typeof value.amount === 'number' &&
  typeof value.expiresAt === 'string'

/**
 * A dashboard read is authoritative only when both collections are present, are arrays and hold well-formed items.
 * An empty array is a valid empty collection; a missing field or a malformed item is an incomplete read (null).
 */
export function validateDashboard(body: unknown): DashboardSnapshot | null {
  if (!isRecord(body)) return null
  const dto = body as Partial<BackendMemberDashboardResponse>
  if (!Array.isArray(dto.todoItems) || !Array.isArray(dto.pendingOrders)) return null
  if (!dto.todoItems.every(isTodo) || !dto.pendingOrders.every(isPendingOrder)) return null
  return { todoItems: dto.todoItems, pendingOrders: dto.pendingOrders }
}

export const isDifferenceOrder = (order: { orderType: string }): boolean => order.orderType.toUpperCase().includes('DIFF')

export const isCancelledNotice = (todo: { type: string }): boolean => todo.type.toUpperCase().includes('CANCELLED')
