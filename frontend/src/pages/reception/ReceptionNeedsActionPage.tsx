import { useCallback, useEffect, useState } from 'react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getNeedsActionQueueApi,
  recordRefundApi,
  resolveNeedsActionApi,
} from '@/features/payments/api/receptionBillingApi'
import type {
  NeedsActionItemDto,
  NeedsActionItemType,
} from '@/features/payments/types/receptionBilling.types'
import { useToast } from '@/hooks/useToast'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { formatVnd, parseVndInput } from '@/utils/currency'

export interface ReceptionNeedsActionPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const TYPE_FILTERS: Array<{ id: NeedsActionItemType | ''; label: string }> = [
  { id: '', label: 'Tất cả' },
  { id: 'NEEDS_ACTION', label: 'Lệch tiền / Hết chỗ' },
  { id: 'DUPLICATE', label: 'Trả trùng' },
  { id: 'PENDING_REFUND', label: 'Chờ hoàn tiền' },
]

function getTypeMeta(type: NeedsActionItemType): {
  tone: 'danger' | 'warning' | 'orange'
  label: string
} {
  switch (type) {
    case 'DUPLICATE':
      return { tone: 'warning', label: 'Thanh toán trùng' }
    case 'PENDING_REFUND':
      return { tone: 'orange', label: 'Chờ hoàn tiền' }
    default:
      return { tone: 'danger', label: 'Lệch tiền / Hết chỗ' }
  }
}

/**
 * Screen: R08 · Hàng đợi Cần xử lý (UC37, FR-3.6)
 * Supports ACCEPT, TRANSFER_CLASS, and Record Refund (POST /api/refunds with referenceCode).
 * AC: Resolved items disappear immediately from the queue.
 */
