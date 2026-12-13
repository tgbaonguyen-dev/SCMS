/**
 * Who is listening on a TCP port, and may this run trust it?
 *
 * The runner waits for the backend and for Vite with HTTP requests, but an HTTP 200 does not say WHO answered: another
 * process (a developer's own backend, a forgotten run) could hold the port or the other loopback family. The listener must
 * therefore be attributed to a process of this run's own process tree. This module never stops or signals anything.
 *
 * Fail closed: when the attribution cannot be established (no tool, a listener whose process cannot be seen, an
 * unparseable answer, a listener outside loopback) the verdict is "not verified" and the caller must stop. There is no
 * fallback to "HTTP answered, so it is fine".
 */
import { execFileSync } from 'node:child_process'

export class ListenerVerificationError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ListenerVerificationError'
  }
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1'])

/** "127.0.0.1:5012", "[::1]:5173", "*:5012", "[::]:5012" -> { host, port } (host "*" / "::" / "0.0.0.0" = every interface). */
export function splitLocalAddress(text) {
  const match = /^\[?([^\]]*?)\]?:(\d+)$/.exec(text.trim())
  if (!match) return null
  return { host: match[1], port: Number(match[2]) }
}

/** `ss -ltnpH` output -> [{ host, port, pids }]; pids is empty when ss did not (or could not) show the owning process. */
export function parseSsListeners(output) {
  const listeners = []
  for (const line of output.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const fields = line.split(/\s+/)
    const local = fields.length >= 5 ? splitLocalAddress(fields[3]) : null
    if (!local) throw new ListenerVerificationError(`cannot parse a listener line of "ss": ${line.slice(0, 80)}`)
    listeners.push({ ...local, pids: [...line.matchAll(/pid=(\d+)/g)].map((m) => Number(m[1])) })
  }
  return listeners
}

/** `lsof -nP -iTCP:<port> -sTCP:LISTEN -Fpn` output -> [{ host, port, pids }]. */
export function parseLsofListeners(output) {
  const listeners = []
  let pid = null
  for (const line of output.split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (line.startsWith('p')) {
      pid = Number(line.slice(1))
    } else if (line.startsWith('n')) {
      const local = splitLocalAddress(line.slice(1))
      if (!local || !Number.isInteger(pid)) throw new ListenerVerificationError(`cannot parse a listener line of "lsof": ${line.slice(0, 80)}`)
      listeners.push({ ...local, pids: [pid] })
    }
  }
  return listeners
}

const defaultExec = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const missingTool = (error) => error?.code === 'ENOENT'

/**
 * Every listener on `port` (all address families: ss and lsof list IPv4, IPv6 and dual-stack sockets together).
 * @param {number} port
 * @param {{ exec?: (cmd: string, args: string[]) => string }} [options] exec is injectable for tests
 * @returns {{ tool: 'ss' | 'lsof', listeners: Array<{ host: string, port: number, pids: number[] }> }}
 */
export function inspectListeners(port, { exec = defaultExec } = {}) {
  const failures = []
  try {
    return { tool: 'ss', listeners: parseSsListeners(exec('ss', ['-ltnpH', `sport = :${port}`])).filter((l) => l.port === port) }
  } catch (error) {
    if (error instanceof ListenerVerificationError) throw error
    failures.push(missingTool(error) ? 'ss is not installed' : `ss failed (${String(error.message).split('\n')[0]})`)
  }
  try {
    // lsof exits 1 with no output when nothing listens: that is an answer, not a failure.
    let out = ''
    try {
      out = exec('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpn'])
    } catch (error) {
      if (missingTool(error) || String(error.stderr ?? '').trim() !== '' || error.status !== 1) throw error
    }
    return { tool: 'lsof', listeners: parseLsofListeners(out).filter((l) => l.port === port) }
  } catch (error) {
    if (error instanceof ListenerVerificationError) throw error
    failures.push(missingTool(error) ? 'lsof is not installed' : `lsof failed (${String(error.message).split('\n')[0]})`)
  }
  throw new ListenerVerificationError(`the listener of :${port} cannot be attributed: ${failures.join('; ')}. Install "ss" (iproute2) or "lsof".`)
}

/**
 * Throws unless EVERY listener on `port` is bound to loopback and belongs to a process in `ownedPids`.
 * @param {{ port: number, label: string, ownedPids: Iterable<number>, exec?: Function }} options
 * @returns {number[]} the verified listener pids (sorted, unique)
 */
export function assertListenersOwned({ port, label, ownedPids, exec }) {
  const owned = new Set(ownedPids)
  const { listeners } = inspectListeners(port, { exec })
  if (listeners.length === 0) {
    throw new ListenerVerificationError(`:${port} (${label}) answered, but no listener of that port could be found; refusing to trust it.`)
  }
  const problems = []
  for (const listener of listeners) {
    const where = `${listener.host}:${listener.port}`
    if (!LOOPBACK_HOSTS.has(listener.host)) problems.push(`${where} is not bound to loopback only`)
    if (listener.pids.length === 0) problems.push(`${where} has a listener whose process cannot be determined`)
    else if (!listener.pids.every((pid) => owned.has(pid))) problems.push(`${where} is served by pid ${listener.pids.filter((pid) => !owned.has(pid)).join(',')}, which this run did not start`)
  }
  if (problems.length > 0) {
    throw new ListenerVerificationError(`:${port} (${label}) is not verified as served by this run: ${problems.join('; ')}.`)
  }
  return [...new Set(listeners.flatMap((l) => l.pids))].sort((a, b) => a - b)
}

/** Start time of a process as `ps` prints it: pid + start time identify a process, a recycled pid does not match. */
export function processStartTime(pid, { exec = defaultExec } = {}) {
  let out
  try {
    out = exec('ps', ['-o', 'lstart=', '-p', String(pid)]).trim()
  } catch (error) {
    throw new ListenerVerificationError(`the start time of pid ${pid} cannot be read (${String(error.message).split('\n')[0]})`)
  }
  if (out === '') throw new ListenerVerificationError(`pid ${pid} no longer exists`)
  return out
}
