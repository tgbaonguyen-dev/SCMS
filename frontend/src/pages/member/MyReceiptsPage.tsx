import { useMemo, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { RECEIPT_STATUS, type ReceiptRecord } from '@/features/payments/types/payment.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'

export interface MyReceiptsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function getReceiptStatusMeta(status: ReceiptRecord['status']): {
  tone: 'success' | 'warning' | 'danger'
  label: string
} {
  switch (status) {
    case RECEIPT_STATUS.Adjusted:
      return { tone: 'warning', label: 'Đã điều chỉnh' }
    case RECEIPT_STATUS.Voided:
      return { tone: 'danger', label: 'Đã hủy' }
    default:
      return { tone: 'success', label: 'Đã phát hành' }
  }
}

function buildPrintableA5Html(receipt: ReceiptRecord): string {
  const paymentLabel = receipt.paymentMethod === 'VietQR' ? 'Chuyển khoản VietQR' : 'Tiền mặt tại quầy'
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Biên nhận ${receipt.receiptCode} — Kinetra Sports Center</title>
  <style>
    @page { size: A5 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Be Vietnam Pro', 'Segoe UI', Arial, sans-serif;
      color: #111;
      margin: 0;
      padding: 20px;
      background: #fff;
    }
    .sheet {
      max-width: 520px;
      margin: 0 auto;
      border: 1.5px solid #222;
      padding: 22px 24px;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #ff7a00;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.5px; color: #111; }
    .brand span { color: #ff7a00; }
    .sub { font-size: 11px; color: #555; margin-top: 2px; }
    .code { text-align: right; font-size: 12px; font-weight: 700; color: #ff7a00; }
    h1 { font-size: 17px; text-transform: uppercase; text-align: center; margin: 10px 0 4px; letter-spacing: 0.6px; }
    .disclaimer {
      text-align: center;
      font-size: 11px;
      font-style: italic;
      color: #555;
      margin: 0 0 18px;
    }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 16px; }
    th, td { padding: 8px 6px; border-bottom: 1px solid #e5e5e5; text-align: left; }
    th { color: #555; font-weight: 600; width: 38%; }
    .amount { font-size: 18px; font-weight: 800; color: #111; }
    .footer {
      margin-top: 20px;
      padding-top: 12px;
      border-top: 1px dashed #bbb;
      font-size: 11px;
      color: #555;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand"><span>⚡</span> KINETRA SPORTS CENTER</div>
        <div class="sub">128 Nguyễn Cơ Thạch, Thủ Đức, TP.HCM · Hotline: 1900 6868</div>
      </div>
      <div class="code">
        ${receipt.receiptCode}<br/>
        <span style="color:#555;font-weight:500;">Ngày: ${formatDateVn(receipt.issuedAtIso)}</span>
      </div>
    </div>
    <h1>BIÊN NHẬN THANH TOÁN NỘI BỘ</h1>
    <p class="disclaimer">Biên nhận nội bộ, không phải hóa đơn điện tử (UC38)</p>
    <table>
      <tr><th>Học viên</th><td>${receipt.memberName} (${receipt.memberCode})</td></tr>
      <tr><th>Mã đơn hàng</th><td>${receipt.orderCode}</td></tr>
      <tr><th>Nội dung thu</th><td>${receipt.itemDescription}</td></tr>
      <tr><th>Phương thức</th><td>${paymentLabel}</td></tr>
      ${receipt.collectorName ? `<tr><th>Nhân viên thu</th><td>${receipt.collectorName}</td></tr>` : ''}
      <tr><th>Số tiền đã thu</th><td class="amount">${formatVnd(receipt.amountVnd)}</td></tr>
    </table>
    <div class="footer">
      <span>Trạng thái: Đã xác nhận thu tiền</span>
      <span>Kinetra SCMS · Mẫu A5</span>
    </div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`
}

/**
 * Screen: M11 · Biên nhận của tôi (Danh sách + Xem chi tiết + Xuất PDF A5) | UC38 | Figma: 37:245
 */
export function MyReceiptsPage({ onNavigate, onLoggedOut }: MyReceiptsPageProps) {
  const { receipts, downloadReceiptPdf } = useMemberPortal()
  const { showToast } = useToast()

  const [searchQuery, setSearchQuery] = useState('')
  const [methodFilter, setMethodFilter] = useState<'all' | 'VietQR' | 'Cash'>('all')
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(
    () => receipts[0]?.id ?? null,
  )

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return receipts.filter((r) => {
      if (methodFilter !== 'all' && r.paymentMethod !== methodFilter) return false
      if (
        q &&
        !r.receiptCode.toLowerCase().includes(q) &&
        !r.orderCode.toLowerCase().includes(q) &&
        !r.itemDescription.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [methodFilter, receipts, searchQuery])

  const selectedReceipt =
    filteredReceipts.find((r) => r.id === selectedReceiptId) ?? filteredReceipts[0] ?? null

  const handleDownloadPdf = async (receipt: ReceiptRecord) => {
    if (!env.useMockApi && !env.useMockPayments) {
      const apiResult = await downloadReceiptPdf(receipt.id)
      if (apiResult.ok && apiResult.data) {
        const url = URL.createObjectURL(apiResult.data.blob)
        const link = document.createElement('a')
        link.href = url
        link.download = apiResult.data.filename ?? `${receipt.receiptCode}.pdf`
        link.click()
        URL.revokeObjectURL(url)
        showToast({
          variant: 'success',
          title: `Đã tải biên nhận PDF ${receipt.receiptCode}`,
          description: 'Tệp PDF khổ A5 từ máy chủ đã được tải xuống.',
        })
        return
      }
      showToast({
        variant: 'error',
        title: 'Không thể tải PDF từ máy chủ',
        description: apiResult.error ?? 'Vui lòng thử lại sau.',
      })
      return
    }

    const html = buildPrintableA5Html(receipt)
    const printWin = window.open('', '_blank', 'width=680,height=860')
    if (printWin) {
      printWin.document.open()
      printWin.document.write(html)
      printWin.document.close()
      showToast({
        variant: 'success',
        title: `Đang mở bản in PDF A5 — ${receipt.receiptCode}`,
        description: 'Chọn "Lưu dưới dạng PDF (Save as PDF)" trong hộp thoại in để tải tệp.',
      })
      return
    }

    // Fallback: download clean printable HTML file if popup was blocked
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${receipt.receiptCode}.html`
    link.click()
    URL.revokeObjectURL(url)
    showToast({
      variant: 'info',
      title: `Đã tải biên nhận ${receipt.receiptCode}`,
      description: 'Mở tệp vừa tải và nhấn Ctrl+P để lưu PDF khổ A5.',
    })
  }

  return (
    <MemberPortalLayout
      activeNav="receipts"
      title="BIÊN NHẬN THANH TOÁN CỦA TÔI"
      subtitle="Chứng từ nội bộ xác nhận đã thu tiền (không phải hóa đơn điện tử). Tải bản PDF khổ A5 bất cứ lúc nào."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Search & Filter Row */}
      <section className="flex flex-col gap-[12px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[16px] backdrop-blur-[8px] sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm mã biên nhận (BN2026-...), mã đơn hoặc tên gói/lớp..."
          className="h-[40px] w-full rounded-[4px] border border-border-strong bg-bg-input px-[14px] font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none sm:max-w-[380px]"
        />

        <div className="flex items-center gap-[8px]">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'VietQR', label: 'VietQR' },
              { id: 'Cash', label: 'Tiền mặt' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMethodFilter(item.id)}
              className={`rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase transition-colors ${
                methodFilter === item.id
                  ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                  : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-[24px] xl:grid-cols-[1fr_400px]">
        {/* Receipts List Table (Figma 37:279) */}
        <section className="flex flex-col gap-[8px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
          {filteredReceipts.length === 0 ? (
            <p className="py-[24px] text-center font-sans text-[14px] text-text-secondary">
              Không tìm thấy biên nhận nào phù hợp.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle/60">
              {filteredReceipts.map((receipt) => {
                const statusMeta = getReceiptStatusMeta(receipt.status)
                const isSelected = selectedReceipt?.id === receipt.id
                return (
                  <div
                    key={receipt.id}
                    onClick={() => setSelectedReceiptId(receipt.id)}
                    className={`flex cursor-pointer flex-col justify-between gap-3 rounded-[4px] px-[12px] py-[14px] transition-colors lg:flex-row lg:items-center ${
                      isSelected ? 'bg-[rgba(255,122,0,0.08)]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex flex-col gap-[4px] lg:w-[155px]">
                      <span className="font-sans text-[13px] font-semibold text-brand-orange">
                        #{receipt.receiptCode}
                      </span>
                      <StatusDot
                        tone={statusMeta.tone}
                        label={statusMeta.label}
                        textClassName="text-text-muted text-[11px]"
                      />
                    </div>

                    <div className="flex-1">
                      <p className="font-sans text-[14px] font-medium text-text-primary">
                        {receipt.itemDescription}
                      </p>
                      <p className="font-sans text-[12px] text-text-muted">
                        Đơn {receipt.orderCode} · Ngày {formatDateVn(receipt.issuedAtIso)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-[14px] lg:justify-end">
                      <div className="text-left lg:text-right">
                        <p className="font-display text-[17px] font-bold text-text-primary">
                          {formatVnd(receipt.amountVnd)}
                        </p>
                        <p className="font-sans text-[12px] text-text-secondary">
                          {receipt.paymentMethod === 'VietQR' ? 'VietQR' : 'Tiền mặt'}
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedReceiptId(receipt.id)
                          handleDownloadPdf(receipt)
                        }}
                      >
                        TẢI PDF
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Interactive A5 Receipt Preview Panel (UC38) */}
        <aside className="sticky top-[24px] flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.12)] bg-[rgba(24,20,18,0.86)] p-[24px] backdrop-blur-[8px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
              XEM TRƯỚC BIÊN NHẬN A5
            </span>
            <span className="font-sans text-[11px] text-text-muted">UC38 · Nội bộ</span>
          </div>

          {selectedReceipt ? (
            <>
              <div className="rounded-[4px] bg-[#fafafa] p-[20px] text-[#111]">
                <div className="flex items-start justify-between border-b-2 border-[#ff7a00] pb-[10px]">
                  <div>
                    <p className="font-display text-[16px] font-bold tracking-[0.4px] text-[#111]">
                      KINETRA SPORTS CENTER
                    </p>
                    <p className="font-sans text-[10px] text-[#555]">
                      128 Nguyễn Cơ Thạch, Thủ Đức, TP.HCM
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-sans text-[11px] font-bold text-[#ff7a00]">
                      {selectedReceipt.receiptCode}
                    </p>
                    <p className="font-sans text-[10px] text-[#555]">
                      {formatDateVn(selectedReceipt.issuedAtIso)}
                    </p>
                  </div>
                </div>

                <h3 className="mt-[12px] text-center font-display text-[15px] font-bold uppercase text-[#111]">
                  BIÊN NHẬN THANH TOÁN NỘI BỘ
                </h3>
                <p className="mb-[14px] text-center font-sans text-[10px] italic text-[#555]">
                  Biên nhận nội bộ, không phải hóa đơn điện tử
                </p>

                <dl className="flex flex-col gap-[8px] font-sans text-[12px]">
                  <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                    <dt className="text-[#555]">Học viên</dt>
                    <dd className="font-semibold text-[#111]">
                      {selectedReceipt.memberName} ({selectedReceipt.memberCode})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                    <dt className="text-[#555]">Mã đơn</dt>
                    <dd className="font-medium text-[#111]">{selectedReceipt.orderCode}</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                    <dt className="shrink-0 whitespace-nowrap text-[#555]">Nội dung</dt>
                    <dd className="text-right font-medium text-[#111]">
                      {selectedReceipt.itemDescription}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                    <dt className="text-[#555]">Phương thức</dt>
                    <dd className="font-medium text-[#111]">
                      {selectedReceipt.paymentMethod === 'VietQR'
                        ? 'Chuyển khoản VietQR'
                        : 'Tiền mặt tại quầy'}
                    </dd>
                  </div>
                  {selectedReceipt.collectorName ? (
                    <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                      <dt className="text-[#555]">Người thu</dt>
                      <dd className="font-medium text-[#111]">{selectedReceipt.collectorName}</dd>
                    </div>
                  ) : null}
                  <div className="flex items-baseline justify-between gap-2 pt-[4px]">
                    <dt className="font-semibold text-[#333]">Tổng số tiền</dt>
                    <dd className="font-display text-[18px] font-bold text-[#111]">
                      {formatVnd(selectedReceipt.amountVnd)}
                    </dd>
                  </div>
                </dl>
              </div>

              <Button
                type="button"
                variant="primary"
                fullWidth
                onClick={() => handleDownloadPdf(selectedReceipt)}
              >
                XUẤT / TẢI PDF KHỔ A5
              </Button>
            </>
          ) : (
            <p className="font-sans text-[13px] text-text-secondary">
              Chọn một biên nhận ở bảng bên trái để xem chi tiết.
            </p>
          )}
        </aside>
      </div>
    </MemberPortalLayout>
  )
}
