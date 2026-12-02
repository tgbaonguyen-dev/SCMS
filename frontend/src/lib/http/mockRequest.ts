import { env } from '@/config/env'
import { ApiError, httpRequest } from './httpClient'

export function mockRequest<T>(operation: string, body?: unknown, auth = true, allowUnauthorized = false) {
  if (import.meta.env.DEV && env.useMockAuth) {
    return httpRequest<T>(`/__scms_mock/${operation}`, {
      baseUrl: '', method: 'POST', body: body ?? {}, auth, allowUnauthorized,
    })
  }
  return Promise.reject(new ApiError({
    status: 503, code: 'HTTP_503', message: 'Chức năng này hiện khả dụng trong chế độ mô phỏng.',
  }))
}
