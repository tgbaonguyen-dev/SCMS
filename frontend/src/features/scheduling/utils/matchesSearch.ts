import { normalizeSearch } from '@/utils/normalizeSearch'

/** Keeps the items whose text contains the search words. Ignores case and Vietnamese diacritics. */
export function matchesSearch(query: string, text: string): boolean {
  const needle = normalizeSearch(query)
  return !needle || normalizeSearch(text).includes(needle)
}
