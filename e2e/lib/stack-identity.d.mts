export const API_PORT: number
export const WEB_PORT: number
export function assertLoopbackHttpUrl(value: string | undefined, expected: { name: string; port: number }): string
export function assertNoLegacyEnv(env: Record<string, string | undefined>): void
export function parseRunnerArgs(argv: string[]): { withShared: boolean; sharedOnly: boolean; simulate: string | undefined; passthrough: string[] }
export function extractViteApiBase(moduleText: string): string | undefined
export function assertFrontendServesApi(options: {
  webBase: string
  apiBase: string
  fetchImpl?: typeof fetch
  ports?: { web: number; api: number }
}): Promise<void>
