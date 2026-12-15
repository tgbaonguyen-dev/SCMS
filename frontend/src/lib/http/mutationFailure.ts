import { stripRuleCodes } from '@/utils/uiCopy'
import { ApiError } from './httpClient'

/**
 * How a failed write ended, for flows that must never repeat a mutation on their own.
 * - `rejected`: the server itself refused the request (a recognised status AND the backend's own error envelope with a
 *   `code`), so the write did not happen and the form may be corrected and sent again.
 * - `unresolved`: no answer, a timeout, a 5xx, a refusal that does not carry the backend's envelope (a proxy or gateway
 *   page), or anything that is not an `ApiError`. The write may or may not have been applied, so the caller must keep the
 *   operation fenced until it is settled by an authoritative read.
 */
export interface MutationFailure {
  kind: 'rejected' | 'unresolved'
  message: string
  status: number
  traceId?: string
}

/** Statuses the application itself answers with before it changes anything (validation, permission, state conflict). */
const DEFINITE_REJECTION_STATUSES: ReadonlySet<number> = new Set([400, 401, 403, 404, 409, 422])

export function classifyMutationFailure(
  error: unknown,
  rejectedFallback: string,
  unresolvedMessage: string,
): MutationFailure {
  if (error instanceof ApiError) {
    const fromBackend = Boolean(error.code) && !/^HTTP_\d+$/.test(error.code) && error.code !== 'NETWORK_ERROR'
    if (DEFINITE_REJECTION_STATUSES.has(error.status) && (fromBackend || error.fieldErrors !== undefined)) {
      return {
        kind: 'rejected',
        message: stripRuleCodes(error.message) || rejectedFallback,
        status: error.status,
        traceId: error.traceId,
      }
    }
    return { kind: 'unresolved', message: unresolvedMessage, status: error.status, traceId: error.traceId }
  }
  return { kind: 'unresolved', message: unresolvedMessage, status: 0 }
}

/**
 * A 2xx answer that does not have the shape the contract promises. The server may well have applied the write, so the
 * caller must treat the outcome as unresolved (never as a success and never as a rejection) and offer a check first.
 */
export class UnverifiedAcknowledgementError extends Error {
  constructor(what: string) {
    super(`Máy chủ trả về phản hồi không đọc được cho ${what}.`)
    this.name = 'UnverifiedAcknowledgementError'
  }
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A positive safe integer, the shape of every identifier the backend returns. */
export const isPositiveId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
