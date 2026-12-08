import { useEffect, useState } from 'react'

/**
 * Live 1-second countdown timer from an absolute expiry timestamp (ms).
 * Used by M06 VietQR checkout (NFR-12) and M07 Pending Orders tab.
 */
export function useOrderCountdown(expiresAtMs: number | undefined, enabled = true) {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!enabled || expiresAtMs === undefined) return

    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)

    return () => window.clearInterval(timer)
  }, [expiresAtMs, enabled])

  const secondsLeft =
    expiresAtMs === undefined ? 0 : Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000))

  return {
    secondsLeft,
    isExpired: expiresAtMs !== undefined && secondsLeft <= 0,
  }
}
