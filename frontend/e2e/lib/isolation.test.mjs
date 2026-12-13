import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import {
  assertBackendEnvIsolated,
  assertConfigurationSourcesUnderstood,
  buildBackendEnv,
  buildPlaywrightEnv,
  forcedBackendSettings,
  parseConnectionString,
  scanConfigurationSources,
} from './isolation.mjs'

const owned = { runDir: '/tmp/run', mailDir: '/tmp/run/mail', uploadsDir: '/tmp/run/uploads', keysDir: '/tmp/run/dp-keys', port: 49321, database: 'scms_e2e_0123456789', user: 'scms', password: 'pw', aspnetUrls: 'http://localhost:5012' }
const build = (base) => buildBackendEnv(base, owned)
const check = (env, over = {}) =>
  assertBackendEnvIsolated(env, { expectedPort: owned.port, expectedDatabase: owned.database, runDir: owned.runDir, mailDir: owned.mailDir, uploadsDir: owned.uploadsDir, keysDir: owned.keysDir, ...over })

describe('backend environment', () => {
  it('pins every external service, whatever the parent environment holds', () => {
    const hostile = {
      PATH: '/usr/bin', HOME: '/home/x',
      Email__Mode: 'Smtp', Email__Host: 'smtp.gmail.com', Email__Password: 'secret', Email__ApiKey: 're_secret',
      PayOs__Mode: 'PayOs', PayOs__ApiKey: 'k', PayOs__ClientId: 'c', PayOs__ChecksumKey: 's',
      Gemini__ApiKey: 'AIza-secret', Gemini__FileSearchStoreName: 'stores/x',
      CenterJobs__Enabled: 'true', PaymentJobs__Enabled: 'true',
      ConnectionStrings__Default: 'Host=localhost;Port=5432;Database=scms;Username=scms;Password=scms',
      DATABASE_URL: 'postgres://u:p@prod/db', RAILWAY_VOLUME_MOUNT_PATH: '/data', PORT: '8080',
      ASPNETCORE_URLS: 'http://0.0.0.0:80', GEMINI_API_KEY: 'x', EMAIL__MODE: 'Smtp', 'Gemini:ApiKey': 'colon',
      HTTP_PROXY: 'http://corp:3128',
      Uploads__RootPath: '/home/dev/scms/uploads', UPLOADS__ROOTPATH: '/home/dev/x', 'DataProtection:KeysPath': '/home/dev/keys', DataProtection__KeysPath: '/home/dev/keys2',
    }
    const env = build(hostile)
    check(env)
    assert.equal(env.Email__Mode, 'Pickup')
    assert.equal(env.Email__PickupDirectory, owned.mailDir)
    assert.equal(env.PayOs__Mode, 'Fake')
    assert.equal(env.Gemini__ApiKey, '')
    assert.equal(env.CenterJobs__Enabled, 'false')
    assert.equal(env.PaymentJobs__Enabled, 'false')
    assert.equal(env.Uploads__RootPath, owned.uploadsDir)
    assert.equal(env.DataProtection__KeysPath, owned.keysDir)
    assert.equal(env.UPLOADS__ROOTPATH, undefined)
    assert.equal(env['DataProtection:KeysPath'], undefined)
    assert.equal(env.PATH, '/usr/bin') // unrelated variables survive
    assert.equal(env.DATABASE_URL, undefined)
    assert.equal(env.EMAIL__MODE, undefined)
    assert.equal(env['Gemini:ApiKey'], undefined)
    assert.equal(env.ASPNETCORE_URLS, 'http://localhost:5012')
    assert.equal(env.HTTP_PROXY, 'http://127.0.0.1:9')
    const cs = parseConnectionString(env.ConnectionStrings__Default)
    assert.deepEqual([cs.host, cs.port, cs.database], ['127.0.0.1', String(owned.port), owned.database])
    assert.doesNotMatch(JSON.stringify(Object.values(env)), /secret|AIza/)
  })

  const refuse = (label, mutate, pattern) =>
    it(`refuses to start when ${label}`, () => {
      const env = build({})
      mutate(env)
      assert.throws(() => check(env), pattern)
    })
  refuse('Email mode is not Pickup', (e) => { e.Email__Mode = 'Smtp' }, /Email__Mode/)
  refuse('PayOs mode is not Fake', (e) => { e.PayOs__Mode = 'PayOs' }, /PayOs__Mode/)
  refuse('a Gemini key is present', (e) => { e.Gemini__ApiKey = 'abc' }, /Gemini__ApiKey/)
  refuse('background jobs are enabled', (e) => { e.CenterJobs__Enabled = 'true' }, /CenterJobs__Enabled/)
  refuse('the connection targets the development port 5432', (e) => { e.ConnectionStrings__Default = e.ConnectionStrings__Default.replace(String(owned.port), '5432') }, /5432|port/)
  refuse('the connection database is the development database "scms"', (e) => { e.ConnectionStrings__Default = e.ConnectionStrings__Default.replace(owned.database, 'scms') }, /disposable run database/)
  refuse('the connection host is not loopback', (e) => { e.ConnectionStrings__Default = e.ConnectionStrings__Default.replace('127.0.0.1', 'db.internal') }, /host/)
  refuse('DATABASE_URL leaks in', (e) => { e.DATABASE_URL = 'postgres://x' }, /DATABASE_URL/)
  refuse('a case variant of a pinned key leaks in', (e) => { e.EMAIL__MODE = 'Smtp' }, /duplicates Email__Mode/)
  refuse('uploads point outside the run directory (a development folder)', (e) => { e.Uploads__RootPath = '/home/dev/scms/uploads' }, /Uploads__RootPath/)
  refuse('data protection keys point somewhere else', (e) => { e.DataProtection__KeysPath = '/home/dev/.aspnet/keys' }, /DataProtection__KeysPath/)
  refuse('a case variant of the uploads key leaks in', (e) => { e.UPLOADS__ROOTPATH = '/x' }, /duplicates Uploads__RootPath/)
  refuse('the colon form of the keys path leaks in', (e) => { e['DataProtection:KeysPath'] = '/x' }, /colon form/)
  it('refuses writable directories that are relative, outside the run directory, a sibling prefix, or shared', () => {
    const env = build({})
    assert.throws(() => check(env, { uploadsDir: 'uploads' }), /uploadsDir is not an absolute path/)
    assert.throws(() => check(env, { keysDir: '/tmp/run-other/dp-keys' }), /keysDir is not inside the run directory/)
    assert.throws(() => check(env, { mailDir: '/tmp/run' }), /mailDir is not inside the run directory/)
    assert.throws(() => check(env, { keysDir: '/tmp/run/../escape' }), /keysDir is not inside the run directory/)
    assert.throws(() => check(env, { uploadsDir: '/tmp/run/mail' }), /uploadsDir|distinct/)
    assert.throws(() => check(env, { runDir: undefined }), /not inside the run directory/)
  })
  refuse('the egress backstop is missing', (e) => { delete e.HTTP_PROXY }, /egress/)

  it('forcedBackendSettings blanks every secret-bearing key', () => {
    const s = forcedBackendSettings({ mailDir: 'm', uploadsDir: 'u', keysDir: 'k' })
    for (const key of ['Email__ApiKey', 'Email__Password', 'PayOs__ApiKey', 'PayOs__ChecksumKey', 'Gemini__ApiKey']) assert.equal(s[key], '')
  })
})

