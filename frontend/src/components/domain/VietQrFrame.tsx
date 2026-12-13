import type { ReactNode } from 'react'

interface VietQrFrameProps {
  children: ReactNode
  accountName?: string | null
  accountNumber?: string | null
  bankName?: string | null
  copyAction?: ReactNode
}

export function VietQrFrame({ children, accountName, accountNumber, bankName, copyAction }: VietQrFrameProps) {
  return (
    <figure aria-label="VietQR" className="w-[280px] max-w-full min-w-0 shrink-0 rounded-sm border border-slate-300 bg-white px-4 py-5 text-center text-[#173d78]">
      <div className="font-display text-2xl leading-none font-bold">
        <span className="text-[#cf2435]">Viet</span>QR
      </div>
      <div className="mx-auto my-3 flex w-fit max-w-full justify-center border border-[#335c98] [&>img]:max-w-full [&>svg]:h-auto [&>svg]:max-w-full">{children}</div>
      <figcaption>
        <div className="mb-3 flex items-center justify-center gap-3 font-display text-base font-bold">
          <span className="italic">napas<span className="text-[#16756d]">247</span></span>
          {bankName && <span className="min-w-0 break-words border-l border-slate-300 pl-3">{bankName}</span>}
        </div>
        <dl className="grid gap-1 text-sm leading-snug">
          <div><dt className="inline">Tên chủ TK: </dt><dd className="inline break-words font-medium">{accountName || 'Chưa có thông tin'}</dd></div>
          <div className="font-bold"><dt className="inline">Số TK: </dt><dd className="inline break-all tabular-nums">{accountNumber || 'Chưa có thông tin'}</dd></div>
          <div><dt className="inline">Ngân hàng: </dt><dd className="inline break-words">{bankName || 'Chưa có thông tin'}</dd></div>
        </dl>
        {copyAction}
      </figcaption>
    </figure>
  )
}
