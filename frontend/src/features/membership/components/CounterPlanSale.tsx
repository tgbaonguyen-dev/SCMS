import { useEffect, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { createOrderQrApi } from '@/features/payments/api/paymentsApi'
import { CashCollectionModal } from '@/features/payments/components/CashCollectionModal'
import type { CollectCashResponse } from '@/features/payments/types/receptionBilling.types'
import { formatVnd } from '@/utils/currency'
import { stripRuleCodes } from '@/utils/uiCopy'
import {
  getPublicMembershipPlansApi,
  mapMembershipPreviewDtoToUi,
  mapPlanDtoToUi,
  previewMembershipCheckoutApi,
  purchaseMembershipApi,
  type BackendMembershipPlanDto,
} from '../api/membershipApi'
import type { MembershipCheckoutPreview } from '../types/membership.types'
import { CheckoutPreviewSummary } from './CheckoutPreviewSummary'

type Method = 'CASH' | 'VIETQR'

interface CounterPlanSaleProps {
  maxPurchaseDays?: number
  member: { id: number; fullName: string; memberCode: string }
  /** The member already has a running or queued plan, so the new one starts after it. */
  hasActiveOrQueued: boolean
  canCash: boolean
  canQr: boolean
  onNavigateToOrder: (orderId: number, qrFailed: boolean) => void
  /** A cash sale is finished: the member's plan changed. */
  onSold: (result: CollectCashResponse) => void
}

const errorText = (err: unknown) => err instanceof Error ? stripRuleCodes(err.message) : 'Chưa thể hoàn tất thao tác.'

/**
 * R04 · Bán gói tại quầy (UC15). One click on a plan opens its preview (effective dates, configured ceiling);
 * for cash the same dialog collects the money, so the sale is: pick plan and method, confirm.
 */
export function CounterPlanSale({ maxPurchaseDays, member, hasActiveOrQueued, canCash, canQr, onNavigateToOrder, onSold }: CounterPlanSaleProps) {
  const [plans, setPlans] = useState<BackendMembershipPlanDto[]>()
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [sale, setSale] = useState<{ plan: BackendMembershipPlanDto; method: Method }>()
  const [preview, setPreview] = useState<MembershipCheckoutPreview>()
  const [previewError, setPreviewError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    getPublicMembershipPlansApi(controller.signal)
      .then(rows => { if (!controller.signal.aborted) { setPlans(rows); setLoadError('') } })
      .catch(err => { if (!controller.signal.aborted) setLoadError(errorText(err)) })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (!sale) return
    const controller = new AbortController()
    previewMembershipCheckoutApi({ memberId: member.id, planId: sale.plan.id }, controller.signal)
      .then(dto => {
        if (!controller.signal.aborted) setPreview(mapMembershipPreviewDtoToUi(mapPlanDtoToUi(sale.plan), dto, hasActiveOrQueued))
      })
      .catch(err => { if (!controller.signal.aborted) setPreviewError(errorText(err)) })
    return () => controller.abort()
  }, [sale, member.id, hasActiveOrQueued])

  const openSale = (plan: BackendMembershipPlanDto, method: Method) => {
    setError('')
    setPreview(undefined)
    setPreviewError('')
    setSale({ plan, method })
  }
  const close = () => { if (!busy) setSale(undefined) }
  const purchase = (method: Method) => purchaseMembershipApi({ memberId: member.id, planId: sale!.plan.id, paymentMethod: method })

  async function createQrOrder() {
    if (busy || !sale || !preview || preview.exceedsCap) return
    setBusy(true)
    setError('')
    try {
      const result = await purchase('VIETQR')
      let qrFailed = false
      try { await createOrderQrApi(result.orderId) } catch { qrFailed = true }
      onNavigateToOrder(result.orderId, qrFailed)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  const plan = sale?.plan
  return (
    <div className="grid gap-3">
      {loadError && <InlineBanner variant="error" title="Không tải được danh sách gói" description={loadError} actionLabel="Thử lại" onAction={() => setAttempt(value => value + 1)} />}
      {plans && !plans.length && <p role="status" className="text-sm text-text-secondary">Chưa có gói thành viên đang bán.</p>}
      {maxPurchaseDays !== undefined && plans?.some(p => p.durationDays > maxPurchaseDays) && (
        <p role="status" className="text-[13px] text-text-secondary">
          Có thể mua thêm tối đa {maxPurchaseDays} ngày.
        </p>
      )}
      {plans && plans.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-border-divider text-[13px] leading-5 tabular-nums">
          <div aria-hidden="true" className="hidden gap-x-4 border-b border-border-divider bg-white/[0.04] px-4 py-2.5 text-text-secondary lg:grid lg:grid-cols-[minmax(0,1fr)_6rem_8rem_16rem]">
            <span>Tên gói</span>
            <span>Thời hạn</span>
            <span className="text-right">Giá gói</span>
            <span className="text-right">Thanh toán</span>
          </div>
          <ul className="divide-y divide-border-divider" aria-label="Gói thành viên đang bán">
            {plans.map(item => {
              const exceedsLimit = maxPurchaseDays !== undefined && item.durationDays > maxPurchaseDays
              return (
                <li key={item.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_6rem_8rem_16rem]">
                  <span className="col-span-2 wrap-anywhere lg:col-span-1">{item.name}</span>
                  <span className="text-text-secondary">{item.durationDays} ngày</span>
                  <span className="text-right">{formatVnd(item.price)}</span>
                  <div className="col-span-2 flex min-h-9 flex-wrap items-center gap-2 lg:col-span-1 lg:justify-end">
                    {exceedsLimit ? (
                      <span className="text-text-muted">Vượt thời hạn cho phép</span>
                    ) : (
                      <>
                        {canCash && <Button data-testid={`counter-cash-${item.id}`} variant="secondary" onClick={() => openSale(item, 'CASH')}>Thu tiền mặt</Button>}
                        {canQr && <Button data-testid={`counter-qr-${item.id}`} variant="secondary" onClick={() => openSale(item, 'VIETQR')}>Tạo mã VietQR</Button>}
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {sale && plan && sale.method === 'CASH' && preview && !preview.exceedsCap && (
        <CashCollectionModal
          order={{ memberName: member.fullName, memberCode: member.memberCode, itemName: plan.name, amount: preview.plan.priceVnd }}
          prepareOrder={async () => {
            const result = await purchase('CASH')
            return { id: result.orderId, orderCode: result.orderCode }
          }}
          details={<CheckoutPreviewSummary preview={preview} />}
          onClose={close}
          onCollected={result => { onSold(result) }}
        />
      )}
      {sale && plan && (sale.method === 'VIETQR' || !preview || preview.exceedsCap) && (
        <ManagementDialog title="Xác nhận mua gói" onClose={close} compact>
          <div className="grid gap-4">
            <p className="text-sm text-text-secondary">
              Học viên: <strong className="text-text-primary">{member.fullName}</strong> ({member.memberCode})
            </p>
            {previewError && <InlineBanner variant="error" title="Không tính được ngày hiệu lực" description={previewError} />}
            {!preview && !previewError && <p role="status" className="text-sm text-text-secondary">Đang tính ngày hiệu lực…</p>}
            {preview && <>
              <p className="flex flex-wrap justify-between gap-2 text-sm">
                {plan.name} <strong>{formatVnd(preview.plan.priceVnd)}</strong>
              </p>
              <CheckoutPreviewSummary preview={preview} />
            </>}
            {error && <p role="alert" className="text-sm text-status-danger">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={close}>Hủy</Button>
              {sale.method === 'VIETQR' && (
                <Button data-testid="counter-confirm-qr" disabled={busy || !preview || preview.exceedsCap} isLoading={busy} loadingText="Đang tạo đơn…" onClick={() => void createQrOrder()}>
                  Tạo mã VietQR
                </Button>
              )}
            </div>
          </div>
        </ManagementDialog>
      )}
    </div>
  )
}
