import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createOwnershipVerifier } from './ownership-cache.mjs'

function setup({ ttlMs = 30_000 } = {}) {
  const state = { fp: 'listener:100@t1|container:aaa', clock: 0, verifications: 0, verifyError: undefined, delay: 0 }
  const verifier = createOwnershipVerifier({
    ttlMs,
    now: () => state.clock,
    fingerprint: async () => {
      if (state.fp instanceof Error) throw state.fp
      return state.fp
    },
    verify: async () => {
      state.verifications += 1
      if (state.delay) await new Promise((r) => setTimeout(r, state.delay))
      if (state.verifyError) throw state.verifyError
    },
  })
  return { state, verifier }
}

describe('ownership verification cache', () => {
  it('verifies once and reuses the proof while the stack is unchanged and the proof is fresh', async () => {
    const { state, verifier } = setup()
    assert.equal(await verifier.ensure(), 'verified')
    state.clock = 29_999
    assert.equal(await verifier.ensure(), 'reused')
    assert.equal(state.verifications, 1)
  })

  it('verifies again after the time-to-live', async () => {
    const { state, verifier } = setup()
    await verifier.ensure()
    state.clock = 30_000
    assert.equal(await verifier.ensure(), 'verified')
    assert.equal(state.verifications, 2)
  })

  it('verifies again when the backend listener is replaced (same port, new process)', async () => {
    const { state, verifier } = setup()
    await verifier.ensure()
    state.fp = 'listener:200@t2|container:aaa'
    assert.equal(await verifier.ensure(), 'verified')
    assert.equal(state.verifications, 2)
  })

  it('verifies again when the database container is recreated', async () => {
    const { state, verifier } = setup()
    await verifier.ensure()
    state.fp = 'listener:100@t1|container:bbb'
    await verifier.ensure()
    assert.equal(state.verifications, 2)
  })

  it('a changed stack that fails verification is refused, and the old proof is not revived when it changes back', async () => {
    const { state, verifier } = setup()
    await verifier.ensure()
    state.fp = 'listener:666@t9|container:aaa'
    state.verifyError = new Error('backend does not use the owned database')
    await assert.rejects(verifier.ensure(), /does not use the owned database/)
    state.fp = 'listener:100@t1|container:aaa'
    state.verifyError = undefined
    assert.equal(await verifier.ensure(), 'verified')
    assert.equal(state.verifications, 3)
  })

  it('a failure is never cached as a pass', async () => {
    const { state, verifier } = setup()
    state.verifyError = new Error('marker missing')
    await assert.rejects(verifier.ensure(), /marker missing/)
    await assert.rejects(verifier.ensure(), /marker missing/)
    assert.equal(state.verifications, 2)
  })

  it('when the stack cannot be observed the proof is dropped and the error surfaces', async () => {
    const { state, verifier } = setup()
    await verifier.ensure()
    state.fp = new Error('listener cannot be attributed')
    await assert.rejects(verifier.ensure(), /cannot be attributed/)
    state.fp = 'listener:100@t1|container:aaa'
    assert.equal(await verifier.ensure(), 'verified')
  })

  it('concurrent callers share one in-flight verification (one identity probe, not many)', async () => {
    const { state, verifier } = setup()
    state.delay = 20
    const results = await Promise.all([verifier.ensure(), verifier.ensure(), verifier.ensure()])
    assert.equal(state.verifications, 1)
    assert.deepEqual(results.slice().sort(), ['shared', 'shared', 'verified'])
  })

  it('concurrent callers that see different stacks do not share a verification', async () => {
    const { state, verifier } = setup()
    state.delay = 20
    const first = verifier.ensure()
    await new Promise((r) => setTimeout(r, 5))
    state.fp = 'listener:200@t2|container:aaa'
    await Promise.all([first, verifier.ensure()])
    assert.equal(state.verifications, 2)
  })

  it('invalidate() forces the next call to verify', async () => {
    const { state, verifier } = setup()
    await verifier.ensure()
    verifier.invalidate()
    await verifier.ensure()
    assert.equal(state.verifications, 2)
  })
})
