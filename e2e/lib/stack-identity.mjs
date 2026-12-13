/**
 * Identity of the stack a write test talks to:  Playwright -> Vite (:5173) -> API (:5012) -> owned PostgreSQL.
 *
 * Pure helpers (no network unless a `fetch` is injected) shared by the runner, the Playwright config and the write guard, so
 * that the same rules apply on every entry point:
 *   - the two base URLs must be plain http loopback URLs on the ports the runner serves, with no credentials, path or query;
 *   - the runner's own command line must not be able to drop the integration preflight, swap the Playwright config or the
 *     projects, or change the worker count of the (serial) suites;
 *   - the frontend that is served must have been built against the API that is verified (Vite injects VITE_API_BASE_URL).
 */

export const API_PORT = 5012
export const WEB_PORT = 5173
const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * @param {string | undefined} value
 * @param {{ name: string, port: number }} expected
 * @returns {string} the normalised origin
 */
export function assertLoopbackHttpUrl(value, { name, port }) {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${name} is not set.`)
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} is not a valid URL.`)
  }
  const problems = []
  if (url.protocol !== 'http:') problems.push(`scheme must be http (got ${url.protocol.replace(':', '')})`)
  if (!LOOPBACK_HOSTNAMES.has(url.hostname)) problems.push(`host must be localhost, 127.0.0.1 or [::1] (got ${url.hostname})`)
  if (url.port !== String(port)) problems.push(`port must be ${port} (got ${url.port || 'the scheme default'})`)
  if (url.username !== '' || url.password !== '') problems.push('credentials are not allowed')
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') problems.push('path, query and fragment are not allowed')
  if (problems.length > 0) throw new Error(`${name} is not the stack of this run: ${problems.join('; ')}.`)
  return url.origin
}

/**
 * The runtime variables of the previous naming (SCMS78_*) are no longer read. A leftover value (an old shell profile, a CI job,
 * a script) must stop the run instead of being ignored: ignoring it would silently run with a different guard configuration
 * (for example another run budget or a stale stack file).
 */
export function assertNoLegacyEnv(env) {
  const legacy = Object.keys(env).filter((key) => /^SCMS78_/i.test(key))
  if (legacy.length > 0) {
    throw new Error(
      `Legacy environment variable(s) ${legacy.join(', ')} are no longer supported (names only are shown). ` +
        'The E2E runtime variables are now SCMS_E2E_* (SCMS_E2E_OWNED replaces SCMS78_E2E); unset them and use e2e/runner.mjs.',
    )
  }
}

/** Flags of `playwright test` that would let a run escape the stack, the projects or the preflight the runner established. */
const FORBIDDEN_PLAYWRIGHT_FLAGS = [
  [/^(?:-c|--config)(?:=|$)/, 'selects another Playwright config (its projects, guards and base URLs are not those of this run)'],
  [/^--project(?:=|$)/, 'the runner chooses the projects (chromium and/or integration); a project filter could drop the integration preflight'],
  [/^--no-deps$/, 'skips the project dependencies, i.e. the integration preflight that verifies the owned stack'],
  [/^(?:-j|--workers)(?:=|$)/, 'the suites run serially on one worker'],
  [/^--fully-parallel$/, 'the suites run serially on one worker'],
  [/^--ui(?:-host|-port)?(?:=|$)/, 'interactive mode is not supported on the owned stack'],
  [/^--debug$/, 'interactive mode is not supported on the owned stack'],
  [/^--base-url(?:=|$)/, 'the base URLs are those of the owned stack'],
  [/^--pass-with-no-tests$/, 'a run that selects no test must not be reported as green'],
  [/^--tsconfig(?:=|$)/, 'selects another TypeScript configuration for the specs'],
  [/^--test-list(?:-invert)?(?:=|$)/, 'selects tests outside the classification of the runner'],
]
const ALLOWED_SIMULATIONS = new Set(['no-backend', 'backend-db-mismatch', 'dirty-state'])

/**
 * @param {string[]} argv arguments after the script name
 * @returns {{ withShared: boolean, sharedOnly: boolean, simulate: string | undefined, passthrough: string[] }}
 */
export function parseRunnerArgs(argv) {
  const withShared = argv.includes('--with-shared')
  const sharedOnly = argv.includes('--shared-only')
  if (withShared && sharedOnly) throw new Error('--with-shared and --shared-only exclude each other.')
  const simulations = argv.filter((a) => a.startsWith('--simulate'))
  if (simulations.length > 1) throw new Error('At most one --simulate=<hook> is accepted.')
  let simulate
  if (simulations.length === 1) {
    simulate = simulations[0].startsWith('--simulate=') ? simulations[0].split('=')[1] : ''
    if (!ALLOWED_SIMULATIONS.has(simulate)) throw new Error(`Unknown --simulate hook "${simulate}" (known: ${[...ALLOWED_SIMULATIONS].join(', ')}).`)
  }
  const passthrough = argv.filter((a) => a !== '--with-shared' && a !== '--shared-only' && !a.startsWith('--simulate'))
  const refused = []
  for (const arg of passthrough) {
    for (const [pattern, why] of FORBIDDEN_PLAYWRIGHT_FLAGS) if (pattern.test(arg)) refused.push(`${arg.split('=')[0]}: ${why}`)
  }
  if (refused.length > 0) throw new Error(`These Playwright options are not accepted by the runner:\n  - ${refused.join('\n  - ')}`)
  return { withShared, sharedOnly, simulate, passthrough }
}

/**
 * Vite (dev) prepends `import.meta.env = {...}` to every module that reads it; src/config/env.ts is the one that picks the
 * API base. Returns the injected VITE_API_BASE_URL, or undefined when the module does not show it.
 */
export function extractViteApiBase(moduleText) {
  return /["']?VITE_API_BASE_URL["']?\s*:\s*"([^"]*)"/.exec(moduleText)?.[1]
}

/**
 * The frontend answering on `webBase` must call the API verified on `apiBase`, and neither may redirect elsewhere.
 * @param {{ webBase: string, apiBase: string, fetchImpl?: typeof fetch, ports?: { web: number, api: number } }} options ports: tests only
 */
export async function assertFrontendServesApi({ webBase, apiBase, fetchImpl = fetch, ports = { web: WEB_PORT, api: API_PORT } }) {
  const web = assertLoopbackHttpUrl(webBase, { name: 'E2E_BASE_URL', port: ports.web })
  const api = assertLoopbackHttpUrl(apiBase, { name: 'E2E_API_BASE_URL', port: ports.api })
  const get = async (url) => {
    const res = await fetchImpl(url, { redirect: 'manual' })
    if (res.status >= 300 && res.status < 400) throw new Error(`${url} redirects (HTTP ${res.status}); a redirect could leave the owned stack.`)
    if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}.`)
    return res.text()
  }
  await get(`${api}/health/ready`)
  const injected = extractViteApiBase(await get(`${web}/src/config/env.ts`))
  if (injected === undefined) throw new Error(`${web} does not show which API its pages call (VITE_API_BASE_URL not found in /src/config/env.ts); refusing to trust it.`)
  const target = assertLoopbackHttpUrl(injected, { name: 'The API base built into the frontend', port: ports.api })
  if (new URL(target).port !== new URL(api).port) throw new Error('The frontend calls another API than the one verified.')
}
