import { useCallback, useEffect, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import {
  downloadReceptionInvoicePdfApi,
  getReceptionCashSummaryApi,
} from '@/features/payments/api/receptionBillingApi'
import type { ReceptionCashSummaryDto } from '@/features/payments/types/receptionBilling.types'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { formatVnd } from '@/utils/currency'

function todayIso(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function formatTimeVn(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

/**
 * Screen: R11 · Chốt quỹ tiền mặt Lễ tân tự thu trong ngày (UC39 Alt 1)
 * Wired to GET /api/reports/cash-summary/me?date=
 */
export function ReceptionCashSummaryPage() {
  const { session } = useAuth()
  const { showToast } = useToast()
  const [date, setDate] = useState(() => todayIso())
  const [summary, setSummary] = useState<ReceptionCashSummaryDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadSummary = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getReceptionCashSummaryApi(date, signal)
        if (!signal?.aborted) {
          setSummary(res)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải bảng chốt quỹ ngày.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [date],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadSummary(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadSummary])

  const handleDownloadInvoice = async (invoiceId: number, invoiceCode?: string | null) => {
    setDownloadingId(invoiceId)
    try {
      const file = await downloadReceptionInvoicePdfApi(invoiceId)
      const url = URL.createObjectURL(file.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.filename ?? `${invoiceCode ?? `BN-${invoiceId}`}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Không thể tải PDF biên nhận',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-[24px]">
      <div className="flex flex-wrap items-end justify-between gap-[16px] border-b border-border-default pb-[20px]">
        <div className="flex flex-col gap-[6px]">
          <p className="font-sans text-[12px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
            R11 · CHỐT QUỸ TIỀN MẶT TRONG NGÀY (UC39)
          </p>
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.15] text-text-primary sm:text-[34px]">
            Chốt quỹ tiền mặt cá nhân
          </h1>
          <p className="max-w-[760px] font-sans text-[14px] leading-[1.55] text-text-secondary">
            Tổng hợp số tiền mặt và danh sách toàn bộ giao dịch bạn tự thu tại quầy trong ngày để đối chiếu và bàn giao cuối ca.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-end gap-[10px]">
          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Ngày chốt quỹ</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-[38px] rounded-[6px] border border-border-default bg-bg-surface px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            isLoading={isLoading}
            loadingText="Đang tải..."
            onClick={() => {
              void loadSummary()
            }}
          >
            Làm mới
          </Button>
          <Button type="button" variant="primary" onClick={() => window.print()}>
            In bảng kê chốt quỹ
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-[20px]">
        {errorMsg && (
          <InlineBanner variant="error" title="Không tải được chốt quỹ" description={errorMsg} />
        )}

        {/* Summary KPI Strip */}
        <section className="grid grid-cols-1 gap-[16px] sm:grid-cols-3">
          <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            <p className="font-sans text-[12px] uppercase tracking-[0.4px] text-text-muted">
              Nhân viên thu / Ngày
            </p>
            <p className="mt-[8px] font-display text-[22px] font-bold text-text-primary">
              {summary?.collectorName || session?.user.fullName || 'Lễ tân'}
            </p>
            <p className="mt-[4px] font-mono text-[12px] text-text-secondary">{date}</p>
          </div>

          <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            <p className="font-sans text-[12px] uppercase tracking-[0.4px] text-text-muted">
              Số giao dịch tiền mặt
            </p>
            <p className="mt-[8px] font-display text-[32px] font-bold text-text-primary">
              {summary ? summary.transactionCount : '—'}
            </p>
            <p className="mt-[4px] font-sans text-[12px] text-text-secondary">
              Chỉ tính các biên nhận tiền mặt đang hiệu lực
            </p>
          </div>

          <div className="rounded-[8px] border border-brand-orange/40 bg-bg-surface p-[20px]">
            <p className="font-sans text-[12px] uppercase tracking-[0.4px] text-brand-orange">
              Tổng tiền mặt phải bàn giao
            </p>
            <p className="mt-[8px] font-display text-[30px] font-bold text-emerald-400">
              {summary ? formatVnd(summary.totalCashVnd) : '—'}
            </p>
            <p className="mt-[4px] font-sans text-[12px] text-text-secondary">
              Khớp số liệu đối soát doanh thu tiền mặt (G15)
            </p>
          </div>
        </section>

        {/* Transactions Table */}
        <section className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
          <h2 className="mb-[14px] font-display text-[20px] font-bold uppercase text-text-primary">
            Chi tiết giao dịch tiền mặt trong ngày
          </h2>

          {isLoading ? (
            <p className="py-[24px] text-center font-sans text-[14px] text-text-muted">
              Đang tải dữ liệu chốt quỹ...
            </p>
          ) : !summary || summary.transactions.length === 0 ? (
            <p className="py-[24px] text-center font-sans text-[14px] text-text-muted">
              Chưa ghi nhận giao dịch tiền mặt nào trong ngày {date}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border-default text-[11px] uppercase tracking-[0.5px] text-text-muted">
                    <th className="py-[10px] pr-[12px]">Giờ thu</th>
                    <th className="py-[10px] px-[10px]">Mã đơn / Biên nhận</th>
                    <th className="py-[10px] px-[10px]">Học viên</th>
                    <th className="py-[10px] px-[10px]">Nội dung</th>
                    <th className="py-[10px] px-[10px] text-right">Số tiền mặt</th>
                    <th className="py-[10px] pl-[10px] text-right">Biên nhận</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {summary.transactions.map((tx) => (
                    <tr key={`${tx.orderId}-${tx.invoiceId ?? 0}`}>
                      <td className="py-[12px] pr-[12px] font-mono text-[12px] text-text-secondary">
                        {formatTimeVn(tx.paidAt)}
                      </td>
                      <td className="py-[12px] px-[10px]">
                        <p className="font-mono font-semibold text-brand-orange">{tx.orderCode}</p>
                        {tx.invoiceCode && (
                          <p className="font-mono text-[11px] text-text-muted">{tx.invoiceCode}</p>
                        )}
                      </td>
                      <td className="py-[12px] px-[10px]">
                        <p className="font-medium text-text-primary">{tx.memberName}</p>
                        <p className="font-mono text-[11px] text-text-muted">{tx.memberCode}</p>
                      </td>
                      <td className="py-[12px] px-[10px] text-text-secondary">
                        {tx.itemDescription}
                      </td>
                      <td className="py-[12px] px-[10px] text-right font-display text-[16px] font-bold text-emerald-400">
                        {formatVnd(tx.amountVnd)}
                      </td>
                      <td className="py-[12px] pl-[10px] text-right">
                        {tx.invoiceId ? (
                          <Button
                            type="button"
                            variant="secondary"
                            isLoading={downloadingId === tx.invoiceId}
                            loadingText="Đang tải..."
                            onClick={() => {
                              void handleDownloadInvoice(tx.invoiceId!, tx.invoiceCode)
                            }}
                          >
                            In PDF
                          </Button>
                        ) : (
                          <span className="text-[12px] text-text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
