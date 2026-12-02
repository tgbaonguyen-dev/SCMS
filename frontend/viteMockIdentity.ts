import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin, ViteDevServer } from 'vite'

const prefix = '/__scms_mock/'
type Dispatch = (operation: string, body: Record<string, unknown>, token: string) => unknown

function json(response: ServerResponse, status: number, payload: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(payload ?? null))
}

async function handle(server: ViteDevServer, request: IncomingMessage, response: ServerResponse) {
  if (request.method !== 'POST' || !request.headers['content-type']?.startsWith('application/json') ||
      request.headers['sec-fetch-site'] === 'cross-site') {
    json(response, 400, { message: 'Yêu cầu mô phỏng không hợp lệ.' })
    return
  }
  try {
    let raw = ''
    for await (const chunk of request) {
      raw += chunk
      if (raw.length > 8_000_000) {
        json(response, 413, { message: 'Dữ liệu mô phỏng quá lớn.' })
        return
      }
    }
    const body: unknown = JSON.parse(raw)
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      json(response, 400, { message: 'Dữ liệu mô phỏng không hợp lệ.' })
      return
    }
    const { dispatch } = await server.ssrLoadModule('/src/lib/mock/dispatch.ts') as { dispatch: Dispatch }
    const token = request.headers.authorization?.match(/^Bearer ([^ ]+)$/)?.[1] ?? ''
    const result = await dispatch(request.url!.slice(prefix.length), body as Record<string, unknown>, token)
    json(response, 200, result)
  } catch (error) {
    if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
      json(response, error.status, {
        message: error.message, code: 'code' in error ? error.code : undefined,
        errors: 'fieldErrors' in error ? error.fieldErrors : undefined,
        upcomingSessions: 'upcomingSessions' in error ? error.upcomingSessions : undefined,
        retryAfterMinutes: 'retryAfterMinutes' in error ? error.retryAfterMinutes : undefined,
      })
      return
    }
    json(response, 400, { message: 'Dữ liệu mô phỏng không hợp lệ.' })
  }
}

export function mockIdentity(): Plugin {
  return {
    name: 'scms-mock-identity',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith(prefix)) return next()
        void handle(server, request, response)
      })
    },
  }
}
