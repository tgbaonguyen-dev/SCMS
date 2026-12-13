import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertListenersOwned, inspectListeners, ListenerVerificationError, parseLsofListeners, parseSsListeners } from './listeners.mjs'

const SS_V4 = 'LISTEN 0 512 127.0.0.1:5012 0.0.0.0:* users:(("SCMS.Api",pid=4242,fd=300))\n'
const SS_V6 = 'LISTEN 0 512     [::1]:5012    [::]:* users:(("SCMS.Api",pid=4242,fd=301))\n'
const SS_FOREIGN = 'LISTEN 0 512 127.0.0.1:5012 0.0.0.0:* users:(("dotnet",pid=999,fd=12))\n'
const SS_HIDDEN = 'LISTEN 0 512 127.0.0.1:5012 0.0.0.0:*\n'
const SS_WILDCARD = 'LISTEN 0 512 *:5012 *:* users:(("SCMS.Api",pid=4242,fd=300))\n'

/** exec double: `tools` maps a command name to its stdout, or to an Error to throw. */
const exec = (tools) => (cmd) => {
  const answer = tools[cmd]
  if (answer instanceof Error) throw answer
  if (answer === undefined) throw Object.assign(new Error(`spawn ${cmd} ENOENT`), { code: 'ENOENT' })
  return answer
}
const check = (tools, owned = [4242]) => assertListenersOwned({ port: 5012, label: 'backend', ownedPids: owned, exec: exec(tools) })

describe('listener parsing', () => {
  it('parses IPv4, IPv6 and wildcard sockets of ss', () => {
    assert.deepEqual(parseSsListeners(SS_V4 + SS_V6 + SS_WILDCARD).map((l) => [l.host, l.port, l.pids.join()]), [['127.0.0.1', 5012, '4242'], ['::1', 5012, '4242'], ['*', 5012, '4242']])
  })
  it('parses lsof field output and refuses garbage', () => {
    assert.deepEqual(parseLsofListeners('p4242\nn127.0.0.1:5012\nn[::1]:5012\n').map((l) => [l.host, l.pids.join()]), [['127.0.0.1', '4242'], ['::1', '4242']])
    assert.throws(() => parseSsListeners('garbage'), ListenerVerificationError)
  })
})

describe('listener verification (fail closed)', () => {
  it('accepts a loopback listener of this run on both IPv4 and IPv6', () => {
    assert.deepEqual(check({ ss: SS_V4 + SS_V6 }), [4242])
  })

  it('refuses when no verification tool exists (no fallback to "HTTP answered")', () => {
    assert.throws(() => check({}), (e) => e instanceof ListenerVerificationError && /ss is not installed; lsof is not installed/.test(e.message))
  })

  it('falls back to lsof only when ss is missing, and still requires an owned pid', () => {
    assert.deepEqual(check({ lsof: 'p4242\nn127.0.0.1:5012\n' }), [4242])
    assert.throws(() => check({ lsof: 'p999\nn127.0.0.1:5012\n' }), /did not start/)
  })

  it('refuses a listener whose pid cannot be determined', () => {
    assert.throws(() => check({ ss: SS_HIDDEN }), /process cannot be determined/)
  })

  it('refuses a listener that does not belong to the runner', () => {
    assert.throws(() => check({ ss: SS_FOREIGN }), /pid 999, which this run did not start/)
  })

  it('refuses when only ONE family is owned: a foreign process on ::1 is not hidden by an owned one on 127.0.0.1', () => {
    assert.throws(() => check({ ss: SS_V4 + 'LISTEN 0 512 [::1]:5012 [::]:* users:(("node",pid=777,fd=9))\n' }), /\[?::1:5012 is served by pid 777|::1:5012 is served by pid 777/)
  })

  it('refuses a listener bound beyond loopback', () => {
    assert.throws(() => check({ ss: SS_WILDCARD }), /not bound to loopback only/)
  })

  it('refuses when the answering port has no listener at all', () => {
    assert.throws(() => check({ ss: '' }), /no listener of that port could be found/)
  })

  it('treats an ss failure as unverified, and an lsof exit 1 without output as "no listener"', () => {
    assert.throws(() => check({ ss: Object.assign(new Error('boom'), { status: 2 }) }), /ss failed \(boom\); lsof is not installed/)
    assert.throws(() => check({ ss: Object.assign(new Error('boom'), { status: 2 }), lsof: Object.assign(new Error('none'), { status: 1, stderr: '' }) }), /no listener of that port/)
  })

  it('inspectListeners reports the tool used and ignores sockets of other ports', () => {
    const r = inspectListeners(5012, { exec: exec({ ss: SS_V4 + 'LISTEN 0 1 127.0.0.1:9999 0.0.0.0:*\n' }) })
    assert.equal(r.tool, 'ss')
    assert.equal(r.listeners.length, 1)
  })
})
