import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedNumber, AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { CardGridSkeleton, DetailPanelSkeleton } from '@/components/ui/Skeleton'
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
import { LATE_OR_WRONG_TRANSFER_NOTE, MEMBERSHIP_NO_REFUND_NOTE } from '@/features/policy/centerPolicy'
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
        description: 'Vui lòng quét mã VietQR trước khi đơn hết hạn (đồng hồ đếm ngược hiển thị trên đơn) để kích hoạt gói.',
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
      title="Xác Nhận Mua Gói"
      subtitle="Kiểm tra thời hạn nối tiếp trước khi thanh toán."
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
                className={`cursor-pointer whitespace-nowrap rounded-lg border px-4 py-2 font-sans text-[13px] tabular-nums transition-colors disabled:cursor-not-allowed ${
                  active
                    ? 'border-brand-orange bg-brand-orange font-semibold text-text-inverse'
                    : 'border-white/[0.08] bg-[#121318]/90 font-medium text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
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
          className="shrink-0 cursor-pointer whitespace-nowrap font-sans text-[13px] font-medium text-text-muted transition-colors hover:text-text-primary"
        >
          ← Quay lại Gói của tôi
        </button>
      </div>

      {plansStatus === 'loading' && plans.length === 0 && (
        <CardGridSkeleton count={3} columns={3} label="Đang tải danh sách gói..." />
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
        <DetailPanelSkeleton sections={1} label="Đang tính ngày hiệu lực với máy chủ..." />
      )}

      {preview && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: OrderSummary */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <div className="h-full rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md sm:p-7">
              <div className="flex flex-col gap-4">
                <h2 className="font-display text-[20px] font-bold leading-[1.25] tracking-tight text-text-primary">
                  {preview.statusAfterPayment === 'Upcoming'
                    ? 'Chi tiết gói nối tiếp'
                    : 'Chi tiết gói thành viên'}
                </h2>

                <div className="flex flex-col divide-y divide-white/[0.07]">
                  <div className="flex items-center justify-between gap-4 py-3">
                    <span className="shrink-0 whitespace-nowrap font-sans text-[13px] font-medium text-text-muted">
                      Sản phẩm
                    </span>
                    <span className="text-right font-sans text-[14px] font-medium text-text-primary">
                      {preview.plan.name}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-3">
                    <span className="shrink-0 whitespace-nowrap font-sans text-[13px] font-medium text-text-muted">
                      Trạng thái sau thanh toán
                    </span>
                    <span className="text-right font-sans text-[14px] text-text-primary">
                      {preview.statusAfterPayment === 'Upcoming'
                        ? 'Chờ hiệu lực (tự nối tiếp sau gói hiện tại)'
                        : 'Đang hiệu lực (kích hoạt ngay hôm nay)'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-3">
                    <span className="shrink-0 whitespace-nowrap font-sans text-[13px] font-medium text-text-muted">
                      Ngày bắt đầu dự kiến
                    </span>
                    <span className="whitespace-nowrap font-sans text-[14px] tabular-nums text-text-primary">
                      {formatMembershipDate(preview.startDateIso)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-3">
                    <span className="shrink-0 whitespace-nowrap font-sans text-[13px] font-medium text-text-muted">
                      Ngày hết hạn mới
                    </span>
                    <span className="text-right font-sans text-[14px] tabular-nums text-text-primary">
                      {formatMembershipDate(preview.endDateIso)}{' '}
                      <span className={preview.exceedsCap ? 'text-status-danger' : 'text-text-secondary'}>
                        (Tổng còn lại: <AnimatedNumber value={preview.totalRemainingDaysAfter} /> /{' '}
                        {preview.capDays} ngày)
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4 pt-4">
                    <span className="shrink-0 whitespace-nowrap font-sans text-[13px] font-medium text-text-muted">
                      Tổng thanh toán
                    </span>
                    <span className="whitespace-nowrap font-display text-[28px] font-bold leading-[1.2] tabular-nums text-brand-orange">
                      <AnimatedVnd value={preview.plan.priceVnd} />
                    </span>
                  </div>
                </div>

                {preview.exceedsCap && (
                  <InlineBanner
                    variant="warning"
                    title={`Vượt giới hạn ${preview.capDays} ngày`}
                    description={`Bạn chỉ có thể mua thêm tối đa ${preview.maxAllowedDays} ngày. Vui lòng chọn gói ngắn hơn.`}
                  />
                )}
              </div>
            </div>
          </motion.div>

          {/* Right: PaymentMethodCard */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <div className="h-full rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md sm:p-7">
              <div className="flex h-full flex-col justify-between gap-5">
                <div className="flex flex-col gap-3.5">
                  <h2 className="font-display text-[20px] font-bold leading-[1.25] tracking-tight text-text-primary">
                    Phương thức thanh toán
                  </h2>
                  {isMembershipPurchaseAvailable ? (
                    <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-4">
                      <p className="font-sans text-[13px] font-semibold text-text-primary">
                        VietQR (NAPAS 24/7)
                      </p>
                      <p className="mt-1 font-sans text-[13px] leading-[1.55] text-text-secondary">
                        Quét mã bằng ứng dụng ngân hàng. Đơn có thời hạn riêng, hiển thị bằng đồng hồ đếm ngược
                        sau khi tạo, và tự động kích hoạt khi nhận giao dịch đúng số tiền.
                        {` ${LATE_OR_WRONG_TRANSFER_NOTE}`}
                      </p>
                    </div>
                  ) : (
                    <InlineBanner
                      variant="info"
                      title="Thanh toán VietQR chưa khả dụng"
                      description="Hệ thống chưa tạo được mã thanh toán nên chưa có đơn nào được tạo. Bạn vẫn xem được ngày hiệu lực và giá của gói."
                    />
                  )}
                  <p className="font-sans text-[12px] leading-[1.5] text-text-muted">
                    {MEMBERSHIP_NO_REFUND_NOTE}
                  </p>
                  <p data-testid="membership-cap-note" className="font-sans text-[12px] leading-[1.5] text-text-muted">
                    {`Khi mua, tổng thời hạn còn lại (kể cả gói nối tiếp) tối đa ${preview.capDays} ngày theo cấu hình hiện hành. `}
                    Cộng bù ngày do trung tâm thực hiện không bị giới hạn này.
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
            </div>
          </motion.div>
        </section>
      )}
    </MemberPortalLayout>
  )
}
