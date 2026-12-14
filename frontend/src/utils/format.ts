export function formatDisplayPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  }
  return raw
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** "HLV {name}" for display; strips a leading "Coach"/"HLV" already present in the stored name. */
export function formatCoachLabel(rawName: string): string {
  const name = rawName.replace(/^(coach|hlv)\s+/i, '').trim()
  return name ? `HLV ${name}` : 'HLV'
}
