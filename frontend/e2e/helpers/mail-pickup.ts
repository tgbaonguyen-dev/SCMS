import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'

/**
 * Reader of the Email Pickup mailbox of the CURRENT run (pure Node, no Playwright, unit-tested by
 * e2e/lib/e2e-helpers.test.mjs).
 *
 * Which mailbox may be read (resolvePickupDir). The runner (e2e/runner.mjs) creates one private run directory
 * `scms-e2e-run-<runId>-<random>/` and puts into it `mail/` (the Email Pickup directory of the backend it starts), `stack.json`
 * (the record of the stack it verified) and the manifest. It exports E2E_MAIL_PICKUP_DIR, SCMS_E2E_STACK_FILE and SCMS_E2E_RUN_ID.
 * A mailbox is accepted only when all of this holds, so a directory that merely exists and looks harmless is not enough:
 *   - SCMS_E2E_STACK_FILE names a readable record whose `runId` is SCMS_E2E_RUN_ID (the identity that the write guard and the
 *     database ownership marker are checked against: e2e/helpers/stack-guard.ts);
 *   - the directory holding that record is a real directory (not a link) whose name is `scms-e2e-run-<runId>-…`;
 *   - E2E_MAIL_PICKUP_DIR is an absolute path that is exactly `<that run directory>/mail`, after realpath: a link anywhere in
 *     the way, a mailbox of another run, a mailbox outside the run directory and the backend source tree (the development
 *     mailbox) are all refused;
 *   - it is a directory owned by the user running the tests.
 * The development mailbox is never opened to find out whether it is the right one: the decision is made on paths and on the
 * run record only. No SMTP is involved.
 *
 * Which mail is "the" OTP of an operation (snapshotMailbox / lookupOtp). The OTP mail of the backend carries no marker of the
 * operation that caused it (see TransactionEmailTemplate.Otp: only the code and its expiry), so a timestamp or the directory
 * order cannot tell one operation's mail from another's. Instead the caller takes a SNAPSHOT of the mailbox immediately before
 * the call that makes the backend send the mail; only a message that is not in the snapshot can be the answer, and it must be
 * addressed to exactly the requested address. When more than one such message exists, the answer is ambiguous and the lookup
 * says so instead of guessing (a second request must be made after the first mail was consumed, with a new snapshot).
 * A message file that is a link, or anything but a regular file, is refused. A code is never written to a log or an error message.
 */

export interface PickupMessage {
  file: string
  name: string
  to: string[]
  subject: string
  /** The text/plain part (the OTP mail carries the code here). */
  text: string
}

/** Identity of the files that were in the mailbox when the snapshot was taken (name + inode: independent of any clock). */
export interface MailboxSnapshot {
  dir: string
  seen: ReadonlySet<string>
}

export type OtpLookup = { kind: 'none' } | { kind: 'one'; code: string } | { kind: 'many'; count: number }

const BACKEND_DIR = resolve(process.cwd(), '..', 'backend')
const RUN_DIR_PREFIX = 'scms-e2e-run-'

function fail(message: string): never {
  throw new Error(message)
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

function realDirectory(path: string, what: string): string {
  let info
  try {
    info = lstatSync(path)
  } catch {
    return fail(`${what} does not exist.`)
  }
  if (info.isSymbolicLink()) fail(`${what} is a symbolic link; refusing to follow it.`)
  if (!info.isDirectory()) fail(`${what} is not a directory.`)
  return realpathSync(path)
}

/** The directory of this run's mailbox, or an error explaining why none can be trusted. */
export function resolvePickupDir(env: Record<string, string | undefined> = process.env, backendDir: string = BACKEND_DIR): string {
  const raw = env.E2E_MAIL_PICKUP_DIR?.trim()
  if (!raw) {
    return fail(
      'E2E_MAIL_PICKUP_DIR is not set. Specs that read e-mail run only through the runner (npm run test:e2e:all), which gives the backend ' +
        'an isolated Email Pickup directory and exports it. The development mailbox is never read.',
    )
  }
  if (!isAbsolute(raw)) fail('E2E_MAIL_PICKUP_DIR must be an absolute path.')

  // 1. The identity of the run, from the record the runner wrote and the id it exported.
  const runId = env.SCMS_E2E_RUN_ID?.trim()
  const stackFile = env.SCMS_E2E_STACK_FILE?.trim()
  if (!runId || !stackFile) fail('SCMS_E2E_RUN_ID and SCMS_E2E_STACK_FILE are not set: the mailbox cannot be tied to a run of the runner.')
  if (!isAbsolute(stackFile)) fail('SCMS_E2E_STACK_FILE must be an absolute path.')
  let recorded: { runId?: unknown }
  try {
    recorded = JSON.parse(readFileSync(stackFile, 'utf8')) as { runId?: unknown }
  } catch {
    return fail('The stack record of the runner cannot be read; the mailbox is not proven to belong to this run.')
  }
  if (recorded.runId !== runId) fail('The stack record belongs to another run than SCMS_E2E_RUN_ID; refusing the mailbox.')

  // 2. The run directory that holds that record.
  const runDir = realDirectory(dirname(stackFile), 'The run directory')
  if (!basename(runDir).startsWith(`${RUN_DIR_PREFIX}${runId}-`)) fail('The run directory is not named after this run; refusing the mailbox.')

  // 3. The mailbox is exactly <run directory>/mail, with no link on the way and not in the backend source tree.
  const mailbox = realDirectory(raw, 'E2E_MAIL_PICKUP_DIR')
  if (mailbox !== join(runDir, 'mail')) {
    fail('E2E_MAIL_PICKUP_DIR is not the mailbox of this run (it must be <run directory>/mail); refusing to read it.')
  }
  if (existsSync(backendDir) && isInside(realpathSync(backendDir), mailbox)) {
    fail('E2E_MAIL_PICKUP_DIR points inside the backend source tree (the development mailbox); refusing to read it.')
  }
  const uid = process.getuid?.()
  if (uid !== undefined && lstatSync(mailbox).uid !== uid) fail('The run mailbox is not owned by the user running the tests; refusing to read it.')
  return mailbox
}

function unfold(headerBlock: string): string {
  return headerBlock.replace(/\r?\n[ \t]+/g, ' ')
}

function decodeWords(value: string): string {
  return value.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_whole, _charset: string, encoding: string, payload: string) => {
    if (encoding.toLowerCase() === 'b') return Buffer.from(payload, 'base64').toString('utf8')
    const bytes = payload.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    return Buffer.from(bytes, 'latin1').toString('utf8')
  })
}

