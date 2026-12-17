import { listAll } from '@/features/catalog/api/catalogApi'
import { ManagementPagination } from '@/components/management/ManagementTable'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { ListRowsSkeleton } from '@/components/ui/Skeleton'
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
import { DatePicker } from '@/components/ui/DatePicker'

export interface MyReceiptsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function getReceiptStatusMeta(status: ReceiptRecord['status']): {
  tone: 'warning' | 'danger'
  label: string
} | null {
  switch (status) {
    case RECEIPT_STATUS.Adjusted:
      return { tone: 'warning', label: 'Đã điều chỉnh' }
    case RECEIPT_STATUS.Voided:
      return { tone: 'danger', label: 'Đã hủy' }
    default:
      return null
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
  const statusSuffix = statusMeta ? ` · Trạng thái: ${escapeHtml(statusMeta.label)}` : ''
  const noteRow = receipt.note
    ? `<tr><th>Ghi chú</th><td>${escapeHtml(receipt.note)}</td></tr>`
    : ''
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8" /><title>Biên nhận ${escapeHtml(receipt.receiptCode)}</title><style>@page{size:A5 portrait;margin:12mm}body{font-family:Arial,sans-serif;color:#111;margin:0;padding:20px}.sheet{max-width:520px;margin:0 auto;border:1.5px solid #222;padding:20px}h1{font-size:17px;text-align:center;margin:10px 0 4px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:8px 6px;border-bottom:1px solid #e5e5e5;text-align:left}</style></head><body><div class="sheet"><h1>BIÊN NHẬN THANH TOÁN NỘI BỘ (${escapeHtml(receipt.receiptCode)})</h1><p style="text-align:center;font-size:11px;color:#333">Biên nhận nội bộ, không phải hóa đơn điện tử${statusSuffix}</p><table><tr><th>Học viên</th><td>${escapeHtml(receipt.memberName)} (${escapeHtml(receipt.memberCode)})</td></tr><tr><th>Mã đơn</th><td>${escapeHtml(receipt.orderCode)}</td></tr><tr><th>Nội dung</th><td>${escapeHtml(receipt.itemDescription)}</td></tr><tr><th>Phương thức</th><td>${escapeHtml(paymentLabel)}</td></tr><tr><th>Số tiền</th><td><strong>${escapeHtml(formatVnd(receipt.amountVnd))}</strong></td></tr><tr><th>Ngày phát hành</th><td>${escapeHtml(formatDateVn(receipt.issuedAtIso))}</td></tr>${noteRow}</table></div><script>window.onload=function(){window.print();};</script></body></html>`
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

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [methodFilter, setMethodFilter] = useState<'all' | 'VietQR' | 'Cash'>('all')

  // The invoice API filters by date only. Search and method must cover every matching page.
  const localFilter = searchQuery.trim() !== '' || methodFilter !== 'all'
  const apiPage = localFilter ? 1 : page
  const receipts = useMockPayments ? mockReceipts : apiReceipts
  const [requestedReceiptId, setSelectedReceiptId] = useState<string | null>(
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
        const dates = { fromDate: fromDate || undefined, toDate: toDate || undefined }
        const res = localFilter
          ? { items: await listAll((paging, inner) => getMyInvoicesApi({ ...dates, ...paging }, inner), signal) }
          : await getMyInvoicesApi({ ...dates, page: apiPage, pageSize: MANAGEMENT_PAGE_SIZE }, signal)
        if (!signal?.aborted) {
          setApiReceipts(res.items.map(mapInvoiceDtoToReceiptUi))
          setTotalCount('totalCount' in res ? res.totalCount : res.items.length)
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
    [fromDate, toDate, apiPage, localFilter, useMockPayments],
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

  const localPaging = useMockPayments || localFilter
  const visibleReceipts = localPaging
    ? filteredReceipts.slice((page - 1) * MANAGEMENT_PAGE_SIZE, page * MANAGEMENT_PAGE_SIZE)
    : filteredReceipts
  const activeRow = visibleReceipts.find((row) => row.id === requestedReceiptId) ?? visibleReceipts[0]
  const selectedReceiptId = activeRow?.id
  const selectedReceipt = selectedDetail?.id === selectedReceiptId ? selectedDetail : activeRow
  const resultCount = localPaging ? filteredReceipts.length : totalCount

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
      title="Biên Nhận"
      subtitle="Biên nhận thu tiền nội bộ (không phải hóa đơn điện tử), hỗ trợ tải PDF khổ A5."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Search & Date Range Filter Row */}
      <section className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Tìm mã biên nhận (BN2026-...), mã đơn hoặc tên gói/lớp..."
            className="h-[40px] w-full rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none min-w-0 sm:flex-[1_1_360px]"
          />

          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <label className="flex min-w-0 flex-[1_1_144px] flex-col gap-1 font-sans text-[11px] text-text-muted sm:flex-none">
              <span>Từ ngày</span>
              <DatePicker
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value)
                  setPage(1)
                }}
                className="h-[38px] w-full rounded-lg sm:w-[158px] border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>
            <label className="flex min-w-0 flex-[1_1_144px] flex-col gap-1 font-sans text-[11px] text-text-muted sm:flex-none">
              <span>Đến ngày</span>
              <DatePicker
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value)
                  setPage(1)
                }}
                className="h-[38px] w-full rounded-lg sm:w-[158px] border border-white/[0.09] bg-[#0b0d12] px-2.5 font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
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
                  className={`h-[38px] cursor-pointer whitespace-nowrap rounded-lg border px-3 font-sans text-[12px] font-semibold transition-colors ${
                    methodFilter === item.id
                      ? 'border-brand-orange bg-brand-orange text-text-inverse'
                      : 'border-white/[0.08] bg-[#121318]/90 text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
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

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[1fr_410px]">
        {/* Receipts List Table */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md sm:p-6"
        >
          {isLoading ? (
            <ListRowsSkeleton rows={4} label="Đang tải danh sách biên nhận..." />
          ) : filteredReceipts.length === 0 ? (
            <p className="py-6 text-center font-sans text-[14px] text-text-secondary">
              Chưa có biên nhận thanh toán nào phù hợp.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-white/[0.07]">
              {visibleReceipts.map((receipt) => {
                const statusMeta = getReceiptStatusMeta(receipt.status)
                const isSelected = selectedReceipt?.id === receipt.id
                return (
                  <div
                    key={receipt.id}
                    onClick={() => setSelectedReceiptId(receipt.id)}
                    className={`flex cursor-pointer flex-col justify-between gap-3 rounded-lg px-3 py-3.5 transition-colors lg:flex-row lg:items-center ${
                      isSelected
                        ? 'bg-brand-orange/[0.08] ring-1 ring-inset ring-brand-orange/25'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex flex-col gap-1 lg:w-[165px] lg:shrink-0">
                      <span className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-orange">
                        #{receipt.receiptCode}
                      </span>
                      {statusMeta ? (
                        <StatusDot
                          tone={statusMeta.tone}
                          label={statusMeta.label}
                          className="whitespace-nowrap"
                          textClassName="text-text-muted text-[11px]"
                        />
                      ) : null}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-[14px] font-medium text-text-primary">
                        {receipt.itemDescription}
                      </p>
                      <p className="font-sans text-[12px] text-text-muted">
                        Đơn <span className="whitespace-nowrap font-mono">{receipt.orderCode}</span> · Ngày{' '}
                        <span className="whitespace-nowrap tabular-nums">{formatDateVn(receipt.issuedAtIso)}</span>
                      </p>
                      {receipt.note ? (
                        <p className="mt-0.5 font-sans text-[11px] text-status-warning">
                          Ghi chú: {receipt.note}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-3.5 lg:justify-end">
                      <div className="text-left lg:text-right">
                        <p
                          className={`whitespace-nowrap font-display text-[17px] font-bold tabular-nums ${
                            receipt.status === RECEIPT_STATUS.Voided
                              ? 'text-text-muted line-through'
                              : 'text-text-primary'
                          }`}
                        >
                          {formatVnd(receipt.amountVnd)}
                        </p>
                        <p className="whitespace-nowrap font-sans text-[12px] text-text-secondary">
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

          {resultCount > 0 && (
            <ManagementPagination page={page} totalCount={resultCount} onPage={setPage} />
          )}
        </motion.section>

        {/* Interactive Digital Receipt Card Preview Panel (UC38) */}
        <motion.aside
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="sticky top-6"
        >
          <div className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md sm:p-6">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap font-sans text-[12px] font-semibold uppercase tracking-[0.48px] text-brand-orange">
                  Biên nhận điện tử · A5
                </span>
                <span className="whitespace-nowrap font-sans text-[11px] text-text-muted">
                  {isLoadingDetail ? 'Đang tải chi tiết...' : 'Kinetra Sports Center'}
                </span>
              </div>

              {selectedReceipt ? (
                <>
                  <div className="rounded-xl border border-white/[0.08] bg-[#121318]/90 p-5">
                    {/* Top: Receipt Code + Status */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[13px] font-semibold text-brand-orange">
                        #{selectedReceipt.receiptCode}
                      </span>
                      {(() => {
                        const selectedStatusMeta = getReceiptStatusMeta(selectedReceipt.status)
                        return selectedStatusMeta ? (
                          <StatusDot
                            tone={selectedStatusMeta.tone}
                            label={selectedStatusMeta.label}
                            className="whitespace-nowrap"
                            textClassName="text-[11px] text-text-secondary"
                          />
                        ) : null
                      })()}
                    </div>

                    {selectedReceipt.status !== RECEIPT_STATUS.Issued && (
                      <div
                        className={`mt-3 rounded-lg border px-3 py-2 text-center font-sans text-[11px] font-semibold uppercase tracking-[0.36px] ${
                          selectedReceipt.status === RECEIPT_STATUS.Voided
                            ? 'border-status-danger/40 bg-status-danger/10 text-status-danger'
                            : 'border-status-warning/40 bg-status-warning/10 text-status-warning'
                        }`}
                      >
                        {selectedReceipt.status === RECEIPT_STATUS.Voided
                          ? 'Biên nhận đã hủy (Voided) — Không còn giá trị'
                          : 'Biên nhận đã điều chỉnh (Adjusted)'}
                      </div>
                    )}

                    {/* Hero VND Amount + Order Code Pill */}
                    <div className="mt-4 flex flex-col items-start gap-2">
                      <span className="font-sans text-[11px] font-medium uppercase tracking-[0.48px] text-text-muted">
                        Tổng số tiền thanh toán
                      </span>
                      <p
                        className={`whitespace-nowrap font-display text-[32px] font-bold leading-[1.15] tabular-nums ${
                          selectedReceipt.status === RECEIPT_STATUS.Voided
                            ? 'text-text-muted line-through'
                            : 'text-text-primary'
                        }`}
                      >
                        <AnimatedVnd value={selectedReceipt.amountVnd} />
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="inline-flex items-center rounded-full border border-white/[0.1] bg-[#0b0d12] px-2.5 py-1 font-mono text-[11px] font-semibold text-text-secondary">
                          Đơn #{selectedReceipt.orderCode}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 font-sans text-[11px] font-medium text-text-secondary">
                          {methodLabel(selectedReceipt.paymentMethod)}
                        </span>
                      </div>
                    </div>

                    {/* Dashed Tear-line */}
                    <hr className="my-4 border-t border-dashed border-white/[0.1]" />

                    {/* 2-Column Metadata Grid */}
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 font-sans text-[12px]">
                      <div className="flex flex-col gap-0.5">
                        <dt className="text-[11px] text-text-muted">Học viên</dt>
                        <dd className="font-medium text-text-primary">
                          {selectedReceipt.memberName}
                        </dd>
                        <dd className="font-mono text-[11px] text-text-muted">
                          {selectedReceipt.memberCode}
                        </dd>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <dt className="text-[11px] text-text-muted">Ngày phát hành</dt>
                        <dd className="font-medium tabular-nums text-text-primary">
                          {formatDateVn(selectedReceipt.issuedAtIso)}
                        </dd>
                      </div>

                      <div className="col-span-2 flex flex-col gap-0.5">
                        <dt className="text-[11px] text-text-muted">Nội dung thanh toán</dt>
                        <dd className="font-medium leading-[1.45] text-text-primary">
                          {selectedReceipt.itemDescription}
                        </dd>
                      </div>

                      {selectedReceipt.collectorName ? (
                        <div className="col-span-2 flex flex-col gap-0.5">
                          <dt className="text-[11px] text-text-muted">Người thu</dt>
                          <dd className="font-medium text-text-primary">
                            {selectedReceipt.collectorName}
                          </dd>
                        </div>
                      ) : null}

                      {selectedReceipt.note ? (
                        <div className="col-span-2 flex flex-col gap-0.5 rounded-lg border border-status-warning/25 bg-status-warning/[0.06] p-2.5">
                          <dt className="text-[11px] font-medium text-status-warning">
                            Ghi chú / Điều chỉnh
                          </dt>
                          <dd className="leading-[1.45] text-text-primary">
                            {selectedReceipt.note}
                          </dd>
                        </div>
                      ) : null}
                    </dl>

                    <p className="mt-4 border-t border-white/[0.06] pt-3 text-center font-sans text-[11px] text-text-muted">
                      Biên nhận nội bộ, không phải hóa đơn điện tử · 128 Nguyễn Cơ Thạch, Thủ Đức
                    </p>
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
            </div>
          </div>
        </motion.aside>
      </div>
    </MemberPortalLayout>
  )
}
