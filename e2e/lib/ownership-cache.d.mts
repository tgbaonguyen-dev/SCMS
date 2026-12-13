export function createOwnershipVerifier(options: {
  fingerprint: () => Promise<string>
  verify: (fingerprint: string) => Promise<void>
  ttlMs?: number
  now?: () => number
}): { ensure(): Promise<'reused' | 'shared' | 'verified'>; invalidate(): void }
