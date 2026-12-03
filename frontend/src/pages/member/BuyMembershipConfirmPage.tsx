import { useEffect, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  mapMembershipPreviewDtoToUi,
  previewMembershipCheckoutApi,
} from '@/features/membership/api/membershipApi'
import type { MembershipCheckoutPreview } from '@/features/membership/types/membership.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'

export interface BuyMembershipConfirmPageProps {
  initialPlanId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

/**
 * Screen: M05 · Xác nhận mua gói thành viên | UC15 | Figma: 04 · Role — Member (36:282)
 */
export function BuyMembershipConfirmPage({
  initialPlanId,
  onNavigate,
  onLoggedOut,
}: BuyMembershipConfirmPageProps) {
  const { plans, membershipSummary, getMembershipCheckoutPreview, createMembershipOrder } =
    useMemberPortal()
  const { showToast } = useToast()

  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialPlanId ?? '')
  const [apiPreview, setApiPreview] = useState<MembershipCheckoutPreview | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorState, setErrorState] = useState<{
    message: string
    existingOrderId?: string
  } | null>(null)

  const effectivePlanId =
    selectedPlanId && plans.some((p) => p.id === selectedPlanId)
      ? selectedPlanId
      : (plans[0]?.id ?? '')

  const activePlan = plans.find((p) => p.id === effectivePlanId) ?? null
  const hasActiveOrQueued = Boolean(membershipSummary.chainEndDateIso)

  useEffect(() => {
    if (env.useMockApi || !activePlan) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void previewMembershipCheckoutApi({ planId: Number(activePlan.id) }, controller.signal)
        .then((dto) => setApiPreview(mapMembershipPreviewDtoToUi(activePlan, dto, hasActiveOrQueued)))
        .catch(() => setApiPreview(null))
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [activePlan, hasActiveOrQueued])

  const preview =
    (!env.useMockApi && apiPreview && apiPreview.plan.id === effectivePlanId
      ? apiPreview
      : null) ?? getMembershipCheckoutPreview(effectivePlanId)

  const handleConfirmCheckout = async () => {
    if (!preview || isSubmitting) return
    setErrorState(null)
    setIsSubmitting(true)

    try {
      const result = await createMembershipOrder(preview.plan.id)
      if (!result.ok || !result.data) {
        setErrorState({
          message: result.error ?? 'Không thể tạo đơn mua gói.',
          existingOrderId: result.existingOrderId,
        })
        return
      }

      showToast({
        variant: 'info',
        title: `Đã tạo đơn ${result.data.orderCode}`,
        description: 'Vui lòng quét mã VietQR trong vòng 15 phút để kích hoạt gói.',
      })
      onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: result.data.id })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <MemberPortalLayout
      activeNav="memberships"
      title="XÁC NHẬN MUA GÓI THÀNH VIÊN"
      subtitle="Kiểm tra thời hạn nối tiếp và xác nhận tạo đơn thanh toán VietQR."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Quick Plan Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {plans.map((plan) => {
            const active = plan.id === preview?.plan.id
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => {
                  setSelectedPlanId(plan.id)
                  setErrorState(null)
                }}
                className={`cursor-pointer rounded-[4px] border px-4 py-2 font-sans text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                    : 'border-border-subtle bg-[#151413] text-text-secondary hover:border-border-strong hover:text-text-primary'
                }`}
              >
                {plan.name} · {formatVnd(plan.priceVnd)}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
          className="cursor-pointer font-sans text-[13px] font-medium text-text-muted transition-colors hover:text-text-primary"
        >
          ← Quay lại Gói của tôi
        </button>
      </div>

      {errorState && (
        <InlineBanner
          variant="error"
          title="Không thể tạo đơn mua gói"
          description={errorState.message}
          actionLabel={errorState.existingOrderId ? 'Mở đơn chờ thanh toán' : undefined}
          onAction={
            errorState.existingOrderId
              ? () =>
                  onNavigate(ROUTES.MEMBER.PAYMENT_QR, {
                    orderId: errorState.existingOrderId ?? '',
                  })
              : undefined
          }
        />
      )}

      {preview && (
        <section className="grid grid-cols-1 gap-[28px] lg:grid-cols-12">
          {/* Left: OrderSummary (Figma 36:323) */}
          <div className="flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px] lg:col-span-7">
            <h2 className="font-display text-[22px] font-bold uppercase leading-[1.25] text-text-primary">
              {preview.statusAfterPayment === 'Upcoming'
                ? 'CHI TIẾT GÓI NỐI TIẾP'
                : 'CHI TIẾT GÓI THÀNH VIÊN'}
            </h2>

            <div className="flex flex-col divide-y divide-[rgba(255,255,255,0.06)]">
              <div className="flex items-center justify-between gap-4 py-[10px]">
                <span className="font-sans text-[13px] font-medium text-text-muted">Sản phẩm</span>
                <span className="text-right font-sans text-[14px] text-text-primary">
                  {preview.plan.name} (Tự tập hạ tầng)
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-[10px]">
                <span className="font-sans text-[13px] font-medium text-text-muted">
                  Trạng thái sau thanh toán
                </span>
                <span className="text-right font-sans text-[14px] text-text-primary">
                  {preview.statusAfterPayment === 'Upcoming'
                    ? 'Chờ hiệu lực (tự nối tiếp sau gói hiện tại)'
                    : 'Đang hiệu lực (kích hoạt ngay hôm nay)'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-[10px]">
                <span className="font-sans text-[13px] font-medium text-text-muted">
                  Ngày bắt đầu dự kiến
                </span>
                <span className="font-sans text-[14px] text-text-primary">
                  {formatDateVn(preview.startDateIso)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-[10px]">
                <span className="font-sans text-[13px] font-medium text-text-muted">
                  Ngày hết hạn mới
                </span>
                <span className="text-right font-sans text-[14px] text-text-primary">
                  {formatDateVn(preview.endDateIso)}{' '}
                  <span className={preview.exceedsCap ? 'text-status-danger' : 'text-text-secondary'}>
                    (Tổng còn lại: {preview.totalRemainingDaysAfter} / {preview.capDays} ngày)
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 pt-[16px]">
                <span className="font-sans text-[13px] font-medium text-text-muted">
                  Tổng thanh toán
                </span>
                <span className="font-display text-[28px] font-bold leading-[1.2] text-brand-orange">
                  {formatVnd(preview.plan.priceVnd)}
                </span>
              </div>
            </div>

            {preview.exceedsCap && (
              <InlineBanner
                variant="warning"
                title={`Vượt trần ${preview.capDays} ngày (BR-10)`}
                description={`Bạn chỉ có thể mua thêm tối đa ${preview.maxAllowedDays} ngày. Vui lòng chọn gói ngắn hơn.`}
              />
            )}
          </div>

          {/* Right: PaymentMethodCard (Figma 36:340) */}
          <div className="flex flex-col justify-between gap-[18px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px] lg:col-span-5">
            <div className="flex flex-col gap-[14px]">
              <h2 className="font-display text-[22px] font-bold uppercase leading-[1.25] text-text-primary">
                PHƯƠNG THỨC THANH TOÁN
              </h2>
              <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                VietQR (NAPAS 24/7) — Quét mã từ ứng dụng ngân hàng. Đơn giữ hiệu lực 15 phút và tự
                động kích hoạt ngay khi nhận webhook.
              </p>
              <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
                Lưu ý: Gói thành viên không hoàn tiền sau khi thanh toán và không tự động gia hạn.
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              fullWidth
              disabled={preview.exceedsCap}
              isLoading={isSubmitting}
              loadingText="ĐANG TẠO ĐƠN VIETQR..."
              onClick={() => {
                void handleConfirmCheckout()
              }}
            >
              TẠO MÃ VIETQR · {formatVnd(preview.plan.priceVnd)}
            </Button>
          </div>
        </section>
      )}
    </MemberPortalLayout>
  )
}
