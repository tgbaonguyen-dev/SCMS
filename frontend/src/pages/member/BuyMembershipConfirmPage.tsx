import { useEffect, useRef, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { reportAccessDenied } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  formatMembershipDate,
  isMembershipPurchaseAvailable,
  mapMembershipPreviewDtoToUi,
  previewMembershipCheckoutApi,
  todayInVietnamIso,
  type BackendMembershipPreviewResponse,
} from '@/features/membership/api/membershipApi'
import {
  MEMBERSHIP_STATUS,
  type MembershipCheckoutPreview,
} from '@/features/membership/types/membership.types'
import { getMyMemberProfileApi } from '@/features/members/api/memberProfileApi'
import { isUnder16 } from '@/features/members/schemas/memberProfileValidation'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { formatVnd } from '@/utils/currency'

export interface BuyMembershipConfirmPageProps {
  initialPlanId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type PreviewRead =
  | { key: string; status: 'loading' }
  | { key: string; status: 'error'; message: string }
  | { key: string; status: 'ready'; dto: BackendMembershipPreviewResponse }

/**
 * Screen: M05 · Xác nhận mua gói thành viên | UC15 | Figma: 04 · Role — Member (36:282)
 */
export function BuyMembershipConfirmPage(props: BuyMembershipConfirmPageProps) {
  const { session } = useAuth()
  // Selection, preview and errors never carry over to another account or entry.
  return <CheckoutScreen key={`${session?.user.id}:${props.initialPlanId}`} {...props} />
}

function CheckoutScreen({
  initialPlanId,
  onNavigate,
  onLoggedOut,
}: BuyMembershipConfirmPageProps) {
  const {
    plans,
    plansStatus,
    reloadPlans,
    reloadMemberships,
    membershipHistory,
    getMembershipCheckoutPreview,
    createMembershipOrder,
  } = useMemberPortal()
  const { showToast } = useToast()

  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialPlanId ?? '')
  const [attempt, setAttempt] = useState(0)
  const [read, setRead] = useState<PreviewRead | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const mountedRef = useRef(true)
  const [errorState, setErrorState] = useState<{
    message: string
    existingOrderId?: string
    conflict?: boolean
  } | null>(null)
  const [missingEmergencyContact, setMissingEmergencyContact] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    getMyMemberProfileApi(controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return
        const needsContact =
          isUnder16(profile.dateOfBirth) &&
          (!profile.emergencyContactName.trim() || !profile.emergencyContactPhone.trim())
        setMissingEmergencyContact(needsContact)
      })
      .catch(() => {
        // Non-blocking: backend still enforces FR-1.5 on checkout
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void reloadPlans()
      void reloadMemberships()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [reloadPlans, reloadMemberships])

  // A requested plan that is no longer on sale is reported, never silently replaced.
  const activePlan = selectedPlanId
    ? (plans.find((p) => p.id === selectedPlanId) ?? null)
    : (plans[0] ?? null)
  const requestedPlanMissing = Boolean(selectedPlanId) && plansStatus === 'ready' && !activePlan
  const planId = activePlan?.id ?? ''
  const previewKey = `${planId}:${attempt}`

  useEffect(() => {
    if (env.useMockApi || !planId) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setRead({ key: previewKey, status: 'loading' })
      const request = () =>
        previewMembershipCheckoutApi({ planId: Number(planId) }, controller.signal)
      // The preview only reads, so it is safe to send once more after a token refresh.
      void request().catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'SESSION_REFRESHED') return request()
        throw error
      }).then(
        (dto) => {
          if (!controller.signal.aborted) setRead({ key: previewKey, status: 'ready', dto })
        },
        (error: unknown) => {
          if (controller.signal.aborted) return
          if (reportAccessDenied(error)) return
          setRead({
            key: previewKey,
            status: 'error',
            message:
              error instanceof ApiError ? error.message : 'Không thể tính ngày hiệu lực của gói.',
          })
        },
      )
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [planId, previewKey])

  // Only a response for the plan on screen counts; real mode never estimates locally.
  const currentRead = read?.key === previewKey ? read : null
  let preview: MembershipCheckoutPreview | null = null
  if (env.useMockApi) {
    preview = planId ? getMembershipCheckoutPreview(planId) : null
  } else if (activePlan && currentRead?.status === 'ready') {
    preview = mapMembershipPreviewDtoToUi(
      activePlan,
      currentRead.dto,
      currentRead.dto.startDate > todayInVietnamIso(),
    )
  }

  const hasPendingPayment = membershipHistory.some(
    (item) => item.status === MEMBERSHIP_STATUS.PendingPayment,
  )

  const handleConfirmCheckout = async () => {
    if (missingEmergencyContact) {
      onNavigate(`${ROUTES.MEMBER.PROFILE}?prompt=emergency-contact`)
      return
    }
    if (!isMembershipPurchaseAvailable || !preview || preview.exceedsCap) return
    if (submittingRef.current) return
    submittingRef.current = true
    setErrorState(null)
    setIsSubmitting(true)

    try {
      const result = await createMembershipOrder(preview.plan.id)
      if (!mountedRef.current) return
      if (!result.ok || !result.data) {
        setErrorState({
          message: result.error ?? 'Không thể tạo đơn mua gói.',
          existingOrderId: result.existingOrderId,
          conflict: result.errorStatus === 409,
        })
        // Plan, price or cap may have changed: require a new preview.
        void reloadPlans()
        setAttempt((previous) => previous + 1)
        return
      }

      showToast({
        variant: 'info',
        title: `Đã tạo đơn ${result.data.orderCode}`,
        description: 'Vui lòng quét mã VietQR trong vòng 15 phút để kích hoạt gói.',
      })
      onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: result.data.id })
    } finally {
      submittingRef.current = false
      if (mountedRef.current) setIsSubmitting(false)
    }
  }

  return (
    <MemberPortalLayout
      activeNav="memberships"
      title="XÁC NHẬN MUA GÓI THÀNH VIÊN"
      subtitle="Kiểm tra thời hạn nối tiếp trước khi thanh toán gói thành viên."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Quick Plan Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {plans.map((plan) => {
            const active = plan.id === planId
            return (
              <button
                key={plan.id}
                type="button"
                aria-pressed={active}
                disabled={isSubmitting}
                onClick={() => {
                  setSelectedPlanId(plan.id)
                  setErrorState(null)
                }}
                className={`cursor-pointer rounded-[4px] border px-4 py-2 font-sans text-[13px] font-medium transition-colors disabled:cursor-not-allowed ${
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

      {plansStatus === 'loading' && plans.length === 0 && (
        <p role="status" className="font-sans text-[14px] text-text-secondary">
          Đang tải danh sách gói...
        </p>
      )}
      {plansStatus === 'error' && (
        <InlineBanner
          variant="error"
          title="Không tải được danh sách gói"
          description="Vui lòng thử lại."
          actionLabel="Thử lại"
          onAction={() => void reloadPlans()}
        />
      )}
      {plansStatus === 'ready' && plans.length === 0 && (
        <p role="status" className="font-sans text-[14px] text-text-secondary">
          Hiện chưa có gói thành viên nào đang bán.
        </p>
      )}
      {requestedPlanMissing && plans.length > 0 && (
        <InlineBanner
          variant="warning"
          title="Gói bạn chọn không còn được bán"
          description="Vui lòng chọn một gói khác trong danh sách phía trên."
        />
      )}

      {missingEmergencyContact && (
        <InlineBanner
          variant="warning"
          title="Cần bổ sung người liên hệ khẩn cấp"
          description="Học viên dưới 16 tuổi bắt buộc có Họ tên và Số điện thoại người liên hệ khẩn cấp trong hồ sơ trước khi mua gói thành viên."
          actionLabel="Bổ sung ngay tại Hồ sơ"
          onAction={() => onNavigate(`${ROUTES.MEMBER.PROFILE}?prompt=emergency-contact`)}
        />
      )}

      {hasPendingPayment && (
        <InlineBanner
          variant="warning"
          title="Bạn đang có gói chờ thanh toán"
          description="Mỗi học viên chỉ có một đơn mua gói chờ thanh toán."
          actionLabel="Xem gói của tôi"
          onAction={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
        />
      )}

      {errorState && (
        <InlineBanner
          variant="error"
          title="Không thể tạo đơn mua gói"
          description={errorState.message}
          actionLabel={
            errorState.existingOrderId
              ? 'Mở đơn chờ thanh toán'
              : errorState.conflict
                ? 'Xem gói của tôi'
                : undefined
          }
          onAction={() =>
            errorState.existingOrderId
              ? onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: errorState.existingOrderId })
              : onNavigate(ROUTES.MEMBER.MEMBERSHIPS)
          }
        />
      )}

      {!env.useMockApi && planId && currentRead?.status === 'error' && (
        <InlineBanner
          variant="error"
          title="Không thể xem trước gói đã chọn"
          description={currentRead.message}
          actionLabel="Thử lại"
          onAction={() => setAttempt((previous) => previous + 1)}
        />
      )}
      {!env.useMockApi && planId && (!currentRead || currentRead.status === 'loading') && (
        <p role="status" className="font-sans text-[14px] text-text-secondary">
          Đang tính ngày hiệu lực với máy chủ...
        </p>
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
                  {formatMembershipDate(preview.startDateIso)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-[10px]">
                <span className="font-sans text-[13px] font-medium text-text-muted">
                  Ngày hết hạn mới
                </span>
                <span className="text-right font-sans text-[14px] text-text-primary">
                  {formatMembershipDate(preview.endDateIso)}{' '}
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
                title={`Vượt trần ${preview.capDays} ngày`}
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
              {isMembershipPurchaseAvailable ? (
                <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                  VietQR (NAPAS 24/7) — Quét mã từ ứng dụng ngân hàng. Đơn giữ hiệu lực 15 phút và
                  tự động kích hoạt ngay khi nhận webhook.
                </p>
              ) : (
                <InlineBanner
                  variant="info"
                  title="Thanh toán VietQR chưa khả dụng"
                  description="Hệ thống chưa tạo được mã thanh toán nên chưa có đơn nào được tạo. Bạn vẫn xem được ngày hiệu lực và giá của gói."
                />
              )}
              <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
                Lưu ý: Gói thành viên không hoàn tiền sau khi thanh toán và không tự động gia hạn.
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              fullWidth
              disabled={!isMembershipPurchaseAvailable || preview.exceedsCap || missingEmergencyContact}
              isLoading={isSubmitting}
              loadingText="ĐANG TẠO ĐƠN VIETQR..."
              onClick={() => {
                void handleConfirmCheckout()
              }}
            >
              {missingEmergencyContact
                ? 'CẦN BỔ SUNG LIÊN HỆ KHẨN CẤP (<16 TUỔI)'
                : isMembershipPurchaseAvailable
                  ? `TẠO MÃ VIETQR · ${formatVnd(preview.plan.priceVnd)}`
                  : 'THANH TOÁN CHƯA KHẢ DỤNG'}
            </Button>
          </div>
        </section>
      )}
    </MemberPortalLayout>
  )
}
