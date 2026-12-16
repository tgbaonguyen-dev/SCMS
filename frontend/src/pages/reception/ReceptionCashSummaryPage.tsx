import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useState } from 'react'
import { Loader2, Printer } from 'lucide-react'
import { motion } from 'motion/react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { AnimatedNumber, AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { KpiGridSkeleton, TableCardSkeleton } from '@/components/ui/Skeleton'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  downloadReceptionInvoicePdfApi,
  getReceptionCashSummaryApi,
} from '@/features/payments/api/receptionBillingApi'
import type {
  ReceptionCashSummaryDto,
  ReceptionCashTransactionDto,
} from '@/features/payments/types/receptionBilling.types'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { formatVnd } from '@/utils/currency'
import { saveBlobAsFile } from '@/utils/download'
import { formatDateVn, formatTimeVn, todayIso } from '@/utils/date'
import { DatePicker } from '@/components/ui/DatePicker'

export interface ReceptionCashSummaryPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

/**
 * Screen: R11 · Chốt quỹ tiền mặt Lễ tân tự thu trong ngày (UC39 Alt 1)
 * Wired to GET /api/reports/cash-summary/me?date=
 */
export function ReceptionCashSummaryPage({
  onNavigate,
  onLoggedOut,
}: ReceptionCashSummaryPageProps) {
  const { session } = useAuth()
  const { showToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()
  // The invoice endpoint enforces receipt.print on the server too; this only hides the action.
  const canPrintReceipt = hasPermission('receipt.print')
  const date = todayIso()
  const [summary, setSummary] = useState<ReceptionCashSummaryDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadSummary = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getReceptionCashSummaryApi(signal)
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
    [],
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

  const handleDownloadInvoice = async (tx: ReceptionCashTransactionDto) => {
    if (!canPrintReceipt || tx.invoiceId === null || downloadingId !== null) return
    setDownloadingId(tx.paymentId)
    try {
      const file = await downloadReceptionInvoicePdfApi(tx.invoiceId)
      const filename = file.filename ?? `${tx.invoiceCode ?? `BN-${tx.invoiceId}`}.pdf`
      saveBlobAsFile(file.blob, filename)
      showToast({
        variant: 'success',
        title: 'Đã tải biên nhận PDF',
        description: `Tệp ${filename} đã sẵn sàng in.`,
      })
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
    <ReceptionPortalLayout
      activeNav="cash-summary"
      title="Chốt Quỹ Ngày"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <div className="flex flex-wrap items-end gap-[10px]">
          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span className="whitespace-nowrap">Ngày chốt quỹ</span>
            <DatePicker
              value={summary?.date ?? date}
              readOnly
              className="h-[38px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
            />
          </label>
          <Button type="button" variant="primary" className="whitespace-nowrap" onClick={() => window.print()}>
            In bảng kê chốt quỹ
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-[20px]">
        {errorMsg && (
          <InlineBanner variant="error" title="Không tải được chốt quỹ" description={errorMsg} />
        )}

        {isLoading && !summary ? (
          <>
            <KpiGridSkeleton count={3} />
            <section className="flex flex-col gap-[14px]">
              <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
                Chi tiết giao dịch tiền mặt trong ngày
              </h2>
              <TableCardSkeleton columns={5} rows={4} label="Đang tải dữ liệu chốt quỹ..." />
            </section>
          </>
        ) : (
          <>
            {/* Unified Hairline Telemetry Strip */}
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24 }}
              className="grid grid-cols-1 divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md sm:grid-cols-3 sm:divide-x sm:divide-y-0"
            >
              <div className="flex flex-col justify-between p-5">
                <p className="font-sans text-[12px] font-medium text-text-muted">
                  Nhân viên thu
                </p>
                <p className="mt-2 font-display text-[22px] font-bold tracking-[-0.01em] text-text-primary">
                  {summary?.collectorName || session?.user.fullName || 'Lễ tân'}
                </p>
                <p className="mt-1 whitespace-nowrap font-mono text-[12px] tabular-nums text-text-secondary">
                  {formatDateVn(date)}
                </p>
              </div>

              <div className="flex flex-col justify-between p-5">
                <p className="font-sans text-[12px] font-medium text-text-muted">
                  Số giao dịch tiền mặt
                </p>
                <p className="mt-2 whitespace-nowrap font-display text-[30px] font-bold tabular-nums leading-none text-text-primary">
                  {summary ? <AnimatedNumber value={summary.transactionCount} /> : '—'}
                </p>
                <p className="mt-1 font-sans text-[12px] text-text-muted">
                  Biên nhận thu tiền mặt trong ca
                </p>
              </div>

              <div className="flex flex-col justify-between p-5">
                <p className="font-sans text-[12px] font-medium text-brand-orange">
                  Tổng tiền mặt phải bàn giao
                </p>
                <p className="mt-2 whitespace-nowrap font-display text-[30px] font-bold tabular-nums leading-none text-emerald-400">
                  {summary ? <AnimatedVnd value={summary.totalCashVnd} /> : '—'}
                </p>
                <p className="mt-1 font-sans text-[12px] text-text-muted">
                  Đối chiếu trực tiếp cuối ngày
                </p>
              </div>
            </motion.section>

            {/* Transactions Table */}
            <section className="flex flex-col gap-[14px]">
              <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
                Chi tiết giao dịch tiền mặt trong ngày
              </h2>

              {isLoading ? (
                <TableCardSkeleton columns={5} rows={4} label="Đang tải dữ liệu chốt quỹ..." />
              ) : (
                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md">
                  {!summary || summary.transactions.length === 0 ? (
                    <p className="px-4 py-[24px] text-center font-sans text-[14px] text-text-muted">
                      Chưa ghi nhận giao dịch tiền mặt nào trong ngày {formatDateVn(date)}.
                    </p>
                  ) : (
                    <PaginatedRows rows={summary.transactions}>
                      {(pageRows) => (
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-left font-sans text-[13px]">
                            <thead className="border-b border-white/[0.08] bg-[#121318]/90 text-[12px] font-medium text-text-muted">
                              <tr>
                                <th className="whitespace-nowrap px-4 py-3 font-medium">Giờ thu</th>
                                <th className="whitespace-nowrap px-4 py-3 font-medium">Mã đơn / Biên nhận</th>
                                <th className="whitespace-nowrap px-4 py-3 font-medium">Học viên</th>
                                <th className="whitespace-nowrap px-4 py-3 font-medium">Nội dung</th>
                                <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Số tiền mặt</th>
                                <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Biên nhận</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05]">
                              {pageRows.map((tx) => (
                                <tr
                                  key={tx.paymentId}
                                  data-testid="cash-summary-row"
                                  className="transition-colors hover:bg-white/[0.03]"
                                >
                                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-text-secondary">
                                    {formatTimeVn(tx.paidAt)}
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3">
                                    <p className="font-mono font-semibold text-brand-orange">{tx.orderCode}</p>
                                    {tx.invoiceCode && (
                                      <p className="font-mono text-[11px] text-text-muted" data-testid="cash-invoice-code">
                                        {tx.invoiceCode}
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-4 py-3">
                                    <p className="whitespace-nowrap font-medium text-text-primary">
                                      {tx.memberName ?? '—'}
                                    </p>
                                    {tx.memberCode && (
                                      <p className="whitespace-nowrap font-mono text-[11px] text-text-muted">
                                        {tx.memberCode}
                                      </p>
                                    )}
                                  </td>
                                  <td className="min-w-[200px] px-4 py-3 text-text-secondary">
                                    <p>{tx.itemDescription ?? '—'}</p>
                                    {tx.paymentNote && (
                                      <p className="mt-0.5 text-[11px] text-text-muted">
                                        Ghi chú: {tx.paymentNote}
                                      </p>
                                    )}
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3 text-right font-display text-[16px] font-bold tabular-nums text-emerald-400">
                                    {formatVnd(tx.amountVnd)}
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3 text-right">
                                    {tx.invoiceId === null ? (
                                      <span className="text-[12px] text-text-muted" data-testid="cash-no-invoice">
                                        Chưa có biên nhận
                                      </span>
                                    ) : !canPrintReceipt ? (
                                      <span className="text-[12px] text-text-muted" data-testid="cash-print-denied">
                                        Không có quyền in
                                      </span>
                                    ) : (
                                      <TableActionGroup>
                                        <TableIconAction
                                          label="In PDF"
                                          aria-label={`In PDF biên nhận ${tx.invoiceCode ?? tx.orderCode}`}
                                          disabled={downloadingId !== null}
                                          icon={
                                            downloadingId === tx.paymentId ? (
                                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                            ) : (
                                              <Printer className="h-4 w-4" aria-hidden="true" />
                                            )
                                          }
                                          onClick={() => {
                                            void handleDownloadInvoice(tx)
                                          }}
                                        />
                                      </TableActionGroup>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </PaginatedRows>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </ReceptionPortalLayout>
  )
}
