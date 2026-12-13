/**
 * Environment and configuration isolation for the processes the SCMS-78 runner starts.
 *
 * The backend reads configuration in this order (later wins): appsettings.json, appsettings.Development.json,
 * appsettings.Local.json, User Secrets (Development only), environment variables (re-added last in Program.cs),
 * command line. Environment variables therefore beat both personal files, so the runner pins every setting that
 * selects or authenticates an external provider through the child environment, and stops BEFORE starting anything
 * when it cannot prove that this is enough.
 *
 * External providers reachable from the backend (verified in Program.cs, EmailRegistration.cs, DependencyInjection.cs):
 *   Email:Mode  Smtp -> SmtpEmailSender (MailKit), Resend -> ResendEmailSender (HttpClient), Pickup -> files only
 *   PayOs:Mode  PayOs -> PayOsGateway (HttpClient), Fake -> FakePaymentGateway;  PayOs:AutoRegisterLocalWebhook
 *   Gemini:ApiKey  non-empty -> real Gemini client, empty -> MockAiClient
 *   CenterJobs:Enabled / PaymentJobs:Enabled -> Hangfire + recurring jobs (also the only way Hangfire is registered
 *   for Pickup mode)
 *
 * Files the backend can write (verified in Program.cs, LocalImageUploadService.cs, AuthRegistration.cs, RailwayConfiguration.cs,
 * SmtpEmailSender.cs; there is no other file sink: Hangfire and EF use PostgreSQL, logging goes to the console):
 *   Uploads:RootPath          uploaded images; when empty they go to <content root>/wwwroot/uploads INSIDE the source tree,
 *                             when set to any path (appsettings.Local.json, User Secrets, env) they go there
 *   DataProtection:KeysPath   persistent data-protection keys (used when Email:Mode is not Pickup; ignored for Pickup, where an
 *                             ephemeral provider is used, but pinned anyway so that a change of mode cannot reach a real folder)
 *   Email:PickupDirectory     .eml files (default obj/auth-mail inside the source tree)
 * All three are pinned to directories inside the private run directory, and RAILWAY_VOLUME_MOUNT_PATH (which would auto-wire
 * the first two onto a volume) is removed from the child environment.
 *
 * Nothing in this file prints a configuration VALUE: only key names are ever reported.
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'

/** Settings the runner pins. Secret-bearing keys are forced to empty so no inherited value can reach the backend. */
export function forcedBackendSettings({ mailDir, uploadsDir, keysDir, portalBaseUrl = 'http://localhost:5173' }) {
  return {
    ASPNETCORE_ENVIRONMENT: 'Development',
    Email__Mode: 'Pickup',
    Email__PickupDirectory: mailDir,
    Uploads__RootPath: uploadsDir,
    DataProtection__KeysPath: keysDir,
    Email__PortalBaseUrl: portalBaseUrl,
    Email__ApiKey: '',
    Email__Host: '',
    Email__Username: '',
    Email__Password: '',
    PayOs__Mode: 'Fake',
    PayOs__AutoRegisterLocalWebhook: 'false',
    PayOs__ClientId: '',
    PayOs__ApiKey: '',
    PayOs__ChecksumKey: '',
    Gemini__ApiKey: '',
    Gemini__FileSearchStoreName: '',
    CenterJobs__Enabled: 'false',
    PaymentJobs__Enabled: 'false',
  }
}

/** Inherited variables that can redirect, extend or authenticate the backend; removed before the pins are applied. */
const STRIP_PATTERNS = [
  /^(Email|PayOs|Gemini|CenterJobs|PaymentJobs|ConnectionStrings|Uploads|DataProtection|Cors|Jwt)(__|:)/i,
  /^ASPNETCORE_/i, // URLS, ENVIRONMENT, HOSTINGSTARTUPASSEMBLIES, ...
  /^DOTNET_STARTUP_HOOKS$/i,
  /^DOTNET_ENVIRONMENT$/i,
  /^DATABASE_URL$/i,
  /^PORT$/i,
  /^RAILWAY_/i,
  /^(GEMINI|GOOGLE|PAYOS|RESEND|SMTP)_/i,
]

/** Variables that point Playwright, the specs or Vite at a stack/database other than the owned one. */
const STRIP_PLAYWRIGHT_PATTERNS = [/^E2E_/i, /^SCMS78_/i, /^SCMS_/i, /^VITE_/i, /^PLAYWRIGHT_TEST_BASE_URL$/i, /^PG(HOST|PORT|DATABASE|USER|PASSWORD|SERVICE|PASSFILE)$/i]

/** Opt-in switches that only choose which optional write tests run; the specs still verify the owned database themselves. */
const PASS_THROUGH_OPT_IN = new Set(['SCMS_AUDIT_WRITE_E2E', 'SCMS_PERMISSIONS_E2E_DISPOSABLE'])

