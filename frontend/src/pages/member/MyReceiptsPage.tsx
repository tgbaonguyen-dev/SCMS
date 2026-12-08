import { useCallback, useEffect, useMemo, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { reportAccessDenied } from '@/config/portalAccess'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  downloadInvoicePdfApi,
  getInvoiceDetailApi,
  getMyInvoicesApi,
  mapInvoiceDtoToReceiptUi,
} from '@/features/payments/api/paymentsApi'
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

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function methodLabel(method: ReceiptRecord['paymentMethod']) {
  return method === 'VietQR' ? 'Chuyển khoản VietQR' : method === 'Cash' ? 'Tiền mặt tại quầy' : '—'
}

function buildPrintableA5Html(receipt: ReceiptRecord): string {
  const paymentLabel = methodLabel(receipt.paymentMethod)
  const statusMeta = getReceiptStatusMeta(receipt.status)
  const noteRow = receipt.note
    ? `<tr><th>Ghi chú</th><td>${escapeHtml(receipt.note)}</td></tr>`
    : ''
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8" /><title>Biên nhận ${escapeHtml(receipt.receiptCode)}</title><style>@page{size:A5 portrait;margin:12mm}body{font-family:Arial,sans-serif;color:#111;margin:0;padding:20px}.sheet{max-width:520px;margin:0 auto;border:1.5px solid #222;padding:20px}h1{font-size:17px;text-align:center;margin:10px 0 4px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:8px 6px;border-bottom:1px solid #e5e5e5;text-align:left}</style></head><body><div class="sheet"><h1>BIÊN NHẬN THANH TOÁN NỘI BỘ (${escapeHtml(receipt.receiptCode)})</h1><p style="text-align:center;font-size:11px;color:#333">Biên nhận nội bộ, không phải hóa đơn điện tử · Trạng thái: ${escapeHtml(statusMeta.label)}</p><table><tr><th>Học viên</th><td>${escapeHtml(receipt.memberName)} (${escapeHtml(receipt.memberCode)})</td></tr><tr><th>Mã đơn</th><td>${escapeHtml(receipt.orderCode)}</td></tr><tr><th>Nội dung</th><td>${escapeHtml(receipt.itemDescription)}</td></tr><tr><th>Phương thức</th><td>${escapeHtml(paymentLabel)}</td></tr><tr><th>Số tiền</th><td><strong>${escapeHtml(formatVnd(receipt.amountVnd))}</strong></td></tr><tr><th>Ngày phát hành</th><td>${escapeHtml(formatDateVn(receipt.issuedAtIso))}</td></tr>${noteRow}</table></div><script>window.onload=function(){window.print();};</script></body></html>`
}

/**
 * Screen: M11 · Biên nhận của tôi (Danh sách + Xem chi tiết + Tải PDF A5 từ QuestPDF) | UC38
 * Wired to GET /api/invoices, GET /api/invoices/{id}, GET /api/invoices/{id}/pdf
 * Mock mode reads receipts from MemberPortalContext.
 */
