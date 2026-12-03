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
  /** Real Payments/Invoices API (/api/orders/*, /api/invoices/*) by default. */
  useMockPayments:
    import.meta.env.DEV && parseBooleanFlag(import.meta.env.VITE_USE_MOCK_PAYMENTS, useMockApi),
} as const
