import { filterPanel, filterTabs, filterTab } from '@/components/ui/PortalFilters'
import { BillingFilters } from '@/features/payments/components/BillingFilters'
import {
  ManagementPagination,
  ManagementTable,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Banknote } from 'lucide-react'
import { motion } from 'motion/react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { TableBodySkeleton } from '@/components/ui/Skeleton'
import { RefundHistoryPanel } from '@/features/payments/components/RefundHistoryPanel'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getNeedsActionQueueApi,
  recordRefundApi,
} from '@/features/payments/api/receptionBillingApi'
import type {
  NeedsActionItemDto,
  NeedsActionItemType,
  NeedsActionSortField,
} from '@/features/payments/types/receptionBilling.types'
import { useToast } from '@/hooks/useToast'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { formatVnd, parseVndInput } from '@/utils/currency'
import { DatePicker } from '@/components/ui/DatePicker'
import { Select } from '@/components/ui/Select'
import { todayIsoVn } from '@/utils/date'

export interface ReceptionNeedsActionPageProps {
  isReception: boolean
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const TYPE_FILTERS: Array<{ id: NeedsActionItemType | ''; label: string }> = [
  { id: '', label: 'Tất cả' },
  { id: 'NEEDS_ACTION', label: 'Lệch tiền / Hết chỗ' },
  { id: 'DUPLICATE', label: 'Trả trùng' },
  { id: 'PENDING_REFUND', label: 'Chờ hoàn tiền' },
]

type NeedsActionSortKey =
  | 'createdAt_desc'
  | 'createdAt_asc'
  | 'receivedAmount_desc'
  | 'receivedAmount_asc'
  | 'expectedAmount_desc'
  | 'orderCode_asc'
  | 'memberName_asc'

const NEEDS_ACTION_SORT_OPTIONS: readonly { key: NeedsActionSortKey; label: string }[] = [
  { key: 'createdAt_desc', label: 'Phát sinh: Mới nhất' },
  { key: 'createdAt_asc', label: 'Phát sinh: Cũ nhất' },
  { key: 'receivedAmount_desc', label: 'Đã nhận: Cao → Thấp' },
  { key: 'receivedAmount_asc', label: 'Đã nhận: Thấp → Cao' },
  { key: 'expectedAmount_desc', label: 'Phải thu: Cao → Thấp' },
  { key: 'orderCode_asc', label: 'Mã đơn: A → Z' },
  { key: 'memberName_asc', label: 'Học viên: A → Z' },
]

function resolveSortParams(key: NeedsActionSortKey): {
  sortBy?: NeedsActionSortField
  sortDir?: 'asc' | 'desc'
} {
  switch (key) {
    case 'createdAt_asc':
      return { sortBy: 'createdAt', sortDir: 'asc' }
    case 'receivedAmount_desc':
      return { sortBy: 'receivedAmount', sortDir: 'desc' }
    case 'receivedAmount_asc':
      return { sortBy: 'receivedAmount', sortDir: 'asc' }
    case 'expectedAmount_desc':
      return { sortBy: 'expectedAmount', sortDir: 'desc' }
    case 'orderCode_asc':
      return { sortBy: 'orderCode', sortDir: 'asc' }
    case 'memberName_asc':
      return { sortBy: 'memberName', sortDir: 'asc' }
    case 'createdAt_desc':
    default:
      return {}
  }
}

function getTypeLabel(type: NeedsActionItemType): string {
  switch (type) {
    case 'DUPLICATE':
      return 'Thanh toán trùng'
    case 'PENDING_REFUND':
      return 'Chờ hoàn tiền'
    default:
      return 'Lệch tiền / Hết chỗ'
  }
}

const NEEDS_ACTION_REASON_LABELS: Record<string, string> = {
  AMOUNT_MISMATCH: 'Số tiền chuyển khoản không khớp với giá trị đơn hàng.',
  LATE_FULL: 'Tiền chuyển khoản về trễ khi lớp học đã đủ sĩ số.',
  CANCELLED_ORDER: 'Tiền chuyển khoản về sau khi đơn hàng đã bị hủy.',
  DUPLICATE_PAYMENT: 'Phát hiện giao dịch thanh toán trùng lặp cho cùng một đơn hàng.',
  // The queue tells the two refund causes apart: the center cancelled the class, or the member cancelled in time.
  CLASS_CANCELLED: 'Trung tâm hủy lớp, đang chờ hoàn tiền cho học viên.',
  // Neutral on purpose: the backend returns this code both when the member cancels and when staff cancel on the member's behalf.
  MEMBER_CANCELLED: 'Đăng ký lớp đã được hủy và đang chờ hoàn tiền.',
  AWAITING_REFUND: 'Học viên yêu cầu hoàn tiền cho lớp đã hủy.',
}

function formatNeedsActionReason(reason: string): string {
  return NEEDS_ACTION_REASON_LABELS[reason.trim().toUpperCase()] ?? reason
}

/** Default note of the refund dialog: the Vietnamese cause, or empty for a code the screen does not know (never a raw code). */
function refundNoteFor(reason: string): string {
  return NEEDS_ACTION_REASON_LABELS[reason.trim().toUpperCase()] ?? ''
}

/**
 * Screen: R08 · Đối soát (UC37, FR-3.6)
 * Staff record an external refund with its bank reference.
 * AC: Resolved items disappear immediately from the queue.
 */
export function ReceptionNeedsActionPage({
  isReception,
  onNavigate,
  onLoggedOut,
}: ReceptionNeedsActionPageProps) {
  const { showToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()
  const canRecordRefund = hasPermission('refund.record')
  const [detail, setDetail] = useState<NeedsActionItemDto | null>(null)
  const [items, setItems] = useState<NeedsActionItemDto[]>([])
  const codeLabel = items.some(item => item.referenceCode.startsWith('Đăng ký #')) ? 'Mã đơn / đăng ký' : 'Mã đơn'
  const queueHeaders = [
    ...(isReception ? [codeLabel] : ['Mã đơn', 'Loại', 'Nội dung']), 'Học viên',
    'Phải thu', 'Đã nhận', 'Chênh lệch', 'Lý do', ...(canRecordRefund ? ['Thao tác'] : []),
  ]
  const [page, setPage] = useState(1)
  const [queueRevision, setQueueRevision] = useState(0)
  const [typeFilter, setTypeFilter] = useState<NeedsActionItemType | ''>('')
  const [draftKeyword, setDraftKeyword] = useState('')
  const [appliedKeyword, setAppliedKeyword] = useState('')
  const [sortKey, setSortKey] = useState<NeedsActionSortKey>('createdAt_desc')
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [processingId, setProcessingId] = useState<number | null>(null)
  // Bumped after a refund is recorded so the refund history reloads from the server.
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)

  // Record Refund Modal state
  const [refundTarget, setRefundTarget] = useState<NeedsActionItemDto | null>(null)
  const [transferDate, setTransferDate] = useState(() => todayIsoVn())
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReferenceCode, setRefundReferenceCode] = useState('')
  const [refundReason, setRefundReason] = useState('')

