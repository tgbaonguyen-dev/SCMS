import directory from './vietQrBanks.json'

// Public BIN directory from https://api.vietqr.io/v2/banks. Resolve locally to keep payment data private.
const bankNames: Record<string, string> = directory

function field(payload: string, tag: string): string {
  for (let offset = 0; offset + 4 <= payload.length;) {
    const header = payload.slice(offset, offset + 4)
    if (!/^\d{4}$/.test(header)) return ''
    const start = offset + 4
    const end = start + Number(header.slice(2))
    if (end > payload.length) return ''
    if (header.slice(0, 2) === tag) return payload.slice(start, end)
    offset = end
  }
  return ''
}

export function vietQrBankName(qrContent?: string | null): string {
  const merchant = field(qrContent ?? '', '38')
  if (field(merchant, '00') !== 'A000000727') return ''
  const bin = field(field(merchant, '01'), '00')
  return /^\d{6}$/.test(bin) ? bankNames[bin] ?? '' : ''
}
