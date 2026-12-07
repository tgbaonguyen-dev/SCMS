import { useMemo, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'

export interface CancelledClassChoicePageProps {
  noticeId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

/**
 * Screen: M10 · Chọn phương án lớp bị hủy (Hoàn tiền / Chuyển lớp) | UC33, BR-6 | Figma: 37:196
 */
export function CancelledClassChoicePage({
  noticeId,
  onNavigate,
  onLoggedOut,
}: CancelledClassChoicePageProps) {
  const {
    cancelledChoices,
    openClasses,
    chooseCancelledClassRefund,
    chooseCancelledClassTransfer,
  } = useMemberPortal()
  const { showToast } = useToast()

  const notice =
    (noticeId ? cancelledChoices.find((c) => c.id === noticeId) : undefined) ??
    cancelledChoices.find((c) => c.status === 'PendingChoice') ??
    cancelledChoices[0]

  const transferableClasses = useMemo(() => {
    const noticeCoursePrefix = notice?.className.split('—')[0]?.trim().toLowerCase() ?? ''
    const rankClass = (cls: (typeof openClasses)[number]): number => {
      if (!notice) return 2
      const courseLower = cls.courseName.trim().toLowerCase()
      if (
        courseLower &&
        (courseLower === noticeCoursePrefix ||
          notice.className.toLowerCase().includes(courseLower))
      ) {
        return 0
      }
      if (cls.sportName === notice.sportName) return 1
      return 2
    }

    return openClasses
      .filter((cls) => cls.enrolledCount < cls.capacity && cls.name !== notice?.className)
      .sort((a, b) => rankClass(a) - rankClass(b))
  }, [notice, openClasses])

  const [selectedTargetId, setSelectedTargetId] = useState<string>(
    () => transferableClasses[0]?.id ?? '',
  )
  const [confirmRefundStep, setConfirmRefundStep] = useState(false)
  const [confirmTransferStep, setConfirmTransferStep] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [renderedAtMs] = useState(() => Date.now())

  const isChoiceExpired = useMemo(() => {
    if (!notice) return false
    if (notice.choiceDeadlineIso) {
      const deadlineMs = new Date(notice.choiceDeadlineIso).getTime()
      if (!Number.isNaN(deadlineMs)) {
        return deadlineMs <= renderedAtMs
      }
    }
    return notice.daysLeftToChoose < 0
  }, [notice, renderedAtMs])

  const selectedTarget =
    transferableClasses.find((cls) => cls.id === selectedTargetId) ?? transferableClasses[0]

  const priceDifference =
    notice && selectedTarget ? Math.max(0, selectedTarget.priceVnd - notice.paidAmountVnd) : 0

  const handleConfirmRefund = async () => {
    if (!notice || isChoiceExpired) return
    setActionError(null)
    const result = await chooseCancelledClassRefund(notice.id)
    if (!result.ok) {
      setActionError(result.error ?? 'Không thể gửi yêu cầu hoàn tiền.')
      return
    }
    showToast({
      variant: 'success',
      title: 'Đã gửi yêu cầu hoàn tiền 100%',
      description: `Trung tâm sẽ hoàn ${formatVnd(notice.paidAmountVnd)} ngoài hệ thống trong 3–5 ngày làm việc.`,
    })
    setConfirmRefundStep(false)
  }

  const handleConfirmTransfer = async () => {
    if (!notice || !selectedTarget || isChoiceExpired) return
    setActionError(null)
    setConfirmTransferStep(false)
    const result = await chooseCancelledClassTransfer(notice.id, selectedTarget.id)
    if (!result.ok) {
      setActionError(result.error ?? 'Không thể chuyển sang lớp đã chọn.')
      return
    }

    if (result.data?.order) {
      showToast({
        variant: 'info',
        title: `Đã tạo đơn chênh lệch ${result.data.order.orderCode}`,
        description: `Thanh toán thêm ${formatVnd(priceDifference)} qua VietQR trong 15 phút để hoàn tất chuyển lớp.`,
      })
      onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: result.data.order.id })
      return
    }

    showToast({
      variant: 'success',
      title: `Đã chuyển sang lớp ${selectedTarget.name}`,
      description: 'Lịch học của bạn đã được cập nhật tự động (không phát sinh chi phí).',
    })
    onNavigate(ROUTES.MEMBER.SCHEDULE)
  }

  return (
    <MemberPortalLayout
      activeNav="schedule"
      title="CHỌN PHƯƠNG ÁN LỚP BỊ HỦY"
      subtitle={
        notice
          ? `Trung tâm đã hủy lớp ${notice.className} (đã thanh toán ${formatVnd(notice.paidAmountVnd)}). Vui lòng chọn phương án trong ${notice.daysLeftToChoose} ngày.`
          : 'Không có lớp học bị hủy nào đang chờ bạn xử lý.'
      }
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {!notice ? (
        <div className="flex flex-col items-start gap-4 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px]">
          <p className="font-sans text-[14px] text-text-secondary">
            Hiện tại bạn không có thông báo hủy lớp nào cần xử lý.
          </p>
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
          >
            QUAY LẠI LỊCH HỌC CỦA TÔI
          </Button>
        </div>
      ) : notice.status !== 'PendingChoice' ? (
        /* Already Resolved State */
        <section className="flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px]">
          <StatusDot
            tone="success"
            label={
              notice.status === 'PendingRefund'
                ? 'ĐÃ CHỌN HOÀN TIỀN 100%'
                : 'ĐÃ CHUYỂN LỚP THÀNH CÔNG'
            }
            textClassName="text-status-success"
          />
          <h2 className="font-display text-[24px] font-bold uppercase text-text-primary">
            {notice.className}
          </h2>
          <p className="max-w-[680px] font-sans text-[14px] leading-[1.6] text-text-secondary">
            {notice.status === 'PendingRefund'
              ? `Yêu cầu hoàn tiền ${formatVnd(notice.paidAmountVnd)} của bạn đã được ghi nhận ở trạng thái Chờ hoàn tiền (PendingRefund). Quản lý sẽ chuyển khoản ngoài hệ thống và cập nhật mã tham chiếu trong 3–5 ngày làm việc.`
              : `Bạn đã chuyển sang lớp ${notice.transferredToClassName ?? 'mới'}. Bạn có thể kiểm tra lịch buổi học mới trong Lịch học của tôi.`}
          </p>
          <div className="flex flex-wrap gap-[12px] pt-[4px]">
            <Button
              type="button"
              variant="primary"
              onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
            >
              XEM LỊCH HỌC CỦA TÔI
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.MEMBER.HOME)}
            >
              VỀ TRANG CHỦ
            </Button>
          </div>
        </section>
      ) : (
        /* Pending Choice — Figma 37:196 2-Column Options */
        <div className="flex flex-col gap-[20px]">
          {isChoiceExpired ? (
            <InlineBanner
              variant="error"
              title="Đã quá thời hạn 7 ngày chọn phương án"
              description="Thời hạn 7 ngày kể từ khi hủy lớp đã kết thúc. Hệ thống tự động chuyển yêu cầu sang Hoàn tiền 100% ngoài hệ thống."
            />
          ) : (
            <InlineBanner
              variant="warning"
              title={`Lý do trung tâm hủy lớp ${notice.className}`}
              description={`${notice.cancelledReason} · Hạn chọn phương án còn ${notice.daysLeftToChoose} ngày (sau 7 ngày hệ thống tự chuyển sang hoàn tiền).`}
            />
          )}

          {actionError ? (
            <InlineBanner
              variant="error"
              title="Không thể thực hiện phương án đã chọn"
              description={actionError}
            />
          ) : null}

          <section className="grid grid-cols-1 gap-[24px] lg:grid-cols-2">
            {/* PHƯƠNG ÁN 01: HOÀN TIỀN 100% (Figma 37:231) */}
            <div className="flex flex-col justify-between gap-[18px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px]">
              <div className="flex flex-col gap-[12px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                  PHƯƠNG ÁN 01
                </span>
                <h2 className="font-display text-[22px] font-bold uppercase text-text-primary">
                  HOÀN TIỀN 100%
                </h2>
                <p className="font-display text-[30px] font-bold leading-[1.2] text-text-primary">
                  {formatVnd(notice.paidAmountVnd)}
                </p>
                <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                  Trung tâm sẽ chuyển khoản hoàn tiền ngoài hệ thống và cập nhật mã tham chiếu biên
                  nhận hoàn trong 3–5 ngày làm việc (BR-6).
                </p>
              </div>

              {confirmRefundStep ? (
                <div className="flex flex-col gap-[10px] rounded-[4px] border border-brand-orange/40 bg-brand-orange/10 p-[14px]">
                  <p className="font-sans text-[13px] font-medium text-text-primary">
                    Xác nhận chọn hoàn tiền {formatVnd(notice.paidAmountVnd)}? Lựa chọn này không
                    thể hoàn tác sau khi gửi.
                  </p>
                  <div className="flex flex-wrap gap-[10px]">
                    <Button type="button" variant="primary" onClick={handleConfirmRefund}>
                      XÁC NHẬN HOÀN TIỀN
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setConfirmRefundStep(false)}
                    >
                      QUAY LẠI
                    </Button>
                  </div>
                </div>
              ) : (
                <div>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isChoiceExpired}
                    onClick={() => {
                      setConfirmTransferStep(false)
                      setConfirmRefundStep(true)
                    }}
                  >
                    CHỌN HOÀN TIỀN
                  </Button>
                </div>
              )}
            </div>

            {/* PHƯƠNG ÁN 02: CHUYỂN SANG LỚP KHÁC (Figma 37:238) */}
            <div className="flex flex-col justify-between gap-[18px] rounded-[4px] border border-brand-orange/60 bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px]">
              <div className="flex flex-col gap-[12px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                  PHƯƠNG ÁN 02 · KHUYẾN NGHỊ
                </span>
                <h2 className="font-display text-[22px] font-bold uppercase text-text-primary">
                  CHUYỂN SANG LỚP KHÁC
                </h2>

                <div className="flex flex-col gap-[6px]">
                  <label
                    htmlFor="transfer-target-class"
                    className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase"
                  >
                    Chọn lớp thay thế đang mở
                  </label>
                  <select
                    id="transfer-target-class"
                    disabled={isChoiceExpired}
                    value={selectedTarget?.id ?? ''}
                    onChange={(e) => {
                      setSelectedTargetId(e.target.value)
                      setConfirmTransferStep(false)
                    }}
                    className="h-[44px] w-full rounded-[4px] border border-border-strong bg-bg-input px-[14px] font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-60"
                  >
                    {transferableClasses.map((cls) => {
                      const noticeCoursePrefix = notice.className.split('—')[0]?.trim().toLowerCase() ?? ''
                      const isSameCourse =
                        cls.courseName.trim().toLowerCase() === noticeCoursePrefix ||
                        notice.className.toLowerCase().includes(cls.courseName.trim().toLowerCase())
                      const tag = isSameCourse
                        ? '[Cùng khóa] '
                        : cls.sportName === notice.sportName
                          ? '[Cùng môn] '
                          : ''
                      return (
                        <option key={cls.id} value={cls.id}>
                          {tag}
                          {cls.name} ({cls.priceVnd === 0 ? 'Miễn phí' : formatVnd(cls.priceVnd)}) ·
                          Khai giảng {formatDateVn(cls.startDateIso)}
                        </option>
                      )
                    })}
                  </select>
                </div>

                {selectedTarget ? (
                  <div className="rounded-[4px] border border-border-subtle bg-[#0d0d0d] p-[14px]">
                    <p className="font-sans text-[13px] font-semibold text-text-primary">
                      {selectedTarget.name} · Coach {selectedTarget.coachName}
                    </p>
                    <p className="mt-[4px] font-sans text-[12px] text-text-secondary">
                      {selectedTarget.scheduleRuleLabel} · {selectedTarget.roomName} · Còn{' '}
                      {selectedTarget.capacity - selectedTarget.enrolledCount}/
                      {selectedTarget.capacity} chỗ
                    </p>
                  </div>
                ) : null}

                <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                  {priceDifference > 0 ? (
                    <>
                      Chênh lệch cần trả thêm qua VietQR:{' '}
                      <span className="font-semibold text-brand-orange">
                        +{formatVnd(priceDifference)}
                      </span>
                      . Đơn chênh lệch có hiệu lực 15 phút.
                    </>
                  ) : (
                    <>
                      Chênh lệch cần trả thêm:{' '}
                      <span className="font-semibold text-status-success">0 ₫ (Miễn phí)</span>.
                      Lớp mới có học phí bằng hoặc thấp hơn nên được chuyển ngay (không hoàn phần
                      chênh lệch).
                    </>
                  )}
                </p>
              </div>

              {confirmTransferStep && selectedTarget ? (
                <div className="flex flex-col gap-[10px] rounded-[4px] border border-brand-orange/40 bg-brand-orange/10 p-[14px]">
                  <p className="font-sans text-[13px] font-medium text-text-primary">
                    Xác nhận chuyển sang lớp <strong>{selectedTarget.name}</strong>
                    {priceDifference > 0
                      ? ` và thanh toán thêm ${formatVnd(priceDifference)} qua VietQR trong 15 phút`
                      : ' (miễn phí, không hoàn phần chênh lệch nếu thấp hơn)'}
                    ? Lựa chọn này không thể hoàn tác.
                  </p>
                  <div className="flex flex-wrap gap-[10px]">
                    <Button
                      type="button"
                      variant="primary"
                      disabled={isChoiceExpired}
                      onClick={() => void handleConfirmTransfer()}
                    >
                      ĐỒNG Ý CHUYỂN LỚP
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setConfirmTransferStep(false)}
                    >
                      QUAY LẠI
                    </Button>
                  </div>
                </div>
              ) : (
                <div>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!selectedTarget || isChoiceExpired}
                    onClick={() => {
                      setConfirmRefundStep(false)
                      setConfirmTransferStep(true)
                    }}
                  >
                    {priceDifference > 0
                      ? `CHUYỂN LỚP & TRẢ THÊM ${formatVnd(priceDifference)}`
                      : 'CHỌN CHUYỂN LỚP MIỄN PHÍ'}
                  </Button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </MemberPortalLayout>
  )
}
