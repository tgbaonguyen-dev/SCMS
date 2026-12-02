/**
 * SRS Table 2-8 & NFR-8:
 * VND integer currency with dot thousands separator (e.g. 2.390.000 ₫)
 */
export function formatVnd(amount: number): string {
  const safe = Math.max(0, Math.round(amount))
  return `${safe.toLocaleString('vi-VN')} ₫`
}