export function MyReceiptsPage({ onNavigate, onLoggedOut }: MyReceiptsPageProps) {
  const { receipts: mockReceipts } = useMemberPortal()
  const { showToast } = useToast()

  const useMockPayments = env.useMockApi || env.useMockPayments

  const [apiReceipts, setApiReceipts] = useState<ReceiptRecord[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const pageSize = 20

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [methodFilter, setMethodFilter] = useState<'all' | 'VietQR' | 'Cash'>('all')

  const receipts = useMockPayments ? mockReceipts : apiReceipts
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(
    () => (useMockPayments ? mockReceipts[0]?.id ?? null : null),
  )
  const [selectedDetail, setSelectedDetail] = useState<ReceiptRecord | null>(null)
  const [isLoading, setIsLoading] = useState(!useMockPayments)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadInvoices = useCallback(
    async (signal?: AbortSignal) => {
      if (useMockPayments) return
      if (fromDate && toDate && fromDate > toDate) {
        setErrorMsg('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
        return
      }
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getMyInvoicesApi(
          {
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            page,
            pageSize,
          },
          signal,
        )
        if (!signal?.aborted) {
          const mapped = (res.items ?? []).map(mapInvoiceDtoToReceiptUi)
          setApiReceipts(mapped)
          setTotalCount(res.totalCount ?? mapped.length)
          if (mapped.length > 0) {
            setSelectedReceiptId((prev) =>
              prev && mapped.some((r) => r.id === prev) ? prev : mapped[0].id,
            )
          } else {
            setSelectedReceiptId(null)
            setSelectedDetail(null)
          }
        }
      } catch (err) {
        if (!signal?.aborted) {
          if (reportAccessDenied(err)) return
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách biên nhận.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [fromDate, toDate, page, useMockPayments],
  )

  useEffect(() => {
    if (useMockPayments) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadInvoices(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadInvoices, useMockPayments])

  // Fetch full detail via GET /api/invoices/{id} whenever selection changes (real API mode)
  useEffect(() => {
    if (useMockPayments || !selectedReceiptId) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsLoadingDetail(true)
      void getInvoiceDetailApi(selectedReceiptId, controller.signal)
        .then((dto) => {
          if (!controller.signal.aborted) {
            setSelectedDetail(mapInvoiceDtoToReceiptUi(dto))
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            const fallbackFromList = apiReceipts.find((r) => r.id === selectedReceiptId) ?? null
            setSelectedDetail(fallbackFromList)
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoadingDetail(false)
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [apiReceipts, selectedReceiptId, useMockPayments])

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return receipts.filter((r) => {
      if (fromDate && r.issuedAtIso.slice(0, 10) < fromDate) return false
      if (toDate && r.issuedAtIso.slice(0, 10) > toDate) return false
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
  }, [fromDate, methodFilter, receipts, searchQuery, toDate])

  const selectedReceipt = useMockPayments
    ? (filteredReceipts.find((r) => r.id === selectedReceiptId) ?? filteredReceipts[0] ?? null)
    : (selectedDetail ??
      filteredReceipts.find((r) => r.id === selectedReceiptId) ??
      filteredReceipts[0] ??
      null)

  const totalPages = useMockPayments ? 1 : Math.max(1, Math.ceil(totalCount / pageSize))

  const handleDownloadPdf = async (receipt: ReceiptRecord) => {
    if (useMockPayments) {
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
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${receipt.receiptCode}.html`
      link.click()
      URL.revokeObjectURL(url)
      return
    }

    setDownloadingId(receipt.id)
    try {
      const result = await downloadInvoicePdfApi(receipt.id)
      const url = URL.createObjectURL(result.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = result.filename ?? `${receipt.receiptCode}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      showToast({
        variant: 'success',
        title: `Đã tải biên nhận PDF ${receipt.receiptCode}`,
        description: 'Tệp PDF khổ A5 từ máy chủ đã được tải xuống.',
      })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Không thể tải PDF biên nhận',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
      })
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <MemberPortalLayout
      activeNav="receipts"
      title="BIÊN NHẬN THANH TOÁN CỦA TÔI"
      subtitle="Chứng từ nội bộ xác nhận đã thu tiền (không phải hóa đơn điện tử). Tải bản PDF khổ A5 trực tiếp từ máy chủ bất cứ lúc nào."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Search & Date Range Filter Row */}
      <section className="flex flex-col gap-[12px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[16px] backdrop-blur-[8px]">
        <div className="flex flex-wrap items-end justify-between gap-[12px]">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Tìm mã biên nhận (BN2026-...), mã đơn hoặc tên gói/lớp..."
            className="h-[40px] w-full rounded-[4px] border border-border-strong bg-bg-input px-[14px] font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none sm:max-w-[340px]"
          />

          <div className="flex flex-wrap items-end gap-[10px]">
            <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-muted">
              <span>Từ ngày</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value)
                  setPage(1)
                }}
                className="h-[38px] rounded-[4px] border border-border-strong bg-bg-input px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[11px] text-text-muted">
              <span>Đến ngày</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value)
                  setPage(1)
                }}
                className="h-[38px] rounded-[4px] border border-border-strong bg-bg-input px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>
            <div className="flex items-center gap-[6px]">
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
                  onClick={() => {
                    setMethodFilter(item.id)
                    setPage(1)
                  }}
                  className={`h-[38px] cursor-pointer rounded-[4px] border px-[12px] font-sans text-[12px] font-semibold uppercase transition-colors ${
                    methodFilter === item.id
                      ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                      : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {errorMsg && (
        <InlineBanner variant="error" title="Không tải được biên nhận" description={errorMsg} />
      )}

      <div className="grid grid-cols-1 items-start gap-[24px] xl:grid-cols-[1fr_400px]">
        {/* Receipts List Table */}
        <section className="flex flex-col gap-[8px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
          {isLoading ? (
            <p className="py-[24px] text-center font-sans text-[14px] text-text-secondary">
              Đang tải danh sách biên nhận...
            </p>
          ) : filteredReceipts.length === 0 ? (
            <p className="py-[24px] text-center font-sans text-[14px] text-text-secondary">
              Chưa có biên nhận thanh toán nào phù hợp.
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
                      {receipt.note ? (
                        <p className="mt-0.5 font-sans text-[11px] text-status-warning">
                          Ghi chú: {receipt.note}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-[14px] lg:justify-end">
                      <div className="text-left lg:text-right">
                        <p
                          className={`font-display text-[17px] font-bold ${
                            receipt.status === RECEIPT_STATUS.Voided
                              ? 'text-text-muted line-through'
                              : 'text-text-primary'
                          }`}
                        >
                          {formatVnd(receipt.amountVnd)}
                        </p>
                        <p className="font-sans text-[12px] text-text-secondary">
                          {methodLabel(receipt.paymentMethod)}
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        isLoading={downloadingId === receipt.id}
                        loadingText="ĐANG TẢI..."
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedReceiptId(receipt.id)
                          void handleDownloadPdf(receipt)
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

          {totalPages > 1 && (
            <div className="mt-[12px] flex items-center justify-end gap-[10px] border-t border-border-subtle/60 pt-[12px]">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <span className="font-sans text-[13px] text-text-secondary">
                Trang {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Trang sau
              </Button>
            </div>
          )}
        </section>

        {/* Interactive A5 Receipt Preview Panel (UC38) */}
        <aside className="sticky top-[24px] flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.12)] bg-[rgba(24,20,18,0.86)] p-[24px] backdrop-blur-[8px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
              XEM TRƯỚC BIÊN NHẬN A5
            </span>
            <span className="font-sans text-[11px] text-text-muted">
              {isLoadingDetail ? 'Đang tải chi tiết...' : 'Nội bộ'}
            </span>
          </div>

          {selectedReceipt ? (
            <>
              <div className="rounded-[4px] bg-[#fafafa] p-[20px] text-[#111]">
                <div className="flex items-start justify-between border-b-2 border-[#c2410c] pb-[10px]">
                  <div>
                    <p className="font-display text-[16px] font-bold tracking-[0.4px] text-[#111]">
                      KINETRA SPORTS CENTER
                    </p>
                    <p className="font-sans text-[10px] text-[#333]">
                      128 Nguyễn Cơ Thạch, Thủ Đức, TP.HCM
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-sans text-[12px] font-bold text-[#9a3412]">
                      {selectedReceipt.receiptCode}
                    </p>
                    <p className="font-sans text-[10px] font-medium text-[#333]">
                      {formatDateVn(selectedReceipt.issuedAtIso)}
                    </p>
                  </div>
                </div>

                {selectedReceipt.status !== RECEIPT_STATUS.Issued && (
                  <div
                    className={`mt-[10px] rounded-[3px] border px-2.5 py-1.5 text-center font-sans text-[11px] font-bold uppercase ${
                      selectedReceipt.status === RECEIPT_STATUS.Voided
                        ? 'border-red-700 bg-red-50 text-red-800'
                        : 'border-amber-700 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {selectedReceipt.status === RECEIPT_STATUS.Voided
                      ? 'BIÊN NHẬN ĐÃ HỦY (VOIDED) — KHÔNG CÒN GIÁ TRỊ'
                      : 'BIÊN NHẬN ĐÃ ĐIỀU CHỈNH (ADJUSTED)'}
                  </div>
                )}

                <h3 className="mt-[12px] text-center font-display text-[15px] font-bold uppercase text-[#111]">
                  BIÊN NHẬN THANH TOÁN NỘI BỘ
                </h3>
                <p className="mb-[14px] text-center font-sans text-[10px] italic text-[#333]">
                  Biên nhận nội bộ, không phải hóa đơn điện tử
                </p>

                <dl className="flex flex-col gap-[8px] font-sans text-[12px]">
                  <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                    <dt className="text-[#333]">Học viên</dt>
                    <dd className="font-semibold text-[#111]">
                      {selectedReceipt.memberName} ({selectedReceipt.memberCode})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                    <dt className="text-[#333]">Mã đơn</dt>
                    <dd className="font-medium text-[#111]">{selectedReceipt.orderCode}</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                    <dt className="shrink-0 whitespace-nowrap text-[#333]">Nội dung</dt>
                    <dd className="text-right font-medium text-[#111]">
                      {selectedReceipt.itemDescription}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                    <dt className="text-[#333]">Phương thức</dt>
                    <dd className="font-medium text-[#111]">
                      {methodLabel(selectedReceipt.paymentMethod)}
                    </dd>
                  </div>
                  {selectedReceipt.collectorName ? (
                    <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                      <dt className="text-[#333]">Người thu</dt>
                      <dd className="font-medium text-[#111]">{selectedReceipt.collectorName}</dd>
                    </div>
                  ) : null}
                  {selectedReceipt.note ? (
                    <div className="flex justify-between gap-2 border-b border-[#e5e5e5] pb-[6px]">
                      <dt className="shrink-0 text-[#333]">Ghi chú / Điều chỉnh</dt>
                      <dd className="text-right font-medium text-[#9a3412]">
                        {selectedReceipt.note}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex items-baseline justify-between gap-2 pt-[4px]">
                    <dt className="font-semibold text-[#222]">Tổng số tiền</dt>
                    <dd
                      className={`font-display text-[18px] font-bold ${
                        selectedReceipt.status === RECEIPT_STATUS.Voided
                          ? 'text-[#666] line-through'
                          : 'text-[#111]'
                      }`}
                    >
                      {formatVnd(selectedReceipt.amountVnd)}
                    </dd>
                  </div>
                </dl>
              </div>

              <Button
                type="button"
                variant="primary"
                fullWidth
                isLoading={downloadingId === selectedReceipt.id}
                loadingText="ĐANG TẢI PDF..."
                onClick={() => {
                  void handleDownloadPdf(selectedReceipt)
                }}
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