const PROXY_KEYS = ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy']

/**
 * Defence in depth only: .NET HttpClient honours these, so an unexpected outbound HTTP call goes to a closed local
 * port. It does NOT cover SMTP (MailKit ignores proxy variables); SMTP is prevented by Email__Mode=Pickup, and the
 * primary evidence is the effective configuration, not this backstop.
 */
export function egressBackstop() {
  const proxy = 'http://127.0.0.1:9'
  return {
    HTTP_PROXY: proxy, HTTPS_PROXY: proxy, ALL_PROXY: proxy,
    http_proxy: proxy, https_proxy: proxy, all_proxy: proxy,
    NO_PROXY: 'localhost,127.0.0.1,::1', no_proxy: 'localhost,127.0.0.1,::1',
  }
}

export function connectionString({ port, database, user, password }) {
  return `Host=127.0.0.1;Port=${port};Database=${database};Username=${user};Password=${password}`
}

/** Environment for `dotnet run` of the backend under test. */
export function buildBackendEnv(baseEnv, { mailDir, uploadsDir, keysDir, port, database, user, password, aspnetUrls }) {
  const env = {}
  for (const [key, value] of Object.entries(baseEnv)) {
    if (STRIP_PATTERNS.some((p) => p.test(key))) continue
    if (PROXY_KEYS.includes(key)) continue
    env[key] = value
  }
  return {
    ...env,
    ...egressBackstop(),
    ...forcedBackendSettings({ mailDir, uploadsDir, keysDir }),
    ASPNETCORE_URLS: aspnetUrls,
    ConnectionStrings__Default: connectionString({ port, database, user, password }),
  }
}

/** Environment for Vite (build-time API base) and for Playwright (which also runs the specs). */
export function buildFrontendEnv(baseEnv, extra = {}) {
  const env = {}
  for (const [key, value] of Object.entries(baseEnv)) {
    if (STRIP_PLAYWRIGHT_PATTERNS.some((p) => p.test(key)) && !PASS_THROUGH_OPT_IN.has(key)) continue
    env[key] = value
  }
  return { ...env, VITE_API_BASE_URL: 'http://localhost:5012', ...extra }
}

export function buildPlaywrightEnv(baseEnv, extra = {}) {
  return buildFrontendEnv(baseEnv, {
    E2E_BASE_URL: 'http://localhost:5173',
    E2E_API_BASE_URL: 'http://localhost:5012',
    ...extra,
  })
}

/** Parses `Key=Value;...` (no quoting support needed: the runner builds the string itself). */
export function parseConnectionString(text) {
  const out = {}
  for (const part of String(text).split(';')) {
    const i = part.indexOf('=')
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim()
  }
  return out
}

/**
 * Last gate before the backend is spawned. Throws (fail closed) unless the child environment is exactly what the
 * runner intends: the owned database, loopback only, every pin applied, nothing inherited left over.
 */
export function assertBackendEnvIsolated(env, { expectedPort, expectedDatabase, runDir, mailDir, uploadsDir, keysDir }) {
  const problems = []
  // Every directory the backend can write must be a distinct directory strictly inside the private run directory.
  const dirs = { mailDir, uploadsDir, keysDir }
  for (const [name, dir] of Object.entries(dirs)) {
    if (typeof dir !== 'string' || !isAbsolute(dir)) {
      problems.push(`${name} is not an absolute path`)
      continue
    }
    const inside = typeof runDir === 'string' && isAbsolute(runDir) ? relative(resolve(runDir), resolve(dir)) : '..'
    if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) problems.push(`${name} is not inside the run directory`)
  }
  if (new Set(Object.values(dirs).map((d) => (typeof d === 'string' ? resolve(d) : d))).size !== 3) problems.push('the writable directories are not distinct')
  const cs = parseConnectionString(env.ConnectionStrings__Default ?? '')
  if (cs.host !== '127.0.0.1') problems.push('connection host is not 127.0.0.1')
  if (String(cs.port) !== String(expectedPort)) problems.push('connection port is not the owned container port')
  if (Number(cs.port) === 5432) problems.push('connection targets the default PostgreSQL port 5432 (development database)')
  if (cs.database !== expectedDatabase || !/^scms78_e2e_[0-9a-f]{8,}$/.test(cs.database ?? '')) {
    problems.push('connection database is not the disposable run database')
  }
  const pins = forcedBackendSettings({ mailDir, uploadsDir, keysDir })
  for (const [key, value] of Object.entries(pins)) {
    if (env[key] !== value) problems.push(`${key} is not pinned to the safe value`)
  }
  for (const key of Object.keys(env)) {
    if (/^DATABASE_URL$/i.test(key) || /^RAILWAY_/i.test(key)) problems.push(`${key} is inherited`)
    // case variants of a pinned key (EMAIL__MODE) would make provider order ambiguous
    const pinned = Object.keys(pins).find((p) => p.toLowerCase() === key.toLowerCase())
    if (pinned && pinned !== key) problems.push(`${key} duplicates ${pinned} with different case`)
    if (/^(Email|PayOs|Gemini|CenterJobs|PaymentJobs|Uploads|DataProtection)(:)/i.test(key)) problems.push(`${key} uses the colon form of a pinned key`)
  }
  if (!env.HTTP_PROXY || !env.NO_PROXY) problems.push('egress backstop is missing')
  if (problems.length > 0) {
    throw new Error(`Refusing to start the backend: its environment is not isolated:\n  - ${problems.join('\n  - ')}`)
  }
}