/** Parse the headers and the first text/plain part of one RFC 5322 message. */
export function parseMessage(raw: string): { to: string[]; subject: string; text: string } {
  const split = raw.search(/\r?\n\r?\n/)
  const headerBlock = unfold(split < 0 ? raw : raw.slice(0, split))
  const body = split < 0 ? '' : raw.slice(split).replace(/^\r?\n\r?\n/, '')
  const header = (name: string) => new RegExp(`^${name}:[ \\t]*(.*)$`, 'im').exec(headerBlock)?.[1] ?? ''
  const to = [...header('To').matchAll(/[^\s<>,;"]+@[^\s<>,;"]+/g)].map((match) => match[0].toLowerCase())
  const subject = decodeWords(header('Subject')).replace(/\s+/g, ' ').trim()
  const plain = /Content-Type:\s*text\/plain[^\r\n]*\r?\n(?:[A-Za-z-]+:[^\r\n]*\r?\n)*\r?\n([\s\S]*?)(?:\r?\n--|$)/i.exec(body)
  return { to, subject, text: plain?.[1] ?? '' }
}

/** The .eml entries of the mailbox. Anything that is not a regular file (a link in particular) is refused, not skipped. */
function entries(dir: string): Array<{ name: string; file: string; id: string }> {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.eml'))
    .sort()
    .map((name) => {
      const file = join(dir, name)
      const info = lstatSync(file)
      if (!info.isFile()) fail(`The run mailbox holds "${name}", which is not a regular file (a link?); refusing to read the mailbox.`)
      return { name, file, id: `${name}:${info.dev}:${info.ino}` }
    })
}

export function listMessages(dir: string): PickupMessage[] {
  return entries(dir).map(({ name, file }) => ({ name, file, ...parseMessage(readFileSync(file, 'utf8')) }))
}

/** Take the snapshot immediately BEFORE the call that makes the backend send the mail. */
export function snapshotMailbox(dir: string): MailboxSnapshot {
  return { dir, seen: new Set(entries(dir).map((entry) => entry.id)) }
}

/**
 * The OTP in the mail(s) that arrived after `snapshot` and are addressed to exactly `email`: none yet, exactly one, or
 * several (ambiguous). Files already in the snapshot, mails for other addresses (or for several addresses) and mails without
 * an OTP never count. Neither timestamps nor the directory order are consulted.
 */
export function lookupOtp(snapshot: MailboxSnapshot, email: string): OtpLookup {
  const wanted = email.trim().toLowerCase()
  const codes: string[] = []
  for (const entry of entries(snapshot.dir)) {
    if (snapshot.seen.has(entry.id)) continue
    const message = parseMessage(readFileSync(entry.file, 'utf8'))
    if (message.to.length !== 1 || message.to[0] !== wanted) continue
    const code = /^\s*OTP:\s*(\d{6})\s*$/m.exec(message.text)?.[1]
    if (code !== undefined) codes.push(code)
  }
  if (codes.length === 0) return { kind: 'none' }
  return codes.length === 1 ? { kind: 'one', code: codes[0] } : { kind: 'many', count: codes.length }
}

/** For diagnostics: how many messages the mailbox holds and how many were addressed to `email` (no code, no body). */
export function describeMailbox(dir: string, email: string): string {
  const messages = listMessages(dir)
  const own = messages.filter((message) => message.to.includes(email.trim().toLowerCase())).length
  return `${messages.length} message(s) in the run mailbox, ${own} addressed to ${email}`
}
