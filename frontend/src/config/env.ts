function parseBooleanFlag(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === '') return fallback
  const normalized = String(value).trim().toLowerCase()
  if (normalized === 'true' || normalized === '1') return true
  if (normalized === 'false' || normalized === '0') return false
  return fallback
}

const useMockApi = import.meta.env.DEV && parseBooleanFlag(import.meta.env.VITE_USE_MOCK_API, false)

export const env = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5012').replace(/\/$/, ''),
  /** Real REST API by default; opt-in mock only when VITE_USE_MOCK_API=true in DEV. */
  useMockApi,
  /** Real Auth REST API (/api/auth/*) by default; opt-in mock only when VITE_USE_MOCK_AUTH=true. */
  useMockAuth:
    import.meta.env.DEV && parseBooleanFlag(import.meta.env.VITE_USE_MOCK_AUTH, useMockApi),
  /**
   * Temporary mock exception for Flow 3 modules whose BE controllers are not yet merged on dev:
   * /api/orders/* (M06 QR polling), /api/invoices/* (M11 receipts/PDF).
   * Set VITE_USE_MOCK_PAYMENTS=false once BE Flow 3 merges.
   */
  useMockPayments:
    import.meta.env.DEV && parseBooleanFlag(import.meta.env.VITE_USE_MOCK_PAYMENTS, true),
} as const
