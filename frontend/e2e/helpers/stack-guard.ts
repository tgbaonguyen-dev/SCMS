import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { assertFrontendServesApi, assertLoopbackHttpUrl, API_PORT, WEB_PORT } from '../../scripts/lib/stack-identity.mjs'
import { createOwnershipVerifier } from '../../scripts/lib/ownership-cache.mjs'
import { inspectListeners, processStartTime } from '../../scripts/lib/listeners.mjs'
import { assertBackendUsesOwnedDatabase, assertOwned, readOwnedDb } from '../scms78/support/db.ts'
import { E2E_DEMO_PASSWORD } from './auth.ts'

/**
 * Proof that the stack under test is the one the runner started:
 *
 *     Playwright -> Vite (:5173) -> API (:5012) -> the owned PostgreSQL container
 *
 * Used by the write guard (shared specs that write) and by the SCMS-78 preflight, so both enforce the same conditions:
 *   1. E2E_BASE_URL and E2E_API_BASE_URL are plain http loopback URLs on the runner's ports (no other scheme, host, port,
 *      credentials, path);
 *   2. the processes listening on those two ports are exactly the ones the runner recorded in SCMS78_STACK_FILE
 *      (pid + start time), and the database container is the one it created (container id);
 *   3. the container label and the in-database marker belong to this run (assertOwned);
 *   4. the frontend that answers was built against that API and neither redirects (assertFrontendServesApi);
 *   5. the API is proven to use that database (a throw-away user written there can sign in through it).
 * A cheap fingerprint of (2) is taken before every use; the expensive checks are repeated when it changes or after the
 * time-to-live (scripts/lib/ownership-cache.mjs). A failure is never cached as a pass.
 */
const TTL_MS = 30_000

interface Recorded {
  runId: string
  container: string
  containerId: string
  api: string[]
  web: string[]
}

function liveListeners(port: number): string[] {
  const { listeners } = inspectListeners(port)
  if (listeners.length === 0) throw new Error(`Nothing listens on :${port}: the stack of this run is not there.`)
  const pids = [...new Set(listeners.flatMap((l: { pids: number[] }) => l.pids))] as number[]
  if (pids.length === 0 || listeners.some((l: { pids: number[] }) => l.pids.length === 0)) {
    throw new Error(`The process listening on :${port} cannot be determined; refusing to trust it.`)
  }
  return pids.map((pid) => `${pid}@${processStartTime(pid)}`).sort()
}

function liveState(): Recorded {
  const db = readOwnedDb()
  let containerId: string
  try {
    containerId = execFileSync('docker', ['inspect', '-f', '{{.Id}}', db.container], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch {
    throw new Error(`The database container "${db.container}" of this run is gone.`)
  }
  return { runId: db.runId, container: db.container, containerId, api: liveListeners(API_PORT), web: liveListeners(WEB_PORT) }
}

function readRecorded(): Recorded {
  const file = process.env.SCMS78_STACK_FILE?.trim()
  if (!file) throw new Error('SCMS78_STACK_FILE is not set: the stack was not started by scripts/e2e-scms78.mjs.')
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Recorded
  } catch {
    throw new Error(`The stack record of the runner (${file}) cannot be read.`)
  }
}

export function stackUrls(): { web: string; api: string } {
  return {
    web: assertLoopbackHttpUrl(process.env.E2E_BASE_URL ?? 'http://localhost:5173', { name: 'E2E_BASE_URL', port: WEB_PORT }),
    api: assertLoopbackHttpUrl(process.env.E2E_API_BASE_URL ?? 'http://localhost:5012', { name: 'E2E_API_BASE_URL', port: API_PORT }),
  }
}

async function fullVerification(): Promise<void> {
  const { web, api } = stackUrls()
  const live = liveState()
  const recorded = readRecorded()
  for (const key of ['runId', 'container', 'containerId', 'api', 'web'] as const) {
    if (JSON.stringify(live[key]) !== JSON.stringify(recorded[key])) {
      throw new Error(`The stack changed since the runner verified it (${key}): refusing to write.`)
    }
  }
  assertOwned()
  await assertFrontendServesApi({ webBase: web, apiBase: api })
  await assertBackendUsesOwnedDatabase(api, E2E_DEMO_PASSWORD)
}

const verifier = createOwnershipVerifier({ fingerprint: async () => JSON.stringify(liveState()), verify: fullVerification, ttlMs: TTL_MS })

/** Throws unless the whole stack is the owned one right now. Cheap when nothing changed since the last proof. */
export async function ensureOwnedStack(): Promise<void> {
  stackUrls() // never accept an overridden URL, even when the cached proof is still fresh
  await verifier.ensure()
}
