import { useEffect, useState } from 'react'
import {
  listMutationLedger,
  subscribeMutationLedger,
  type LedgerEntry,
  type LedgerKind,
} from '@/lib/http/mutationLedger'

/** The unsettled writes of one staff account, kept in sync with this tab's changes and other tabs'. */
export function useMutationLedger(accountId: string | undefined, kind: LedgerKind): Record<string, LedgerEntry> {
  const [entries, setEntries] = useState<Record<string, LedgerEntry>>(() =>
    accountId ? listMutationLedger(accountId, kind) : {},
  )
  useEffect(() => {
    const refresh = () => setEntries(accountId ? listMutationLedger(accountId, kind) : {})
    refresh()
    return subscribeMutationLedger(refresh)
  }, [accountId, kind])
  return entries
}