export function ReceptionNeedsActionPage({
  onNavigate,
  onLoggedOut,
}: ReceptionNeedsActionPageProps) {
  const { showToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()
  const canResolvePayment = hasPermission('payment.resolve')
  const canRecordRefund = hasPermission('refund.record')
  const [typeFilter, setTypeFilter] = useState<NeedsActionItemType | ''>('')
  const [items, setItems] = useState<NeedsActionItemDto[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [processingId, setProcessingId] = useState<number | null>(null)

  // Transfer Class Modal state
  const [transferTarget, setTransferTarget] = useState<NeedsActionItemDto | null>(null)
  const [selectedTargetClassId, setSelectedTargetClassId] = useState('')
  const [transferNote, setTransferNote] = useState('')

  // Record Refund Modal state
  const [refundTarget, setRefundTarget] = useState<NeedsActionItemDto | null>(null)
  const [transferDate, setTransferDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }))
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReferenceCode, setRefundReferenceCode] = useState('')
  const [refundReason, setRefundReason] = useState('')

  const loadQueue = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getNeedsActionQueueApi(
          { type: typeFilter || undefined, page: 1, pageSize: 50 },
          signal,
        )
        if (!signal?.aborted) {
          setItems(res.items ?? [])
          setTotalCount(res.totalCount ?? 0)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải hàng đợi cần xử lý.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [typeFilter],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadQueue(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadQueue])

  const removeFromQueueLocally = (removed: NeedsActionItemDto) => {
    setItems((prev) => prev.filter((item) => item.id !== removed.id || item.type !== removed.type))
    setTotalCount((c) => Math.max(0, c - 1))
  }

  const handleAccept = async (item: NeedsActionItemDto) => {
    setProcessingId(item.id)
    setErrorMsg(null)
    try {
      await resolveNeedsActionApi(item.id, { action: 'ACCEPT' })
      removeFromQueueLocally(item)
      showToast({
        variant: 'success',
        title: `Đã chấp nhận đơn ${item.referenceCode}`,
        description: 'Mục ngoại lệ đã được xử lý và gỡ khỏi hàng đợi cần xử lý.',
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chấp nhận mục này.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleConfirmTransfer = async () => {
    if (!transferTarget) return
    const targetClassNum = Number(selectedTargetClassId)
    if (!targetClassNum) {
      setErrorMsg('Vui lòng chọn lớp đích còn chỗ để chuyển.')
      return
    }
    setProcessingId(transferTarget.id)
    setErrorMsg(null)
    try {
      await resolveNeedsActionApi(transferTarget.id, {
        action: 'TRANSFER_CLASS',
        targetClassId: targetClassNum,
        note: transferNote.trim() || undefined,
      })
      removeFromQueueLocally(transferTarget)
      showToast({
        variant: 'success',
        title: `Đã chuyển lớp cho ${transferTarget.referenceCode}`,
        description: 'Mục ngoại lệ đã được xử lý và gỡ khỏi hàng đợi cần xử lý.',
      })
      setTransferTarget(null)
      setSelectedTargetClassId('')
      setTransferNote('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chuyển lớp lúc này.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleConfirmRefund = async () => {
    if (!refundTarget) return
    const parsedRefund = parseVndInput(refundAmount)
    const amountNum = Number.isNaN(parsedRefund) ? 0 : parsedRefund
    if (amountNum <= 0) {
      setErrorMsg('Số tiền hoàn phải lớn hơn 0.')
      return
    }
    if (!refundReferenceCode.trim()) {
      setErrorMsg('Vui lòng nhập mã tham chiếu giao dịch hoàn tiền (bắt buộc).')
      return
    }
    if (!refundReason.trim()) {
      setErrorMsg('Vui lòng nhập lý do hoàn tiền.')
      return
    }
    setProcessingId(refundTarget.id)
    setErrorMsg(null)
    try {
      await recordRefundApi(
        {
          transferDate,
          sourceType: refundTarget.sourceType,
          sourceId: refundTarget.sourceId,
          amount: amountNum,
          referenceCode: refundReferenceCode.trim(),
          reason: refundReason.trim(),
        },
      )
      removeFromQueueLocally(refundTarget)
      showToast({
        variant: 'success',
        title: `Đã ghi nhận hoàn tiền ${formatVnd(amountNum)}`,
        description: `Mã tham chiếu ${refundReferenceCode.trim()} đã lưu vào nhật ký và gỡ khỏi hàng đợi cần xử lý.`,
      })
      setRefundTarget(null)
      setRefundAmount('')
      setRefundReferenceCode('')
      setRefundReason('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể ghi nhận hoàn tiền lúc này.')
    } finally {
      setProcessingId(null)
    }
  }

  return (
    <ReceptionPortalLayout
      activeNav="needs-action"
      badgeText="HÀNG ĐỢI CẦN XỬ LÝ NGOẠI LỆ & HOÀN TIỀN"
      title="Hàng đợi Cần xử lý"
      subtitle="Xử lý đơn lệch tiền / quá hạn / hết chỗ, giao dịch chuyển khoản trùng và các yêu cầu chờ hoàn tiền ngoài hệ thống. Xử lý xong mục sẽ tự biến khỏi hàng đợi."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        {/* Type Filter Chips */}
        <section className="flex flex-wrap items-center justify-between gap-[12px] rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
          <div className="flex flex-wrap items-center gap-[8px]">
            {TYPE_FILTERS.map((chip) => {
              const active = typeFilter === chip.id
              return (
                <button
                  key={chip.id || 'all'}
                  type="button"
                  onClick={() => setTypeFilter(chip.id)}
                  className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase transition-colors ${
                    active
                      ? 'bg-brand-orange text-white'
                      : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
          <span className="font-sans text-[13px] text-text-muted">
            Còn <strong className="text-brand-orange">{totalCount}</strong> mục chờ xử lý
          </span>
        </section>

        {errorMsg && <InlineBanner variant="error" title="Không thể xử lý" description={errorMsg} />}

        {/* Queue List */}
        {isLoading ? (
          <div className="rounded-[8px] border border-border-default bg-bg-surface p-[28px] text-center font-sans text-[14px] text-text-muted">
            Đang tải hàng đợi cần xử lý...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-[8px] border border-border-default bg-bg-surface p-[32px] text-center">
            <p className="font-display text-[20px] font-bold uppercase text-emerald-400">
              Hàng đợi sạch — Không còn mục nào chờ xử lý
            </p>
            <p className="mt-[6px] font-sans text-[13px] text-text-muted">
              Tất cả các trường hợp ngoại lệ thanh toán và hoàn tiền trong bộ lọc đã được giải quyết.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-[14px]">
            {items.map((item) => {
              const meta = getTypeMeta(item.type)
              const isBusy = processingId === item.id
              return (
                <article
                  key={`${item.sourceType}-${item.id}`}
                  className="flex flex-col gap-[14px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-[12px]">
                    <div className="flex flex-col gap-[6px]">
                      <div className="flex flex-wrap items-center gap-[10px]">
                        <StatusDot tone={meta.tone} label={meta.label} />
                        <span className="font-mono text-[13px] font-semibold text-brand-orange">
                          {item.referenceCode}
                        </span>
                      </div>
                      <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                        {item.targetName}
                      </h2>
                      <p className="font-sans text-[13px] text-text-secondary">
                        Học viên: <strong className="text-text-primary">{item.memberName}</strong> (
                        {item.memberCode}) · Phải thu:{' '}
                        <strong className="text-text-primary">
                          {item.expectedAmount === null ? '—' : formatVnd(item.expectedAmount)}
                        </strong>{' '}
                        · Đã nhận:{' '}
                        <strong className="text-emerald-400">
                          {formatVnd(item.receivedAmount)}
                        </strong>
                      </p>
                      <p className="font-sans text-[13px] text-amber-300">{item.reason}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-[8px]">
                      {item.type === 'NEEDS_ACTION' && canResolvePayment && (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={isBusy}
                            isLoading={isBusy}
                            loadingText="Đang xử lý..."
                            onClick={() => {
                              void handleAccept(item)
                            }}
                          >
                            Chấp nhận đơn
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => {
                              setTransferTarget(item)
                              setSelectedTargetClassId(
                                String(item.availableTargetClasses?.[0]?.id ?? ''),
                              )
                              setTransferNote('')
                              setErrorMsg(null)
                            }}
                          >
                            Chuyển lớp
                          </Button>
                        </>
                      )}
                      {canRecordRefund && (
                        <Button
                          type="button"
                          variant="primary"
                          disabled={isBusy}
                          onClick={() => {
                            setRefundTarget(item)
                            setRefundAmount(String(item.receivedAmount))
                            setRefundReferenceCode('')
                            setRefundReason(item.reason)
                            setErrorMsg(null)
                          }}
                        >
                          Ghi nhận đã hoàn tiền
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* Transfer Class Modal */}
        {transferTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-[16px]"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex w-full max-w-[520px] flex-col gap-[16px] rounded-[8px] border border-border-strong bg-bg-surface p-[24px]">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
                  CHUYỂN LỚP CHO ĐƠN NGOẠI LỆ ({transferTarget.referenceCode})
                </p>
                <h2 className="mt-[4px] font-display text-[20px] font-bold uppercase text-text-primary">
                  Chọn lớp đích còn chỗ
                </h2>
              </div>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
                  Lớp đích *
                </span>
                {transferTarget.availableTargetClasses &&
                transferTarget.availableTargetClasses.length > 0 ? (
                  <select
                    value={selectedTargetClassId}
                    onChange={(e) => setSelectedTargetClassId(e.target.value)}
                    className="h-[40px] rounded-[6px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  >
                    {transferTarget.availableTargetClasses.map((cls) => (
                      <option key={cls.id} value={String(cls.id)}>
                        {cls.name} (còn {cls.seatsLeft} chỗ)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    placeholder="Nhập mã lớp đích (classId)..."
                    value={selectedTargetClassId}
                    onChange={(e) => setSelectedTargetClassId(e.target.value)}
                    className="h-[40px] rounded-[6px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                )}
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
                  Ghi chú xử lý (tùy chọn)
                </span>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Khách đồng ý chuyển sang lớp khác..."
                  className="h-[40px] rounded-[6px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setTransferTarget(null)}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={processingId === transferTarget.id}
                  loadingText="Đang chuyển lớp..."
                  onClick={() => {
                    void handleConfirmTransfer()
                  }}
                >
                  XÁC NHẬN CHUYỂN LỚP
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Record Refund Modal (POST /api/refunds) */}
        {refundTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-[16px]"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex w-full max-w-[540px] flex-col gap-[16px] rounded-[8px] border border-border-strong bg-bg-surface p-[24px]">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
                  GHI NHẬN HOÀN TIỀN NGOÀI HỆ THỐNG
                </p>
                <h2 className="mt-[4px] font-display text-[20px] font-bold uppercase text-text-primary">
                  {refundTarget.referenceCode} · {refundTarget.memberName}
                </h2>
              </div>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
                  Số tiền đã hoàn (VND) *
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={refundAmount}
                  readOnly
                  className="h-[40px] rounded-[6px] border border-border-strong bg-bg-elevated px-[12px] font-mono text-[15px] font-bold text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
                  Ngày chuyển tiền hoàn *
                </span>
                <input
                  type="date"
                  required
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="h-[40px] rounded-[6px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary scheme-dark focus:border-brand-orange focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
                  Mã tham chiếu giao dịch hoàn tiền *
                </span>
                <input
                  type="text"
                  value={refundReferenceCode}
                  onChange={(e) => setRefundReferenceCode(e.target.value)}
                  placeholder="VD: FT263370918273 hoặc PHIEUCHI012"
                  className="h-[40px] rounded-[6px] border border-border-strong bg-bg-elevated px-[12px] font-mono text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
                  Lý do hoàn tiền *
                </span>
                <textarea
                  rows={2}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="rounded-[6px] border border-border-strong bg-bg-elevated p-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button type="button" variant="secondary" onClick={() => setRefundTarget(null)}>
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={processingId === refundTarget.id}
                  loadingText="Đang ghi nhận..."
                  onClick={() => {
                    void handleConfirmRefund()
                  }}
                >
                  XÁC NHẬN ĐÃ HOÀN TIỀN
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ReceptionPortalLayout>
  )
}