  const loadQueue = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const { sortBy, sortDir } = resolveSortParams(sortKey)
        const res = await getNeedsActionQueueApi(
          {
            type: typeFilter || undefined,
            keyword: appliedKeyword || undefined,
            sortBy,
            sortDir,
            page,
            pageSize: MANAGEMENT_PAGE_SIZE,
          },
          signal,
        )
        if (!signal?.aborted) {
          setItems(res.items ?? [])
          setTotalCount(res.totalCount ?? 0)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải hàng đợi đối soát.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [typeFilter, appliedKeyword, sortKey, page],
  )

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault()
    setPage(1)
    setAppliedKeyword(draftKeyword.trim())
  }

  const hasActiveFilters = Boolean(typeFilter || draftKeyword || appliedKeyword || sortKey !== 'createdAt_desc')

  const handleResetFilters = () => {
    setTypeFilter('')
    setDraftKeyword('')
    setAppliedKeyword('')
    setSortKey('createdAt_desc')
    setPage(1)
  }

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadQueue(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadQueue, queueRevision])

  const removeFromQueueLocally = (removed: NeedsActionItemDto) => {
    setItems((prev) => prev.filter((item) => item.id !== removed.id || item.type !== removed.type))
    setTotalCount((c) => Math.max(0, c - 1))
    if (items.length === 1 && page > 1) setPage(page - 1)
    else if (totalCount > page * MANAGEMENT_PAGE_SIZE) setQueueRevision(value => value + 1)
  }

  const handleConfirmRefund = async () => {
    if (!refundTarget) return
    if (!transferDate || transferDate > todayIsoVn()) {
      setErrorMsg('Chọn ngày hoàn hợp lệ, không sau hôm nay.')
      return
    }
    if (refundTarget.earliestRefundDate && transferDate < refundTarget.earliestRefundDate) {
      setErrorMsg('Ngày hoàn không được trước ngày nhận tiền.')
      return
    }
    const parsedRefund = parseVndInput(refundAmount)
    const amountNum = Number.isNaN(parsedRefund) ? 0 : parsedRefund
    if (amountNum <= 0) {
      setErrorMsg('Số tiền hoàn phải lớn hơn 0.')
      return
    }
    if (!/^[\p{L}\p{Nd}]{1,50}$/u.test(refundReferenceCode.trim())) {
      setErrorMsg('Mã tham chiếu phải gồm 1–50 chữ cái hoặc chữ số.')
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
      setHistoryRefreshKey((key) => key + 1)
      showToast({
        variant: 'success',
        title: `Đã ghi nhận hoàn tiền ${formatVnd(amountNum)}`,
        description: `Mã tham chiếu ${refundReferenceCode.trim()} đã lưu vào nhật ký và gỡ khỏi hàng đợi đối soát.`,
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
      title="Đối soát"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        {/* Type Filter Chips, Search & Sort */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className={filterPanel}
        >
          <section className="flex flex-wrap items-center justify-between gap-[12px]">
            <div className={filterTabs}>
              {TYPE_FILTERS.map((chip) => {
                const active = typeFilter === chip.id
                return (
                  <button
                    key={chip.id || 'all'}
                    aria-pressed={active}
                    type="button"
                    onClick={() => { setTypeFilter(chip.id); setPage(1) }}
                    className={filterTab}
                  >
                    {chip.label}
                  </button>
                )
              })}
            </div>
            <span className="whitespace-nowrap font-sans text-[13px] tabular-nums text-text-muted">
              Còn <strong className="text-brand-orange"><AnimatedNumber value={totalCount} /></strong> mục chờ đối soát
            </span>
          </section>

          <BillingFilters
            label="Tìm mục đối soát"
            placeholder="Mã đơn, học viên, email, SĐT, lý do"
            maxLength={100}
            keyword={draftKeyword}
            onChange={setDraftKeyword}
            onSubmit={handleSearchSubmit}
            hasFilters={hasActiveFilters}
            onReset={handleResetFilters}
          >
            <label className="grid gap-1.5 text-xs text-text-secondary">
              Sắp xếp
              <Select
                aria-label="Sắp xếp hàng đợi đối soát"
                value={sortKey}
                onChange={(e) => {
                  setSortKey(e.target.value as NeedsActionSortKey)
                  setPage(1)
                }}
                className={`${managementControl} min-w-[200px]`}
              >
                {NEEDS_ACTION_SORT_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>
          </BillingFilters>
        </motion.div>

        {errorMsg && !refundTarget && <InlineBanner variant="error" title="Không thể xử lý" description={errorMsg} />}

        {/* Queue Table */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.04 }}
        >
          <ManagementTable
            label="Hàng đợi đối soát"
            headers={queueHeaders}
            tableClassName="pin-code" numericHeaders={['Phải thu', 'Đã nhận', 'Chênh lệch']}
            busy={isLoading}
            footer={
              !isLoading && totalCount > 0 ? (
                <nav aria-label="Phân trang hàng đợi đối soát">
                  <ManagementPagination page={page} totalCount={totalCount} onPage={setPage} />
                </nav>
              ) : undefined
            }
          >
            {isLoading ? (
              <TableBodySkeleton columns={queueHeaders.length} rows={4} />
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={queueHeaders.length} className="px-5 py-10 text-center">
                  <p className="text-text-muted">Không có mục nào phù hợp với bộ lọc.</p>
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const isBusy = processingId === item.id
                return (
                  <tr
                    key={`${item.sourceType}-${item.id}`}
                    data-testid={`review-${item.sourceType}-${item.referenceCode}`}
                    className={managementRow}
                  >
                    <th scope="row" className={`${managementCell} whitespace-nowrap font-semibold tabular-nums text-text-primary`}>
                      {isReception ? (
                        <button type="button" className="cursor-pointer"
                          onClick={() => setDetail(item)}>
                          {item.referenceCode}
                        </button>
                      ) : item.referenceCode}
                    </th>
                    {!isReception && (
                      <>
                        <td className={managementCell}>{getTypeLabel(item.type)}</td>
                        <td className={managementCell}>{item.targetName}</td>
                      </>
                    )}
                    <td className={`${managementCell} whitespace-nowrap text-text-primary`}>
                      {item.memberName}
                      {!isReception && <span className="block text-xs">{item.memberCode}</span>}
                    </td>
                    <td className={`${managementCell} whitespace-nowrap text-right font-medium tabular-nums text-text-primary`}>
                      {item.expectedAmount != null ? formatVnd(item.expectedAmount) : '—'}
                    </td>
                    <td className={`${managementCell} whitespace-nowrap text-right font-semibold tabular-nums text-text-primary`}>
                      {formatVnd(item.receivedAmount)}
                    </td>
                    <td className={`${managementCell} whitespace-nowrap text-right font-semibold tabular-nums text-text-primary`}>
                      {item.type === 'NEEDS_ACTION' &&
                        item.expectedAmount != null &&
                        item.expectedAmount !== item.receivedAmount ? (
                        <span>
                          {item.expectedAmount > item.receivedAmount ? 'Thiếu' : 'Thừa'}{' '}
                          {formatVnd(Math.abs(item.expectedAmount - item.receivedAmount))}
                        </span>
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                    <td className={`${managementCell} min-w-[200px] text-[13px] text-text-primary`}>
                      {formatNeedsActionReason(item.reason)}
                    </td>
                    {canRecordRefund && (
                      <td className={`${managementCell} whitespace-nowrap text-right`}>
                        <TableActionGroup>
                          <TableIconAction
                            label="Ghi nhận đã hoàn tiền"
                            aria-label="Ghi nhận đã hoàn tiền"
                            tone="accent"
                            disabled={isBusy}
                            icon={<Banknote className="h-4 w-4" aria-hidden="true" />}
                            onClick={() => {
                              setRefundTarget(item)
                              setRefundAmount(String(item.receivedAmount))
                              setRefundReferenceCode('')
                              setRefundReason(refundNoteFor(item.reason))
                              setErrorMsg(null)
                            }}
                          />
                        </TableActionGroup>
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </ManagementTable>
        </motion.div>

        {/* Recorded refunds: separate from the queue above, which only holds refunds still waiting to be recorded. */}
        {isReception && canRecordRefund && (
          <RefundHistoryPanel
            portal="reception"
            refreshKey={historyRefreshKey}
            description="Các khoản hoàn tiền đã được ghi nhận, khoản mới nhất ở trên cùng. Khoản đang chờ hoàn tiền nằm ở danh sách phía trên."
          />
        )}

        {/* Record Refund Modal (POST /api/refunds) */}
        {detail && (
          <ManagementDialog title={`Chi tiết đối soát · ${detail.referenceCode}`} compact onClose={() => setDetail(null)}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-3 text-[13px] leading-5">
              <dt className="text-text-muted">Học viên</dt><dd>{detail.memberName}</dd>
              <dt className="text-text-muted">Email</dt><dd className="wrap-anywhere">{detail.memberCode}</dd>
              <dt className="text-text-muted">Nội dung</dt><dd>{detail.targetName}</dd>
              <dt className="text-text-muted">Phân loại</dt><dd>{getTypeLabel(detail.type)}</dd>
              <dt className="text-text-muted">Lý do</dt><dd>{formatNeedsActionReason(detail.reason)}</dd>
            </dl>
          </ManagementDialog>
        )}
        {refundTarget && (
          <ManagementDialog
            title={`Ghi nhận hoàn tiền · ${refundTarget.referenceCode}`}
            compact
            onClose={() => {
              if (processingId !== refundTarget.id) setRefundTarget(null)
            }}
          >
            <div className="flex flex-col gap-[16px]">
              {errorMsg && <InlineBanner variant="error" title="Không thể xử lý" description={errorMsg} />}
              <p className="font-sans text-[13px] text-text-secondary">
                {refundTarget.targetName} · Học viên: <strong className="text-text-primary">{refundTarget.memberName}</strong> ({refundTarget.memberCode})
              </p>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Số tiền đã hoàn (₫) *
                </span>
                <input
                  type="text"
                  value={formatVnd(Number(refundAmount) || 0)}
                  readOnly
                  className="h-[40px] cursor-not-allowed rounded-lg border border-white/[0.08] bg-white/[0.03] px-[12px] font-sans text-[15px] font-bold tabular-nums text-emerald-400 focus:outline-none"
                />
                <span className="font-sans text-[11px] text-text-muted">
                  Tự động khớp đúng số tiền trung tâm đã ghi nhận thu từ học viên.
                </span>
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Ngày chuyển tiền hoàn *
                </span>
                <DatePicker
                  required
                  min={refundTarget.earliestRefundDate ?? undefined}
                  max={todayIsoVn()}
                  data-testid="refund-date" value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary scheme-dark focus:border-brand-orange focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Mã tham chiếu giao dịch hoàn tiền *
                </span>
                <input
                  type="text"
                  data-testid="refund-reference"
                  maxLength={50}
                  value={refundReferenceCode}
                  onChange={(e) => setRefundReferenceCode(e.target.value)}
                  placeholder="VD: FT263370918273 hoặc PHIEUCHI012"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] tabular-nums text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Lý do hoàn tiền (tùy chọn)
                </span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="rounded-lg border border-white/[0.09] bg-[#0b0d12] p-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={processingId === refundTarget.id}
                  onClick={() => setRefundTarget(null)}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  data-testid="refund-confirm"
                  isLoading={processingId === refundTarget.id}
                  loadingText="Đang ghi nhận..."
                  onClick={() => {
                    void handleConfirmRefund()
                  }}
                >
                  Xác nhận đã hoàn tiền
                </Button>
              </div>
            </div>
          </ManagementDialog>
        )}
      </div>
    </ReceptionPortalLayout>
  )
}
