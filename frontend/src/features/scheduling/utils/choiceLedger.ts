/**
 * Durable record of a cancelled-class choice (M10) whose outcome is not settled.
 *
 * The server has no idempotency key and no way to ask "was my request applied?", so a request whose answer was lost, or
 * that a reload interrupted, must keep both financial choices locked until an authoritative read settles it. A reload
 * must not erase that fact, so it lives in localStorage (the same mechanism as the stored session).
 *
 * Only the account id, the notice id, the kind of choice and the target class name are kept: no token, no email, no
 * amount. Entries are scoped by account, so one account's entry never affects another.
 */

export type ChoiceLedgerState =
  /** Written before the POST is sent. A reload during the request leaves it here: the outcome is unknown. */
  | 'in-flight'
  /** The answer was lost or unusable. */
  | 'unknown'
  /** A validated success response arrived; the lock stays until a read shows the notice gone. */
  | 'accepted'
  /** A pending difference order for the chosen target class was seen while the notice still awaited a choice. */
  | 'order-observed'

export interface ChoiceLedgerEntry {
  state: ChoiceLedgerState
  choice: 'REFUND' | 'TRANSFER'
  /** Target class name of a transfer; used only to match the pending order, never to build anything. */
  targetClassName?: string
  /** Epoch milliseconds when the request was started. */
  at: number
}

const STORAGE_KEY = 'scms.m10.choiceLedger.v1'
const STATES: readonly ChoiceLedgerState[] = ['in-flight', 'unknown', 'accepted', 'order-observed']

// Used when the browser refuses storage (private mode, blocked site data). A reload then cannot be protected.
const memory = new Map<string, ChoiceLedgerEntry>()

const entryKey = (accountId: string, noticeId: string) => `${accountId}:${noticeId}`

function isEntry(value: unknown): value is ChoiceLedgerEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.state === 'string' &&
    (STATES as readonly string[]).includes(entry.state) &&
    (entry.choice === 'REFUND' || entry.choice === 'TRANSFER') &&
    typeof entry.at === 'number' &&
    (entry.targetClassName === undefined || typeof entry.targetClassName === 'string')
  )
}

function readAll(): Record<string, ChoiceLedgerEntry> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return Object.fromEntries(memory)
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return Object.fromEntries(memory)
    const valid: Record<string, ChoiceLedgerEntry> = {}
    for (const [key, value] of Object.entries(parsed)) if (isEntry(value)) valid[key] = value
    return { ...Object.fromEntries(memory), ...valid }
  } catch {
    return Object.fromEntries(memory)
  }
}

function writeAll(entries: Record<string, ChoiceLedgerEntry>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // Storage unavailable: the in-memory copy still protects this page load.
  }
}

export function readChoiceLedger(accountId: string, noticeId: string): ChoiceLedgerEntry | undefined {
  return readAll()[entryKey(accountId, noticeId)]
}

/** Every unresolved entry of one account, keyed by notice id. */
export function listChoiceLedger(accountId: string): Record<string, ChoiceLedgerEntry> {
  const prefix = `${accountId}:`
  const result: Record<string, ChoiceLedgerEntry> = {}
  for (const [key, entry] of Object.entries(readAll())) {
    if (key.startsWith(prefix)) result[key.slice(prefix.length)] = entry
  }
  return result
}

export function writeChoiceLedger(accountId: string, noticeId: string, entry: ChoiceLedgerEntry): void {
  const key = entryKey(accountId, noticeId)
  memory.set(key, entry)
  writeAll({ ...readAll(), [key]: entry })
}

export function removeChoiceLedger(accountId: string, noticeId: string): void {
  const key = entryKey(accountId, noticeId)
  memory.delete(key)
  const all = readAll()
  delete all[key]
  writeAll(all)
}