/** Keys (never values) of the sections the runner knows how to isolate. Anything else in a personal file stops the run. */
const KNOWN_KEYS = {
  logging: null, // any
  allowedhosts: null,
  connectionstrings: new Set(['default']),
  cors: null,
  jwt: null,
  uploads: new Set(['rootpath']),
  dataprotection: new Set(['keyspath']),
  email: new Set(['mode', 'portalbaseurl', 'pickupdirectory', 'from', 'sendername', 'host', 'port', 'username', 'password', 'apikey', 'apibaseurl']),
  payos: new Set(['mode', 'autoregisterlocalwebhook', 'clientid', 'apikey', 'checksumkey', 'returnurl', 'cancelurl', 'baseurl', 'fakechecksumkey', '_autoregisterlocalwebhooknote']),
  gemini: new Set(['apikey', 'model', 'filesearchstorename', 'timeoutseconds', 'maxrequestsperminute', 'maxrequestsperday', 'mindelaybetweencallsseconds', 'thinkinglevel', 'maxoutputtokens']),
  centerjobs: new Set(['enabled']),
  paymentjobs: new Set(['enabled']),
}

function flattenKeys(value, prefix = '', out = []) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) flattenKeys(v, prefix ? `${prefix}:${k}` : k, out)
  } else if (prefix) {
    out.push(prefix)
  }
  return out
}

function userSecretsFile(userSecretsId) {
  const base = process.platform === 'win32'
    ? join(process.env.APPDATA ?? '', 'Microsoft', 'UserSecrets')
    : join(homedir(), '.microsoft', 'usersecrets')
  return join(base, userSecretsId, 'secrets.json')
}

/**
 * Reads the KEY NAMES of appsettings*.json, appsettings.Local.json and the User Secrets file of the API project and
 * returns the keys the runner does not know. Values are never read into the result.
 * @returns {{ sources: Array<{name: string, keys: number}>, unknown: string[], unreadable: string[] }}
 */
export function scanConfigurationSources({ apiDir, userSecretsId }) {
  const files = [
    ['appsettings.json', join(apiDir, 'appsettings.json')],
    ['appsettings.Development.json', join(apiDir, 'appsettings.Development.json')],
    ['appsettings.Local.json', join(apiDir, 'appsettings.Local.json')],
  ]
  if (userSecretsId) files.push(['User Secrets', userSecretsFile(userSecretsId)])
  const sources = []
  const unknown = []
  const unreadable = []
  for (const [name, file] of files) {
    if (!existsSync(file)) continue
    let keys
    try {
      keys = flattenKeys(JSON.parse(readFileSync(file, 'utf8')))
    } catch {
      unreadable.push(name)
      continue
    }
    sources.push({ name, keys: keys.length })
    for (const key of keys) {
      const [section, ...rest] = key.split(':')
      const known = KNOWN_KEYS[section.toLowerCase()]
      if (known === undefined) unknown.push(`${name}: ${key}`) // unknown top-level section
      else if (known !== null && !known.has(rest.join(':').toLowerCase())) unknown.push(`${name}: ${key}`)
    }
  }
  return { sources, unknown, unreadable }
}

/** Throws when the personal configuration contains something the pins were not designed for. */
export function assertConfigurationSourcesUnderstood(scan) {
  const problems = []
  if (scan.unreadable.length > 0) problems.push(`cannot parse: ${scan.unreadable.join(', ')}`)
  if (scan.unknown.length > 0) problems.push(`keys the runner cannot isolate: ${scan.unknown.join('; ')}`)
  if (problems.length > 0) {
    throw new Error(
      `Isolation cannot be guaranteed: ${problems.join(' | ')}. ` +
        'Review these keys (names only are shown) and extend KNOWN_KEYS / forcedBackendSettings in scripts/lib/isolation.mjs before running.',
    )
  }
}
