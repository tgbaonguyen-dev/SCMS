import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRightLeft, Banknote, Check } from 'lucide-react'
import { motion } from 'motion/react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { ListRowsSkeleton } from '@/components/ui/Skeleton'
import { RefundHistoryPanel } from '@/features/payments/components/RefundHistoryPanel'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getNeedsActionQueueApi,
  findRecordedRefundApi,
  readOrderForReconciliationApi,
  recordRefundApi,
  resolveNeedsActionApi,
} from '@/features/payments/api/receptionBillingApi'
import type {
  NeedsActionItemDto,
  NeedsActionItemType,
  VerifiedOrder,
} from '@/features/payments/types/receptionBilling.types'
import { useAuth } from '@/hooks/useAuth'
import { useMutationLedger } from '@/hooks/useMutationLedger'
import { useToast } from '@/hooks/useToast'
import { classifyMutationFailure } from '@/lib/http/mutationFailure'
import {
  readMutationLedger,
  removeMutationLedger,
  writeMutationLedger,
  type LedgerEntry,
} from '@/lib/http/mutationLedger'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { formatVnd, parseVndInput } from '@/utils/currency'
import { todayIso } from '@/utils/date'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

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

// Reason codes written by the backend: PaymentService (AMOUNT_MISMATCH, CANCELLED_ORDER, LATE_NO_SEAT) and
// PaymentRepository.GetReviewItemsAsync (DUPLICATE, MEMBER_CANCELLED, CLASS_CANCELLED).
const NEEDS_ACTION_REASON_LABELS: Record<string, string> = {
  AMOUNT_MISMATCH: 'Số tiền chuyển khoản không khớp với giá trị đơn hàng.',
  LATE_NO_SEAT: 'Tiền chuyển khoản về trễ khi lớp học đã đủ sĩ số.',
  CANCELLED_ORDER: 'Tiền chuyển khoản về sau khi đơn hàng đã bị hủy.',
  DUPLICATE: 'Phát hiện giao dịch thanh toán trùng lặp cho cùng một đơn hàng.',
  // The queue tells the two refund causes apart: the center cancelled the class, or the member cancelled in time.
  CLASS_CANCELLED: 'Trung tâm hủy lớp — chờ hoàn tiền 100% hoặc chuyển lớp cho học viên.',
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

const itemKey = (item: Pick<NeedsActionItemDto, 'sourceType' | 'id'>) => `${item.sourceType}:${item.id}`

/** Mirrors the backend rule for RefundRequest.ReferenceCode: letters and digits only, at most 50 characters. */
const REFUND_REFERENCE_PATTERN = /^[\p{L}\p{N}]{1,50}$/u
const NOTE_MAX_LENGTH = 2000

const ACTION_LABEL: Record<string, string> = {
  ACCEPT: 'chấp nhận đơn',
  TRANSFER_CLASS: 'chuyển lớp',
  REFUND: 'ghi nhận hoàn tiền',
}

/** `in-flight` is a request this tab sent (or one a reload interrupted), `unknown` one whose answer was lost or unusable. */
const isFenced = (entry: LedgerEntry | undefined) => entry?.state === 'in-flight' || entry?.state === 'unknown'
const isAwaiting = (entry: LedgerEntry | undefined) => entry?.state === 'awaiting-difference'

const ORDER_TYPES: readonly string[] = ['MEMBERSHIP', 'CLASS', 'CLASS_DIFFERENCE']

/**
 * Is `order` (read back from the server) the source order of the operation in `entry`? The id and member are the ones the
 * operation was started with, the code is the one the queue showed, the type is the one the queue reported (or at least a
 * known order type), and a transfer can only ever apply to a class order. A status alone never settles anything.
 */
function isSourceOrder(order: VerifiedOrder, itemId: number, entry: LedgerEntry): boolean {
  const detail = entry.detail ?? {}
  if (order.id !== itemId || order.memberId !== Number(detail.memberId) || order.orderCode !== detail.orderCode) return false
  const expectedType = typeof detail.orderType === 'string' && detail.orderType ? detail.orderType : undefined
  if (expectedType ? order.orderType !== expectedType : !ORDER_TYPES.includes(order.orderType)) return false
  return entry.action !== 'TRANSFER_CLASS' || order.orderType === 'CLASS'
}

/**
 * Is `order` the difference order the transfer answer named? Its id, code, member, type and amount must be the ones that
 * were returned. The server exposes no field linking it to its source order, so that relationship is NOT verifiable;
 * identity of the order itself plus a source order that matches (checked by the caller) is the most the client can establish.
 */
function isDifferenceOrder(order: VerifiedOrder, entry: LedgerEntry): boolean {
  const detail = entry.detail ?? {}
  return (
    order.id === Number(detail.differenceOrderId) &&
    order.memberId === Number(detail.memberId) &&
    order.orderCode === detail.differenceOrderCode &&
    order.orderType === 'CLASS_DIFFERENCE' &&
    order.amount === Number(detail.differenceAmount)
  )
}

const formatLedgerTime = (at: number) =>
  new Date(at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

interface CheckNote {
  tone: 'info' | 'warning'
  text: string
}

/**
 * Shown on the card and inside the dialogs for an item whose write is fenced or waits for a difference payment. The
 * fence is only lifted by an authoritative read (the order is resolved, the refund is in the history, the difference
 * order expired); a read that finds nothing keeps it, because the server may still be committing.
 */
function UnresolvedNotice({
  entry,
  note,
  checking,
  onCheck,
}: {
  entry: LedgerEntry | undefined
  note: CheckNote | undefined
  checking: boolean
  onCheck: () => void
}) {
  if (!entry) return null
  const awaiting = isAwaiting(entry)
  const action = ACTION_LABEL[entry.action] ?? entry.action
  return (
    <div
      role="alert"
      data-testid={awaiting ? 'needs-action-awaiting-difference' : 'needs-action-unresolved'}
      className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 font-sans text-[12.5px] font-medium text-amber-200"
    >
      {awaiting ? (
        <p>
          Đã tạo đơn chênh lệch <span className="font-mono">{String(entry.detail?.differenceOrderCode ?? '')}</span> (
          {formatVnd(Number(entry.detail?.differenceAmount ?? 0))}). Mục {entry.label} chưa chuyển lớp xong: nó chỉ hoàn tất
          khi đơn chênh lệch được thanh toán. Trong lúc chờ, máy chủ từ chối chấp nhận, chuyển lớp lại và ghi nhận hoàn tiền
          cho mục này nên các nút đó bị khóa.
        </p>
      ) : (
        <>
          <p>
            Chưa biết thao tác {action} cho {entry.label} lúc {formatLedgerTime(entry.at)} đã được ghi nhận hay chưa.
            Hệ thống không tự gửi lại. Mục này bị khóa trên trình duyệt này, kể cả khi đóng hộp thoại, chuyển trang hoặc
            tải lại, và chỉ mở khi đọc được bằng chứng từ máy chủ.
          </p>
          <p className="font-normal">
            Việc không thấy thay đổi chưa chứng minh thao tác chưa xảy ra: máy chủ có thể còn đang xử lý. Nếu kiểm tra nhiều
            lần vẫn không rõ, báo quản lý hoặc bộ phận kỹ thuật kèm mã {entry.label}
            {entry.traceId ? `, mã vết ${entry.traceId}` : ''} và thời điểm trên để đối chiếu trực tiếp trên máy chủ. Khóa này
            chỉ nằm trong trình duyệt này; không có tác dụng với máy hoặc trình duyệt khác.
          </p>
        </>
      )}
      {note && <p className={note.tone === 'warning' ? 'text-amber-100' : 'text-text-secondary'}>{note.text}</p>}
      <div>
        <Button type="button" variant="secondary" isLoading={checking} loadingText="Đang kiểm tra…" onClick={onCheck}>
          Kiểm tra lại
        </Button>
      </div>
    </div>
  )
}

function DialogError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p
      role="alert"
      data-testid="needs-action-dialog-error"
      className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3.5 py-2.5 font-sans text-[12.5px] font-medium text-rose-300"
    >
      {message}
    </p>
  )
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

  const [processingKey, setProcessingKey] = useState<string | null>(null)
  // A ref closes the gap before the disabled state renders, so a double click cannot send two writes.
  const submitLock = useRef(false)
  // Errors of the open dialog only; the page banner stays for the queue itself and the one-click accept.
  const [dialogError, setDialogError] = useState<string | null>(null)
  // Writes whose outcome is not settled (and transfers waiting for a difference payment) are kept per staff account in
  // the browser, so closing a dialog, leaving the page or reloading does not lift the fence.
  const { session } = useAuth()
  const accountId = session?.user.id ?? 'anonymous'
  const ledger = useMutationLedger(accountId, 'needs-action')
  const [checkNotes, setCheckNotes] = useState<Record<string, CheckNote>>({})
  const [checkingKey, setCheckingKey] = useState<string | null>(null)
  const checkLock = useRef(false)
  // Each read of the queue gets a number; an answer that is no longer the latest is dropped.
  const queueGeneration = useRef(0)
  // Bumped after a refund is recorded so the refund history reloads from the server.
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)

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
      const generation = (queueGeneration.current += 1)
      try {
        const res = await getNeedsActionQueueApi(
          { type: typeFilter || undefined, page: 1, pageSize: 50 },
          signal,
        )
        if (!signal?.aborted && generation === queueGeneration.current) {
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
    setItems((prev) => prev.filter((item) => itemKey(item) !== itemKey(removed)))
    setTotalCount((c) => Math.max(0, c - 1))
  }

  /** What identifies the operation: the queue item's member, code and order type, read back later to establish identity. */
  const identityOf = (item: NeedsActionItemDto) => ({
    memberId: item.memberId,
    orderCode: item.referenceCode,
    orderType: item.orderType ?? '',
  })

  const currentEntry = (item: Pick<NeedsActionItemDto, 'sourceType' | 'id'>) =>
    readMutationLedger(accountId, 'needs-action', itemKey(item))

  /** Writes the in-flight entry before the request leaves and returns its start time, which is never reset afterwards. */
  const fence = (item: NeedsActionItemDto, action: string, detail?: LedgerEntry['detail']): number => {
    const startedAt = Date.now()
    writeMutationLedger(accountId, 'needs-action', itemKey(item), {
      state: 'in-flight',
      action,
      label: item.referenceCode,
      at: startedAt,
      detail: { ...identityOf(item), ...detail },
    })
    return startedAt
  }

  const unfence = (item: Pick<NeedsActionItemDto, 'sourceType' | 'id'>) =>
    removeMutationLedger(accountId, 'needs-action', itemKey(item))

  const markUnknown = (
    item: NeedsActionItemDto,
    action: string,
    detail: LedgerEntry['detail'],
    startedAt: number,
    traceId?: string,
  ) =>
    writeMutationLedger(accountId, 'needs-action', itemKey(item), {
      state: 'unknown',
      action,
      label: item.referenceCode,
      at: startedAt,
      traceId,
      detail: { ...identityOf(item), ...detail },
    })

  /** Read-only reload of the first page; never touches the loading skeleton or the banner. A later read wins. */
  const refreshQueueQuietly = async (): Promise<boolean> => {
    const generation = (queueGeneration.current += 1)
    try {
      const res = await getNeedsActionQueueApi({ type: typeFilter || undefined, page: 1, pageSize: 50 })
      if (generation !== queueGeneration.current) return true
      setItems(res.items ?? [])
      setTotalCount(res.totalCount ?? 0)
      return true
    } catch {
      return false
    }
  }

  /** The write already succeeded: a failed reload must not look like a failed write, and nothing is sent again. */
  const refreshAfterSuccess = () => {
    void refreshQueueQuietly().then((ok) => {
      if (ok) return
      showToast({
        variant: 'warning',
        title: 'Đã xử lý thành công, chưa tải lại được hàng đợi',
        description:
          'Thao tác trước đó đã hoàn tất, không cần thực hiện lại. Bấm tải lại trang để xem hàng đợi mới nhất.',
      })
    })
  }

  /**
   * The only way out of a fenced write, and read-only. It lifts the fence only on evidence that the operation is settled:
   * the order is RESOLVED, the refund is in the recorded refunds, or the difference order expired or was cancelled. An item
   * that is still listed, a refund that is not (yet) in the history or an order that is still in review prove nothing,
   * so those keep the fence. A failed read keeps it too.
   */
  const reconcile = async (item: NeedsActionItemDto) => {
    const key = itemKey(item)
    const entry = currentEntry(item)
    if (!entry || checkLock.current) return
    checkLock.current = true
    setCheckingKey(key)
    const say = (note: CheckNote) => setCheckNotes((prev) => ({ ...prev, [key]: note }))
    const retained = (text: string) => say({ tone: 'warning', text })
    const clearNote = () =>
      setCheckNotes((prev) => {
        const { [key]: _removed, ...rest } = prev
        return rest
      })
    const settled = (title: string, description: string) => {
      unfence(item)
      removeFromQueueLocally(item)
      setTransferTarget((current) => (current && itemKey(current) === key ? null : current))
      setRefundTarget((current) => (current && itemKey(current) === key ? null : current))
      setDialogError(null)
      clearNote()
      showToast({ variant: 'success', title, description })
      void refreshQueueQuietly()
    }
    try {
      if (entry.action === 'REFUND') {
        const found = await findRecordedRefundApi({
          sourceType: item.sourceType,
          sourceId: item.sourceId,
          memberId: Number(entry.detail?.memberId),
          amount: Number(entry.detail?.amount),
          referenceCode: String(entry.detail?.referenceCode ?? ''),
        })
        if (found) {
          settled(
            `Hoàn tiền ${item.referenceCode} đã được ghi nhận`,
            `Đã thấy khoản hoàn mã tham chiếu ${found.referenceCode} trong lịch sử. Không cần ghi nhận lại.`,
          )
        } else {
          retained(
            'Chưa thấy khoản hoàn tiền này trong lịch sử. Điều đó không chứng minh nó chưa được ghi: máy chủ có thể còn đang xử lý. Mục vẫn bị khóa; hãy kiểm tra lại sau ít phút.',
          )
        }
        return
      }
      const source = await readOrderForReconciliationApi(item.id)
      if (!isSourceOrder(source, item.id, entry)) {
        retained(
          'Máy chủ trả về một đơn không khớp với thao tác này (mã đơn, học viên hoặc loại đơn khác). Không xác lập được danh tính nên mục vẫn bị khóa; báo quản lý hoặc bộ phận kỹ thuật.',
        )
        return
      }
      if (source.status === 'RESOLVED') {
        settled(
          `Đơn ${item.referenceCode} đã được xử lý`,
          'Máy chủ cho biết đơn đúng của thao tác này đã hoàn tất. Không cần làm lại; hãy xem lịch sử nếu cần biết ai đã xử lý.',
        )
        return
      }
      if (isAwaiting(entry)) {
        const difference = await readOrderForReconciliationApi(Number(entry.detail?.differenceOrderId))
        if (!isDifferenceOrder(difference, entry)) {
          retained(
            'Máy chủ trả về một đơn chênh lệch không khớp với đơn đã tạo (mã, học viên, loại hoặc số tiền khác). Không xác lập được danh tính nên mục vẫn bị khóa; báo quản lý hoặc bộ phận kỹ thuật.',
          )
          return
        }
        if ((difference.status === 'EXPIRED' || difference.status === 'CANCELLED') && source.status === 'NEEDS_REVIEW') {
          unfence(item)
          clearNote()
          showToast({
            variant: 'warning',
            title: `Đơn chênh lệch ${difference.orderCode} không còn hiệu lực`,
            description: `Mục ${item.referenceCode} vẫn chờ xử lý và có thể thao tác lại.`,
          })
          void refreshQueueQuietly()
        } else {
          say({
            tone: 'info',
            text:
              difference.status === 'PENDING'
                ? 'Đơn chênh lệch vẫn đang chờ thanh toán.'
                : 'Đơn chênh lệch đã được thanh toán; đang chờ máy chủ hoàn tất mục này. Kiểm tra lại sau ít phút.',
          })
        }
        return
      }
      retained(
        'Đơn vẫn ở trạng thái chờ xử lý. Điều đó không chứng minh thao tác trước chưa được ghi: máy chủ có thể đã tạo đơn chênh lệch hoặc chưa hoàn tất. Mục vẫn bị khóa.',
      )
    } catch {
      retained('Chưa đọc được hoặc chưa xác lập được kết quả từ máy chủ. Mục vẫn bị khóa để tránh ghi trùng; hãy thử kiểm tra lại.')
    } finally {
      checkLock.current = false
      setCheckingKey(null)
    }
  }

  const closeTransferDialog = () => {
    if (submitLock.current) return
    setTransferTarget(null)
    setDialogError(null)
  }

  const closeRefundDialog = () => {
    if (submitLock.current) return
    setRefundTarget(null)
    setDialogError(null)
  }

  const handleAccept = async (item: NeedsActionItemDto) => {
    const key = itemKey(item)
    if (submitLock.current || isFenced(currentEntry(item)) || isAwaiting(currentEntry(item))) return
    submitLock.current = true
    setProcessingKey(key)
    setErrorMsg(null)
    // Written before the request leaves: a reload while it is in flight leaves the fence behind.
    const startedAt = fence(item, 'ACCEPT')
    try {
      await resolveNeedsActionApi(item.id, { action: 'ACCEPT' }, { memberId: item.memberId })
      unfence(item)
      removeFromQueueLocally(item)
      showToast({
        variant: 'success',
        title: `Đã chấp nhận đơn ${item.referenceCode}`,
        description: 'Mục ngoại lệ đã được xử lý và gỡ khỏi hàng đợi cần xử lý.',
      })
      refreshAfterSuccess()
    } catch (err) {
      const failure = classifyMutationFailure(
        err,
        'Không thể chấp nhận mục này.',
        'Chưa xác nhận được kết quả chấp nhận đơn. Hệ thống không tự gửi lại và đã khóa mục này.',
      )
      setErrorMsg(failure.message)
      if (failure.kind === 'unresolved') markUnknown(item, 'ACCEPT', undefined, startedAt, failure.traceId)
      else {
        unfence(item)
        if (failure.status === 404 || failure.status === 409) void refreshQueueQuietly()
      }
    } finally {
      submitLock.current = false
      setProcessingKey(null)
    }
  }

  const handleConfirmTransfer = async () => {
    if (!transferTarget || submitLock.current) return
    const target = transferTarget
    const key = itemKey(target)
    if (isFenced(currentEntry(target)) || isAwaiting(currentEntry(target))) return
    const targetClassNum = Number(selectedTargetClassId)
    if (!Number.isInteger(targetClassNum) || targetClassNum <= 0) {
      setDialogError('Vui lòng chọn lớp đích còn chỗ để chuyển.')
      return
    }
    const note = transferNote.trim()
    if (note.length > NOTE_MAX_LENGTH) {
      setDialogError(`Ghi chú xử lý tối đa ${NOTE_MAX_LENGTH.toLocaleString('vi-VN')} ký tự.`)
      return
    }
    submitLock.current = true
    setProcessingKey(key)
    setDialogError(null)
    const startedAt = fence(target, 'TRANSFER_CLASS', { targetClassId: targetClassNum })
    try {
      const result = await resolveNeedsActionApi(
        target.id,
        { action: 'TRANSFER_CLASS', targetClassId: targetClassNum, note: note || undefined },
        { memberId: target.memberId },
      )
      if (result.outcome === 'awaiting-difference') {
        // The source order is NOT finished: it waits in the queue for the difference order to be paid.
        writeMutationLedger(accountId, 'needs-action', key, {
          state: 'awaiting-difference',
          action: 'TRANSFER_CLASS',
          label: target.referenceCode,
          at: startedAt,
          detail: {
            ...identityOf(target),
            differenceOrderId: result.differenceOrderId,
            differenceOrderCode: result.differenceOrderCode,
            differenceAmount: result.differenceAmount,
            differenceExpiresAt: result.differenceExpiresAt,
          },
        })
        showToast({
          variant: 'warning',
          title: `Đã tạo đơn chênh lệch ${result.differenceOrderCode}`,
          description: `Học viên cần thanh toán ${formatVnd(result.differenceAmount)} để hoàn tất chuyển lớp. Mục ${target.referenceCode} vẫn ở lại hàng đợi cho đến khi đơn này được thanh toán.`,
        })
      } else {
        unfence(target)
        removeFromQueueLocally(target)
        showToast({
          variant: 'success',
          title: `Đã chuyển lớp cho ${target.referenceCode}`,
          description: 'Mục ngoại lệ đã được xử lý và gỡ khỏi hàng đợi cần xử lý.',
        })
      }
      setTransferTarget(null)
      setSelectedTargetClassId('')
      setTransferNote('')
      refreshAfterSuccess()
    } catch (err) {
      // The dialog stays open with every entered value. A confirmed rejection lifts the fence so a corrected form can be
      // sent; anything else keeps it.
      const failure = classifyMutationFailure(
        err,
        'Không thể chuyển lớp lúc này.',
        'Chưa xác nhận được kết quả chuyển lớp. Hệ thống không tự gửi lại và đã khóa mục này.',
      )
      setDialogError(failure.message)
      if (failure.kind === 'unresolved') markUnknown(target, 'TRANSFER_CLASS', { targetClassId: targetClassNum }, startedAt, failure.traceId)
      else {
        unfence(target)
        if (failure.status === 404 || failure.status === 409) void refreshQueueQuietly()
      }
    } finally {
      submitLock.current = false
      setProcessingKey(null)
    }
  }

  const handleConfirmRefund = async () => {
    if (!refundTarget || submitLock.current) return
    const target = refundTarget
    const key = itemKey(target)
    if (isFenced(currentEntry(target)) || isAwaiting(currentEntry(target))) return
    const parsedRefund = parseVndInput(refundAmount)
    const amountNum = Number.isNaN(parsedRefund) ? 0 : parsedRefund
    const referenceCode = refundReferenceCode.trim()
    const reason = refundReason.trim()
    if (amountNum <= 0) {
      setDialogError('Số tiền hoàn phải lớn hơn 0.')
      return
    }
    if (!transferDate) {
      setDialogError('Vui lòng chọn ngày chuyển tiền hoàn.')
      return
    }
    if (transferDate > todayIso()) {
      setDialogError('Ngày chuyển tiền hoàn không được ở tương lai.')
      return
    }
    if (!referenceCode) {
      setDialogError('Vui lòng nhập mã tham chiếu giao dịch hoàn tiền (bắt buộc).')
      return
    }
    if (!REFUND_REFERENCE_PATTERN.test(referenceCode)) {
      setDialogError('Mã tham chiếu chỉ gồm chữ và số (không khoảng trắng), tối đa 50 ký tự.')
      return
    }
    if (!reason) {
      setDialogError('Vui lòng nhập lý do hoàn tiền.')
      return
    }
    if (reason.length > NOTE_MAX_LENGTH) {
      setDialogError(`Lý do hoàn tiền tối đa ${NOTE_MAX_LENGTH.toLocaleString('vi-VN')} ký tự.`)
      return
    }
    submitLock.current = true
    setProcessingKey(key)
    setDialogError(null)
    const detail = { amount: amountNum, referenceCode }
    const startedAt = fence(target, 'REFUND', detail)
    try {
      await recordRefundApi({
        transferDate,
        sourceType: target.sourceType,
        sourceId: target.sourceId,
        amount: amountNum,
        referenceCode,
        reason,
      })
      unfence(target)
      removeFromQueueLocally(target)
      // Confirmed by a validated 201: reload the history read-only. This never repeats the refund.
      setHistoryRefreshKey((key) => key + 1)
      showToast({
        variant: 'success',
        title: `Đã ghi nhận hoàn tiền ${formatVnd(amountNum)}`,
        description: `Mã tham chiếu ${referenceCode} đã lưu vào nhật ký và gỡ khỏi hàng đợi cần xử lý.`,
      })
      setRefundTarget(null)
      setRefundAmount('')
      setRefundReferenceCode('')
      setRefundReason('')
      refreshAfterSuccess()
    } catch (err) {
      // A refund is money out: never retried here. The dialog keeps every value; an unknown outcome fences the item.
      const failure = classifyMutationFailure(
        err,
        'Không thể ghi nhận hoàn tiền lúc này.',
        'Chưa xác nhận được kết quả ghi nhận hoàn tiền. Hệ thống không tự gửi lại và đã khóa mục này để tránh ghi nhận trùng.',
      )
      setDialogError(failure.message)
      if (failure.kind === 'unresolved') markUnknown(target, 'REFUND', detail, startedAt, failure.traceId)
      else {
        unfence(target)
        if (failure.status === 404 || failure.status === 409) void refreshQueueQuietly()
      }
    } finally {
      submitLock.current = false
      setProcessingKey(null)
    }
  }

  return (
    <ReceptionPortalLayout
      activeNav="needs-action"
      title="Cần Xử Lý"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        {/* Type Filter Chips */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md"
        >
          <section className="flex flex-wrap items-center justify-between gap-[12px]">
            <div className="flex flex-wrap items-center gap-[8px]">
              {TYPE_FILTERS.map((chip) => {
                const active = typeFilter === chip.id
                return (
                  <button
                    key={chip.id || 'all'}
                    type="button"
                    onClick={() => setTypeFilter(chip.id)}
                    className={`cursor-pointer whitespace-nowrap rounded-lg border px-[14px] py-[8px] font-sans text-[13px] font-semibold transition-colors ${
                      active
                        ? 'border-brand-orange bg-brand-orange text-[#09090b]'
                        : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
                    }`}
                  >
                    {chip.label}
                  </button>
                )
              })}
            </div>
            <span className="whitespace-nowrap font-sans text-[13px] tabular-nums text-text-muted">
              Còn <strong className="text-brand-orange"><AnimatedNumber value={totalCount} /></strong> mục chờ xử lý
            </span>
          </section>
        </motion.div>

        {errorMsg && <InlineBanner variant="error" title="Không thể xử lý" description={errorMsg} />}

        {/* Queue List */}
        {isLoading ? (
          <ListRowsSkeleton rows={4} label="Đang tải hàng đợi cần xử lý..." />
        ) : items.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24 }}
            className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-8 text-center backdrop-blur-md"
          >
            <p className="font-display text-[19px] font-bold text-emerald-400">
              Không còn mục nào chờ xử lý
            </p>
            <p className="mt-[6px] font-sans text-[13px] text-text-muted">
              Tất cả trường hợp ngoại lệ thanh toán và hoàn tiền trong bộ lọc đã được giải quyết.
            </p>
          </motion.div>
        ) : (
          <div className="flex flex-col gap-[14px]">
            {items.map((item, idx) => {
              const meta = getTypeMeta(item.type)
              const isBusy = processingKey === itemKey(item)
              const entry = ledger[itemKey(item)]
              // Every write on the item is closed while one is fenced or a difference payment is pending: the server
              // refuses accept, transfer and refund for a source order that has a pending difference order.
              const isLocked = isFenced(entry) || isAwaiting(entry)
              return (
                <motion.div
                  key={`${item.sourceType}-${item.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: Math.min(idx * 0.04, 0.2) }}
                  className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md"
                >
                  <article className="flex flex-col gap-[14px]">
                    <div className="flex flex-wrap items-start justify-between gap-[12px]">
                      <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
                        <div className="flex flex-wrap items-center gap-[10px]">
                          <StatusDot tone={meta.tone} label={meta.label} className="whitespace-nowrap" />
                          <span className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-orange">
                            {item.referenceCode}
                          </span>
                        </div>
                        <h2 className="break-words font-display text-[19px] font-bold tracking-[-0.01em] text-text-primary">
                          {item.targetName}
                        </h2>
                        <p className="flex flex-wrap items-center gap-x-1.5 font-sans text-[13px] text-text-secondary">
                          <span className="whitespace-nowrap">
                            Học viên:{' '}
                            <strong className="text-text-primary">{item.memberName}</strong> (
                            <span className="font-mono">{item.memberCode}</span>)
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            Phải thu:{' '}
                            <strong className="tabular-nums text-text-primary">
                              {item.expectedAmount === null ? '—' : formatVnd(item.expectedAmount)}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            Đã nhận:{' '}
                            <strong className="tabular-nums text-emerald-400">
                              {formatVnd(item.receivedAmount)}
                            </strong>
                          </span>
                        </p>
                        <p className="break-words font-sans text-[13px] text-amber-300">
                          {formatNeedsActionReason(item.reason)}
                        </p>
                      </div>

                      <div className="shrink-0">
                        <TableActionGroup>
                          {item.type === 'NEEDS_ACTION' && canResolvePayment && (
                            <>
                              <TableIconAction
                                label="Chấp nhận đơn"
                                aria-label="Chấp nhận đơn"
                                disabled={isBusy || isLocked}
                                icon={<Check className="h-4 w-4" aria-hidden="true" />}
                                onClick={() => {
                                  void handleAccept(item)
                                }}
                              />
                              <TableIconAction
                                label="Chuyển lớp"
                                aria-label="Chuyển lớp"
                                disabled={isBusy || isLocked}
                                icon={<ArrowRightLeft className="h-4 w-4" aria-hidden="true" />}
                                onClick={() => {
                                  setTransferTarget(item)
                                  setSelectedTargetClassId(
                                    String(item.availableTargetClasses?.[0]?.id ?? ''),
                                  )
                                  setTransferNote('')
                                  setErrorMsg(null)
                                  setDialogError(null)
                                }}
                              />
                            </>
                          )}
                          {canRecordRefund && (
                            <TableIconAction
                              label="Ghi nhận đã hoàn tiền"
                              aria-label="Ghi nhận đã hoàn tiền"
                              tone="accent"
                              disabled={isBusy || isLocked}
                              icon={<Banknote className="h-4 w-4" aria-hidden="true" />}
                              onClick={() => {
                                setRefundTarget(item)
                                setRefundAmount(String(item.receivedAmount))
                                setRefundReferenceCode('')
                                setRefundReason(refundNoteFor(item.reason))
                                setErrorMsg(null)
                                setDialogError(null)
                              }}
                            />
                          )}
                        </TableActionGroup>
                      </div>
                    </div>
                    {!isBusy &&
                      !(transferTarget && itemKey(transferTarget) === itemKey(item)) &&
                      !(refundTarget && itemKey(refundTarget) === itemKey(item)) && (
                      <UnresolvedNotice
                        entry={entry}
                        note={checkNotes[itemKey(item)]}
                        checking={checkingKey === itemKey(item)}
                        onCheck={() => {
                          void reconcile(item)
                        }}
                      />
                    )}
                  </article>
                </motion.div>
              )
            })}
          </div>
        )}

        {/* Recorded refunds: separate from the queue above, which only holds refunds still waiting to be recorded. */}
        {canRecordRefund && (
          <RefundHistoryPanel
            refreshKey={historyRefreshKey}
            description="Các khoản hoàn tiền đã được ghi nhận, khoản mới nhất ở trên cùng. Khoản đang chờ hoàn tiền nằm ở danh sách phía trên."
          />
        )}

        {/* Transfer Class Modal */}
        {transferTarget && (
          <ManagementDialog
            title={`Chuyển lớp · ${transferTarget.referenceCode}`}
            compact
            onClose={closeTransferDialog}
          >
            <div className="flex flex-col gap-[16px]">
              <DialogError message={dialogError} />
              <UnresolvedNotice
                entry={processingKey === itemKey(transferTarget) ? undefined : ledger[itemKey(transferTarget)]}
                note={checkNotes[itemKey(transferTarget)]}
                checking={checkingKey === itemKey(transferTarget)}
                onCheck={() => {
                  void reconcile(transferTarget)
                }}
              />
              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Lớp đích *
                </span>
                {transferTarget.availableTargetClasses &&
                transferTarget.availableTargetClasses.length > 0 ? (
                  <Select
                    value={selectedTargetClassId}
                    disabled={processingKey === itemKey(transferTarget)}
                    onChange={(e) => {
                      setSelectedTargetClassId(e.target.value)
                      setDialogError(null)
                    }}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  >
                    {transferTarget.availableTargetClasses.map((cls) => (
                      <option key={cls.id} value={String(cls.id)}>
                        {cls.name} (còn {cls.seatsLeft} chỗ)
                      </option>
                    ))}
                  </Select>
                ) : (
                  <input
                    type="number"
                    placeholder="Nhập mã lớp đích (classId)..."
                    value={selectedTargetClassId}
                    disabled={processingKey === itemKey(transferTarget)}
                    onChange={(e) => {
                      setSelectedTargetClassId(e.target.value)
                      setDialogError(null)
                    }}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                )}
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Ghi chú xử lý (tùy chọn)
                </span>
                <input
                  type="text"
                  maxLength={NOTE_MAX_LENGTH}
                  value={transferNote}
                  disabled={processingKey === itemKey(transferTarget)}
                  onChange={(e) => {
                    setTransferNote(e.target.value)
                    setDialogError(null)
                  }}
                  placeholder="Khách đồng ý chuyển sang lớp khác..."
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={processingKey === itemKey(transferTarget)}
                  onClick={closeTransferDialog}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={processingKey === itemKey(transferTarget)}
                  loadingText="Đang chuyển lớp..."
                  disabled={isFenced(ledger[itemKey(transferTarget)]) || isAwaiting(ledger[itemKey(transferTarget)])}
                  onClick={() => {
                    void handleConfirmTransfer()
                  }}
                >
                  Xác nhận chuyển lớp
                </Button>
              </div>
            </div>
          </ManagementDialog>
        )}

        {/* Record Refund Modal (POST /api/refunds) */}
        {refundTarget && (
          <ManagementDialog
            title={`Ghi nhận hoàn tiền · ${refundTarget.referenceCode}`}
            compact
            onClose={closeRefundDialog}
          >
            <div className="flex flex-col gap-[16px]">
              <DialogError message={dialogError} />
              <UnresolvedNotice
                entry={processingKey === itemKey(refundTarget) ? undefined : ledger[itemKey(refundTarget)]}
                note={checkNotes[itemKey(refundTarget)]}
                checking={checkingKey === itemKey(refundTarget)}
                onCheck={() => {
                  void reconcile(refundTarget)
                }}
              />
              <p className="font-sans text-[13px] text-text-secondary">
                Học viên: <strong className="text-text-primary">{refundTarget.memberName}</strong>
              </p>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Số tiền đã hoàn (₫) *
                </span>
                <input
                  type="text"
                  value={formatVnd(Number(refundAmount) || 0)}
                  readOnly
                  className="h-[40px] cursor-not-allowed rounded-lg border border-white/[0.08] bg-white/[0.03] px-[12px] font-mono text-[15px] font-bold tabular-nums text-emerald-400 focus:outline-none"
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
                  value={transferDate}
                  disabled={processingKey === itemKey(refundTarget)}
                  onChange={(e) => {
                    setTransferDate(e.target.value)
                    setDialogError(null)
                  }}
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary scheme-dark focus:border-brand-orange focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Mã tham chiếu giao dịch hoàn tiền *
                </span>
                <input
                  type="text"
                  value={refundReferenceCode}
                  maxLength={50}
                  disabled={processingKey === itemKey(refundTarget)}
                  onChange={(e) => {
                    setRefundReferenceCode(e.target.value)
                    setDialogError(null)
                  }}
                  placeholder="VD: FT263370918273 hoặc PHIEUCHI012"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-mono text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Lý do hoàn tiền *
                </span>
                <textarea
                  rows={2}
                  value={refundReason}
                  maxLength={NOTE_MAX_LENGTH}
                  disabled={processingKey === itemKey(refundTarget)}
                  onChange={(e) => {
                    setRefundReason(e.target.value)
                    setDialogError(null)
                  }}
                  className="rounded-lg border border-white/[0.09] bg-[#0b0d12] p-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={processingKey === itemKey(refundTarget)}
                  onClick={closeRefundDialog}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={processingKey === itemKey(refundTarget)}
                  loadingText="Đang ghi nhận..."
                  disabled={isFenced(ledger[itemKey(refundTarget)]) || isAwaiting(ledger[itemKey(refundTarget)])}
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
