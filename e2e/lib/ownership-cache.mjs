/**
 * Re-usable, but never blind, proof that the stack is the one this run owns.
 *
 * Full verification (container label, in-database marker, identity probe through the backend, Vite -> API check) costs
 * several process spawns and a database write, so it is not repeated before every request. It is reused only while ALL of
 * these hold, and is redone otherwise:
 *   1. the cheap FINGERPRINT of the stack is unchanged: which processes (pid + start time) listen on the backend and
 *      frontend ports, and which container (id) holds the database. A restarted or replaced listener, or a recreated
 *      container, changes it at once;
 *   2. the proof is younger than `ttlMs` (a bound on how long anything not covered by the fingerprint can go unnoticed);
 *   3. it has not been invalidated, and the last attempt did not fail: a failure is never cached as a pass.
 *
 * Scope: one instance per Playwright worker process (module state). Concurrent callers of the same worker share one
 * in-flight verification instead of each running a probe; a verification that started under an older fingerprint is not
 * shared with a caller that sees a newer one.
 */
export function createOwnershipVerifier({ fingerprint, verify, ttlMs = 30_000, now = () => Date.now() }) {
  let proven // { fingerprint, at }
  let inflight // { fingerprint, promise }

  async function ensure() {
    let current
    try {
      current = await fingerprint()
    } catch (error) {
      proven = undefined // cannot even observe the stack: nothing may be reused
      throw error
    }
    if (proven && proven.fingerprint === current && now() - proven.at < ttlMs) return 'reused'
    if (inflight && inflight.fingerprint === current) {
      await inflight.promise
      return 'shared'
    }
    const promise = (async () => {
      proven = undefined
      await verify(current)
      proven = { fingerprint: current, at: now() }
    })()
    const entry = { fingerprint: current, promise }
    inflight = entry
    try {
      await promise
    } finally {
      if (inflight === entry) inflight = undefined
    }
    return 'verified'
  }

  return {
    ensure,
    invalidate() {
      proven = undefined
    },
  }
}
