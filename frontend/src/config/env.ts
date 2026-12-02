export const env = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5012').replace(/\/$/, ''),
  useMockAuth:
    import.meta.env.DEV &&
    String(import.meta.env.VITE_USE_MOCK_AUTH ?? 'true').toLowerCase() !== 'false',
} as const
