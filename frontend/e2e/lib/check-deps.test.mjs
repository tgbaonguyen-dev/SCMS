import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { checkDependencies, nodeSatisfies } from './check-deps.mjs'

const dirs = []
function project({ declared = { motion: '^15.0.2' }, lockRoot = declared, lock = {}, installed = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'scms-e2e-deps-'))
  dirs.push(dir)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', dependencies: declared }))
  const packages = { '': { dependencies: lockRoot }, ...lock }
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages }))
  mkdirSync(join(dir, 'node_modules'), { recursive: true })
  for (const [name, version] of Object.entries(installed)) {
    mkdirSync(join(dir, 'node_modules', name), { recursive: true })
    writeFileSync(join(dir, 'node_modules', name, 'package.json'), JSON.stringify({ name, version }))
  }
  return dir
}
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))

describe('dependency preflight', () => {
  it('passes when the installed tree equals the lockfile', () => {
    const dir = project({ lock: { 'node_modules/motion': { version: '15.0.2' } }, installed: { motion: '15.0.2' } })
    assert.deepEqual(checkDependencies({ frontendDir: dir }).problems, [])
  })

  it('rejects a package that the lockfile has but node_modules lacks (the sonner/motion case)', () => {
    const dir = project({ lock: { 'node_modules/motion': { version: '15.0.2' } }, installed: {} })
    const { ok, problems } = checkDependencies({ frontendDir: dir })
    assert.equal(ok, false)
    assert.match(problems[0], /missing: motion@15\.0\.2/)
  })

  it('rejects an installed version that differs from the lockfile', () => {
    const dir = project({ lock: { 'node_modules/motion': { version: '15.0.2' } }, installed: { motion: '12.0.0' } })
    assert.match(checkDependencies({ frontendDir: dir }).problems[0], /version mismatch: motion is 12\.0\.0 .* expects 15\.0\.2/)
  })

  it('ignores optional packages that were not installed for this platform, but not required ones', () => {
    const lock = {
      'node_modules/motion': { version: '15.0.2' },
      'node_modules/@x/binding-win32': { version: '1.0.0', optional: true, os: ['win32'] },
      'node_modules/@x/binding-linux': { version: '1.0.0', os: ['linux'] },
    }
    const dir = project({ lock, installed: { motion: '15.0.2' } })
    const { problems } = checkDependencies({ frontendDir: dir, platform: 'linux', arch: 'x64' })
    assert.equal(problems.length, 1)
    assert.match(problems[0], /binding-linux/)
  })

  it('rejects a lockfile that is out of sync with package.json', () => {
    const dir = project({ declared: { motion: '^15.0.2', sonner: '^2.0.8' }, lockRoot: { motion: '^15.0.2' }, lock: { 'node_modules/motion': { version: '15.0.2' } }, installed: { motion: '15.0.2' } })
    assert.match(checkDependencies({ frontendDir: dir }).problems[0], /sonner.*absent/)
  })

  it('does not use timestamps: a freshly touched but wrong tree still fails', () => {
    const dir = project({ lock: { 'node_modules/motion': { version: '15.0.2' } }, installed: { motion: '14.0.0' } })
    assert.equal(checkDependencies({ frontendDir: dir }).ok, false)
  })

  it('fails when node_modules does not exist', () => {
    const dir = mkdtempSync(join(tmpdir(), 'scms-e2e-deps-'))
    dirs.push(dir)
    writeFileSync(join(dir, 'package.json'), '{"dependencies":{}}')
    writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: { '': {} } }))
    assert.deepEqual(checkDependencies({ frontendDir: dir }).problems, ['node_modules is missing.'])
  })

  it('checks the Node.js engine range of the executed tools', () => {
    const lock = { 'node_modules/vite': { version: '8.0.0', engines: { node: '^20.19.0 || >=22.12.0' } } }
    const dir = project({ declared: { vite: '^8' }, lock, installed: { vite: '8.0.0' } })
    assert.match(checkDependencies({ frontendDir: dir, nodeVersion: '18.20.0' }).problems[0], /Node\.js 18\.20\.0 does not satisfy/)
    assert.equal(checkDependencies({ frontendDir: dir, nodeVersion: '22.12.0' }).ok, true)
  })

  it('nodeSatisfies understands the common forms and reports unknown ones as null', () => {
    assert.equal(nodeSatisfies('^20.19.0 || >=22.12.0', '20.19.1'), true)
    assert.equal(nodeSatisfies('^20.19.0 || >=22.12.0', '21.0.0'), false)
    assert.equal(nodeSatisfies('>=18.0.0 <20.0.0', '19.1.0'), true)
    assert.equal(nodeSatisfies('~20.1', '20.1.0'), null)
  })
})