describe('Playwright environment', () => {
  it('drops variables that could aim the specs at another stack or database, keeps the write opt-in switches', () => {
    const env = buildPlaywrightEnv(
      { PATH: '/bin', E2E_API_BASE_URL: 'https://prod.example', E2E_BASE_URL: 'https://prod', SCMS_E2E_RUN_ID: 'forged', VITE_API_BASE_URL: 'https://x', PGHOST: 'prod', SCMS_AUDIT_WRITE_E2E: '1', SCMS_OTHER: '1' },
      { SCMS_E2E_RUN_ID: 'real' },
    )
    assert.equal(env.E2E_API_BASE_URL, 'http://localhost:5012')
    assert.equal(env.E2E_BASE_URL, 'http://localhost:5173')
    assert.equal(env.SCMS_E2E_RUN_ID, 'real')
    assert.equal(env.VITE_API_BASE_URL, 'http://localhost:5012')
    assert.equal(env.PGHOST, undefined)
    assert.equal(env.SCMS_OTHER, undefined)
    assert.equal(env.SCMS_AUDIT_WRITE_E2E, '1')
    assert.equal(env.PATH, '/bin')
  })
})

describe('personal configuration sources', () => {
  const dirs = []
  after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))
  const api = (files) => {
    const dir = mkdtempSync(join(tmpdir(), 'scms-e2e-cfg-'))
    dirs.push(dir)
    mkdirSync(dir, { recursive: true })
    for (const [name, value] of Object.entries(files)) writeFileSync(join(dir, name), JSON.stringify(value))
    return dir
  }

  it('accepts the committed settings and a personal file that only uses known keys', () => {
    const scan = scanConfigurationSources({ apiDir: api({ 'appsettings.json': { Logging: { LogLevel: { Default: 'Information' } } }, 'appsettings.Local.json': { Gemini: { ApiKey: 'real', Model: 'm' }, Email: { Mode: 'Smtp', Password: 'p' } } }) })
    assert.deepEqual(scan.unknown, [])
    assertConfigurationSourcesUnderstood(scan)
    assert.deepEqual(scan.sources.map((s) => s.name), ['appsettings.json', 'appsettings.Local.json'])
  })

  it('stops when a personal file introduces a provider the runner cannot isolate (names only, never values)', () => {
    const dir = api({ 'appsettings.Local.json': { Sms: { ApiKey: 'super-secret-value' }, Email: { Relay: 'x' } } })
    const scan = scanConfigurationSources({ apiDir: dir })
    assert.deepEqual(scan.unknown, ['appsettings.Local.json: Sms:ApiKey', 'appsettings.Local.json: Email:Relay'])
    assert.throws(() => assertConfigurationSourcesUnderstood(scan), (e) => /Isolation cannot be guaranteed/.test(e.message) && !/super-secret-value/.test(e.message))
  })

  it('accepts only the known storage keys and stops on an unknown one under Uploads or DataProtection', () => {
    const ok = scanConfigurationSources({ apiDir: api({ 'appsettings.Local.json': { Uploads: { RootPath: '/home/dev/uploads' }, DataProtection: { KeysPath: '/home/dev/keys' } } }) })
    assert.deepEqual(ok.unknown, [])
    const bad = scanConfigurationSources({ apiDir: api({ 'appsettings.Local.json': { Uploads: { CdnBucket: 'x' }, DataProtection: { Certificate: 'y' } } }) })
    assert.deepEqual(bad.unknown, ['appsettings.Local.json: Uploads:CdnBucket', 'appsettings.Local.json: DataProtection:Certificate'])
  })

  it('stops on an unreadable personal file', () => {
    const dir = api({})
    writeFileSync(join(dir, 'appsettings.Local.json'), '{ not json')
    assert.throws(() => assertConfigurationSourcesUnderstood(scanConfigurationSources({ apiDir: dir })), /cannot parse/)
  })
})
