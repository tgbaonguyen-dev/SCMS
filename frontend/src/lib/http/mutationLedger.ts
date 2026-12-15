/**
 * Durable record of staff writes whose outcome is not settled (needs-action resolve/refund, ticket created for a member).
 *
 * The server has no request identifier, no idempotency key and no "what happened to my request" read for these writes
 * (see docs/HANDOFF.md, SCMS-91). A request whose answer was lost, or that a reload interrupted, may still be committed
 * later, so the browser keeps the affected operation fenced until an authoritative read settles it. Memory alone is not
 * enough: closing a dialog, navigating or reloading must not erase the fact, so it lives in localStorage (the same
 * mechanism as the stored session and the SCMS-90 choice ledger).
 *
 * Every update is a read-modify-write of ONE entry on the latest persisted value, but localStorage has no atomic
 * compare-and-set: two tabs writing within the same instant can still lose one of the two changes (last writer wins).
 * Tabs are told about each other's changes through the `storage` event and re-read.
 *
 * This is a browser-side guard only. It is NOT backend idempotency and gives NO protection across devices, browsers,
 * profiles or staff accounts: another browser, or a cleared profile, can still send the same write.
 *
 * Only the account id, the operation target, the action, a short display label and a few identifiers are kept: no token,
 * no email, no ticket body. Entries are scoped by account, so one staff account's entry never affects another's.
 */

export type LedgerKind = 'needs-action' | 'ticket'

export type LedgerState =
  /** Written before the request is sent. A reload during the request leaves it here: the outcome is unknown. */
  | 'in-flight'
  /** The answer was lost, unusable or did not match the request. */
  | 'unknown'
  /** A validated transfer answer: a payable difference order exists and the source stays in review until it is settled. */
  | 'awaiting-difference'

export interface LedgerEntry {
  state: LedgerState
  /** ACCEPT, TRANSFER_CLASS, REFUND or CREATE_TICKET. */
  action: string
  /** Display only: the review reference code, or the ticket title. */
  label: string
  /** Epoch milliseconds when the request was started. */
  at: number
  traceId?: string
  /** Small identifiers needed to read the outcome back (amount, reference, difference order id, member id...). */
  detail?: Record<string, string | number>
}

const STORAGE_KEY = 'scms.staffMutationLedger.v1'
const STATES: readonly LedgerState[] = ['in-flight', 'unknown', 'awaiting-difference']

/**
 * localStorage is the single source of truth. A tab never keeps its own copy of the whole ledger: every read parses the
 * latest persisted value, and every write changes ONE entry on top of that latest value. A copy kept in memory would
 * restore an entry another tab already cleared the next time this tab wrote something unrelated.
 *
 * Only when the browser refuses storage (private mode, blocked site data) does this module fall back to entries held in
 * memory: `unpersisted` holds just the entries that could not be written, so a reload then cannot be protected.
 */
const unpersisted = new Map<string, LedgerEntry>()
const listeners = new Set<() => void>()

const entryKey = (accountId: string, kind: LedgerKind, id: string) => `${accountId}|${kind}|${id}`

function isEntry(value: unknown): value is LedgerEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.state === 'string' &&
    (STATES as readonly string[]).includes(entry.state) &&
    typeof entry.action === 'string' &&
    typeof entry.label === 'string' &&
    typeof entry.at === 'number' &&
    (entry.traceId === undefined || typeof entry.traceId === 'string') &&
    (entry.detail === undefined ||
      (typeof entry.detail === 'object' && entry.detail !== null && !Array.isArray(entry.detail)))
  )
}

/** The persisted entries, freshly parsed. `readable` is false when storage cannot be read at all. */
function readPersisted(): { entries: Record<string, LedgerEntry>; readable: boolean } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { entries: {}, readable: true }
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { entries: {}, readable: true }
    const valid: Record<string, LedgerEntry> = {}
    for (const [key, value] of Object.entries(parsed)) if (isEntry(value)) valid[key] = value
    return { entries: valid, readable: true }
  } catch {
    return { entries: {}, readable: false }
  }
}

function readAll(): Record<string, LedgerEntry> {
  return { ...readPersisted().entries, ...Object.fromEntries(unpersisted) }
}

/** Applies one entry-level change to the latest persisted value. Returns false when storage refused the write. */
function updatePersisted(change: (entries: Record<string, LedgerEntry>) => void): boolean {
  const { entries, readable } = readPersisted()
  if (!readable) return false
  change(entries)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

function notify() {
  for (const listener of listeners) listener()
}

export function readMutationLedger(accountId: string, kind: LedgerKind, id: string): LedgerEntry | undefined {
  return readAll()[entryKey(accountId, kind, id)]
}

/** Every unsettled entry of one account and kind, keyed by operation id. */
export function listMutationLedger(accountId: string, kind: LedgerKind): Record<string, LedgerEntry> {
  const prefix = `${accountId}|${kind}|`
  const result: Record<string, LedgerEntry> = {}
  for (const [key, entry] of Object.entries(readAll())) {
    if (key.startsWith(prefix)) result[key.slice(prefix.length)] = entry
  }
  return result
}

export function writeMutationLedger(accountId: string, kind: LedgerKind, id: string, entry: LedgerEntry): void {
  const key = entryKey(accountId, kind, id)
  if (updatePersisted((entries) => void (entries[key] = entry))) unpersisted.delete(key)
  else unpersisted.set(key, entry)
  notify()
}

export function removeMutationLedger(accountId: string, kind: LedgerKind, id: string): void {
  const key = entryKey(accountId, kind, id)
  unpersisted.delete(key)
  updatePersisted((entries) => void delete entries[key])
  notify()
}

/** Calls `listener` after any change made by this tab or another one. Returns the unsubscribe function. */
export function subscribeMutationLedger(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea !== window.localStorage) return
    if (event.key !== null && event.key !== STORAGE_KEY) return
    listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** Short stable fingerprint of text (FNV-1a, 32 bit): tells two ticket bodies apart without storing the body. */
export function fingerprintText(text: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}
