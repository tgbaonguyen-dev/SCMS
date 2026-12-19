import { filterTabs, filterTab } from '@/components/ui/PortalFilters'
import { ListToolbar } from '@/components/management/ListToolbar'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { normalizeSearch } from '@/utils/normalizeSearch'
import { listAll } from '@/features/catalog/api/catalogApi'
import { ManagementPagination, ManagementTable } from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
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
import { formatDateVn, todayIsoVn } from '@/utils/date'
import { DatePicker } from '@/components/ui/DatePicker'

type ReceiptSortKey =
  | 'date_desc'
  | 'date_asc'
  | 'amount_desc'
  | 'amount_asc'
  | 'code_asc'
  | 'code_desc'

const RECEIPT_SORT_OPTIONS: readonly { key: ReceiptSortKey; label: string }[] = [
  { key: 'date_desc', label: 'Ngày phát hành: Mới nhất' },
  { key: 'date_asc', label: 'Ngày phát hành: Cũ nhất' },
  { key: 'amount_desc', label: 'Số tiền: Cao → Thấp' },
  { key: 'amount_asc', label: 'Số tiền: Thấp → Cao' },
  { key: 'code_asc', label: 'Mã biên nhận: A → Z' },
  { key: 'code_desc', label: 'Mã biên nhận: Z → A' },
]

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
  const [sortKey, setSortKey] = useState<ReceiptSortKey>('date_desc')
  const [copiedReceiptId, setCopiedReceiptId] = useState<string | null>(null)

  // The invoice API filters by date only. Search, method, and custom sort must cover every matching page.
  const localFilter = searchQuery.trim() !== '' || methodFilter !== 'all' || sortKey !== 'date_desc'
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
    const q = normalizeSearch(searchQuery)
    const filtered = receipts.filter((r) => {
      if (fromDate || toDate) {
        const date = todayIsoVn(new Date(r.issuedAtIso))
        if ((fromDate && date < fromDate) || (toDate && date > toDate)) return false
      }
      if (methodFilter !== 'all' && r.paymentMethod !== methodFilter) return false
      if (
        q &&
        !r.receiptCode.toLowerCase().includes(q) &&
        !r.orderCode.toLowerCase().includes(q) &&
        !normalizeSearch(r.itemDescription).includes(q)
      ) {
        return false
      }
      return true
    })
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'date_asc':
          return a.issuedAtIso.localeCompare(b.issuedAtIso) || a.receiptCode.localeCompare(b.receiptCode)
        case 'amount_desc':
          return b.amountVnd - a.amountVnd || b.issuedAtIso.localeCompare(a.issuedAtIso)
        case 'amount_asc':
          return a.amountVnd - b.amountVnd || b.issuedAtIso.localeCompare(a.issuedAtIso)
        case 'code_asc':
          return a.receiptCode.localeCompare(b.receiptCode)
        case 'code_desc':
          return b.receiptCode.localeCompare(a.receiptCode)
        case 'date_desc':
        default:
          return b.issuedAtIso.localeCompare(a.issuedAtIso) || b.receiptCode.localeCompare(a.receiptCode)
      }
    })
  }, [fromDate, methodFilter, receipts, searchQuery, sortKey, toDate])

  const localPaging = useMockPayments || localFilter
  const visibleReceipts = localPaging
    ? filteredReceipts.slice((page - 1) * MANAGEMENT_PAGE_SIZE, page * MANAGEMENT_PAGE_SIZE)
    : filteredReceipts
  const hasRevisions = visibleReceipts.some(receipt => receipt.status !== RECEIPT_STATUS.Issued)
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

  const handleCopyReceiptCode = (receipt: ReceiptRecord) => {
    if (!navigator.clipboard) {
      showToast({ variant: 'error', title: 'Trình duyệt chưa hỗ trợ sao chép mã. Hãy chọn mã và sao chép thủ công.' })
      return
    }
    void navigator.clipboard
      .writeText(receipt.receiptCode)
      .then(() => {
        setCopiedReceiptId(receipt.id)
        window.setTimeout(() => {
          setCopiedReceiptId((prev) => (prev === receipt.id ? null : prev))
        }, 1600)
      })
      .catch(() => showToast({ variant: 'error', title: 'Không sao chép được mã. Hãy kiểm tra quyền truy cập bộ nhớ tạm.' }))
  }

  return (
    <MemberPortalLayout
      activeNav="receipts"
      title="Biên Nhận"
      subtitle="Biên nhận thu tiền nội bộ (không phải hóa đơn điện tử), hỗ trợ tải PDF khổ A5."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <ListToolbar
        label="Tìm biên nhận" searchTestId="receipt-search" instant
        placeholder="Tìm mã biên nhận, mã đơn hoặc tên gói/lớp"
        searchText={searchQuery} onSearchText={(value) => { setSearchQuery(value); setPage(1) }}
        onSubmit={() => undefined}
        onClear={() => {
          setSearchQuery('')
          setFromDate('')
          setToDate('')
          setMethodFilter('all')
          setSortKey('date_desc')
          setPage(1)
        }}
        clearTestId="receipt-reset"
        isFiltered={localFilter || Boolean(fromDate || toDate)} resultCount={resultCount}
        sort={{ value: sortKey, options: RECEIPT_SORT_OPTIONS, label: 'Sắp xếp biên nhận',
          onChange: (key) => { setSortKey(key as ReceiptSortKey); setPage(1) }, inHeaders: true }}
        tabs={(
          <div className={filterTabs} role="group" aria-label="Phương thức thanh toán">
            {([
              { id: 'all', label: 'Tất cả' },
              { id: 'VietQR', label: 'VietQR' },
              { id: 'Cash', label: 'Tiền mặt' },
            ] as const).map(item => (
              <button key={item.id} type="button" className={filterTab} aria-pressed={methodFilter === item.id}
                onClick={() => { setMethodFilter(item.id); setPage(1) }}>
                {item.label}
              </button>
            ))}
          </div>
        )}
      >
        <ToolbarField label="Từ ngày">
          <DatePicker aria-label="Từ ngày" className={managementControl} value={fromDate}
            onChange={e => { setFromDate(e.target.value); setPage(1) }} />
        </ToolbarField>
        <ToolbarField label="Đến ngày">
          <DatePicker aria-label="Đến ngày" className={managementControl} value={toDate}
            onChange={e => { setToDate(e.target.value); setPage(1) }} />
        </ToolbarField>
      </ListToolbar>

      {errorMsg && (
        <InlineBanner variant="error" title="Không tải được biên nhận" description={errorMsg} />
      )}

      <div className="grid grid-cols-1 items-start gap-6 min-[1360px]:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {/* Receipts List Table */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
          className="min-w-0"
        >
          {isLoading ? (
            <ListRowsSkeleton rows={4} label="Đang tải danh sách biên nhận..." />
          ) : filteredReceipts.length === 0 ? (
            <p className="py-6 text-center font-sans text-[14px] text-text-secondary">
              Chưa có biên nhận thanh toán nào phù hợp.
            </p>
          ) : (
            <ManagementTable
              label="Biên nhận của tôi"
              sort={{ value: sortKey, defaultKey: 'date_desc', onChange: (key) => { setSortKey(key as ReceiptSortKey); setPage(1) } }}
              columnSorts={{
                'Mã biên nhận': { asc: 'code_asc', desc: 'code_desc' },
                'Ngày lập': { asc: 'date_asc', desc: 'date_desc', first: 'desc' },
                'Số tiền': { asc: 'amount_asc', desc: 'amount_desc', first: 'desc' },
              }}
              tableClassName="pin-code member-receipts"
              numericHeaders={['Số tiền']}
              headers={[
                'Mã biên nhận', 'Ngày lập',
                { label: 'Nội dung', className: 'max-sm:hidden' },
                'Số tiền',
                ...(hasRevisions ? ['Trạng thái'] : []),
              ]}
              footer={resultCount > 0 ? (
                <ManagementPagination page={page} totalCount={resultCount} onPage={setPage} />
              ) : undefined}
            >
              {visibleReceipts.map(receipt => {
                const status = getReceiptStatusMeta(receipt.status)
                const selected = selectedReceiptId === receipt.id
                return (
                  <tr key={receipt.id} className={`${managementRow}${selected ? ' bg-white/[0.06]' : ''}`}>
                    <th scope="row" className={`${managementCell} whitespace-nowrap text-left font-semibold tabular-nums text-text-primary`}>
                      <button
                        type="button"
                        data-testid={`receipt-${receipt.id}`}
                        aria-current={selected}
                        aria-controls="receipt-preview"
                        className="cursor-pointer"
                        onClick={() => {
                          setSelectedReceiptId(receipt.id)
                          if (window.matchMedia('(width < 85rem)').matches) {
                            document.getElementById('receipt-preview')?.scrollIntoView({ block: 'start' })
                          }
                        }}
                      >
                        {receipt.receiptCode}
                      </button>
                    </th>
                    <td className={`${managementCell} whitespace-nowrap`}>{formatDateVn(receipt.issuedAtIso)}</td>
                    <td className={`${managementCell} min-w-0 wrap-anywhere text-text-primary max-sm:hidden`}>{receipt.itemDescription}</td>
                    <td data-testid="receipt-amount" className={`${managementCell} whitespace-nowrap text-right font-medium text-text-primary`}>
                      {formatVnd(receipt.amountVnd)}
                    </td>
                    {hasRevisions && (
                      <td className={`${managementCell} whitespace-nowrap`}>
                        <StatusDot tone={status?.tone ?? 'success'} label={status?.label ?? 'Bản gốc'} />
                      </td>
                    )}
                  </tr>
                )
              })}
            </ManagementTable>
          )}
        </motion.section>

        {/* Interactive Digital Receipt Card Preview Panel (UC38) */}
        <motion.aside
          id="receipt-preview"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="min-w-0 scroll-mt-20 min-[1360px]:sticky min-[1360px]:top-6"
        >
          <div className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md sm:p-7">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap font-sans text-[12px] font-semibold uppercase tracking-[0.48px] text-brand-orange">
                  Biên nhận điện tử · A5
                </span>
                <span className="whitespace-nowrap font-sans text-xs text-text-muted">
                  {isLoadingDetail ? 'Đang tải chi tiết...' : 'Kinetra Sports Center'}
                </span>
              </div>

              {selectedReceipt ? (
                <>
                  <div className="rounded-xl border border-white/[0.08] bg-[#121318]/90 p-6">
                    {/* Top: Receipt Code + Status */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-sans text-[15px] font-semibold tabular-nums text-brand-orange">
                          #{selectedReceipt.receiptCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyReceiptCode(selectedReceipt)}
                          aria-label="Sao chép mã biên nhận"
                          title="Sao chép mã biên nhận"
                          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border border-white/[0.08] bg-white/[0.03] text-text-muted transition-colors hover:border-brand-orange/40 hover:text-text-primary"
                        >
                          {copiedReceiptId === selectedReceipt.id ? (
                            <Check className="h-3.5 w-3.5 text-status-success" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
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
                        className={`mt-3 rounded-lg border px-3 py-2 text-center font-sans text-xs font-semibold uppercase tracking-[0.36px] ${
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
                      <span className="font-sans text-xs font-medium uppercase tracking-[0.48px] text-text-muted">
                        Tổng số tiền thanh toán
                      </span>
                      <p
                        className={`whitespace-nowrap font-sans text-[40px] font-bold leading-[1.15] tabular-nums ${
                          selectedReceipt.status === RECEIPT_STATUS.Voided
                            ? 'text-text-muted line-through'
                            : 'text-text-primary'
                        }`}
                      >
                        <AnimatedVnd value={selectedReceipt.amountVnd} />
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 font-sans text-[13px] font-medium text-text-secondary">
                          {methodLabel(selectedReceipt.paymentMethod)}
                        </span>
                      </div>
                    </div>

                    {/* Dashed Tear-line */}
                    <hr className="my-4 border-t border-dashed border-white/[0.1]" />

                    {/* 2-Column Metadata Grid */}
                    <dl className="grid grid-cols-2 gap-x-5 gap-y-4 font-sans text-[14px]">
                      <div className="flex flex-col gap-0.5">
                        <dt className="text-[13px] text-text-muted">Học viên</dt>
                        <dd className="font-medium text-text-primary">
                          {selectedReceipt.memberName}
                        </dd>
                        <dd className="font-sans text-[13px] tabular-nums text-text-muted">
                          {selectedReceipt.memberCode}
                        </dd>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <dt className="text-[13px] text-text-muted">Ngày phát hành</dt>
                        <dd className="font-medium tabular-nums text-text-primary">
                          {formatDateVn(selectedReceipt.issuedAtIso)}
                        </dd>
                      </div>

                      <div className="col-span-2 flex flex-col gap-0.5">
                        <dt className="text-[13px] text-text-muted">Nội dung thanh toán</dt>
                        <dd className="font-medium leading-[1.45] text-text-primary">
                          {selectedReceipt.itemDescription}
                        </dd>
                      </div>

                      {selectedReceipt.collectorName ? (
                        <div className="col-span-2 flex flex-col gap-0.5">
                          <dt className="text-[13px] text-text-muted">Người thu</dt>
                          <dd className="font-medium text-text-primary">
                            {selectedReceipt.collectorName}
                          </dd>
                        </div>
                      ) : null}

                      {selectedReceipt.note ? (
                        <div className="col-span-2 flex flex-col gap-0.5 rounded-lg border border-status-warning/25 bg-status-warning/[0.06] p-2.5">
                          <dt className="text-xs font-medium text-status-warning">
                            Ghi chú / Điều chỉnh
                          </dt>
                          <dd className="leading-[1.45] text-text-primary">
                            {selectedReceipt.note}
                          </dd>
                        </div>
                      ) : null}
                    </dl>

                    <p className="mt-4 border-t border-white/[0.06] pt-3 text-center font-sans text-xs text-text-muted">
                      Biên nhận nội bộ, không phải hóa đơn điện tử · 128 Nguyễn Cơ Thạch, Thủ Đức
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    fullWidth
                    isLoading={downloadingId === selectedReceipt.id}
                    loadingText="Đang tải PDF..."
                    onClick={() => {
                      void handleDownloadPdf(selectedReceipt)
                    }}
                  >
                    Xuất / tải PDF khổ A5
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
