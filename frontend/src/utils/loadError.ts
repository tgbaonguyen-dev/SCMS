import { ApiError } from '@/lib/http/httpClient'

/** What went wrong with a read, so a screen can tell "nothing there" from "could not ask". */
export type LoadFailureKind = 'not-found' | 'network' | 'server' | 'forbidden' | 'other'

export interface LoadFailure {
  kind: LoadFailureKind
  status?: number
  /** Vietnamese text that is safe to show to the user. */
  message: string
}

const NETWORK_MESSAGE = 'Không thể kết nối máy chủ. Kiểm tra kết nối mạng rồi thử lại.'
const SERVER_MESSAGE = 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau ít phút.'
const NOT_FOUND_MESSAGE = 'Không tìm thấy dữ liệu bạn yêu cầu.'
const FORBIDDEN_MESSAGE = 'Bạn không có quyền xem nội dung này.'

/**
 * Classifies a failed read. HTTP 404 is a real answer ("it does not exist"); a network
 * failure or a 5xx is not, and must offer a retry instead of looking like an empty result.
 */
export function toLoadFailure(error: unknown, fallback = 'Không thể tải dữ liệu. Vui lòng thử lại.'): LoadFailure {
  if (error instanceof ApiError) {
    if (error.status === 0 || error.code === 'NETWORK_ERROR') {
      return { kind: 'network', status: 0, message: NETWORK_MESSAGE }
    }
    if (error.status === 404) return { kind: 'not-found', status: 404, message: NOT_FOUND_MESSAGE }
    if (error.status === 401 || error.status === 403) {
      return { kind: 'forbidden', status: error.status, message: FORBIDDEN_MESSAGE }
    }
    if (error.status >= 500) return { kind: 'server', status: error.status, message: SERVER_MESSAGE }
    return { kind: 'other', status: error.status, message: error.message || fallback }
  }
  return { kind: 'other', message: fallback }
}

/** True for an aborted request (route change, newer search); never show it as an error. */
export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}
