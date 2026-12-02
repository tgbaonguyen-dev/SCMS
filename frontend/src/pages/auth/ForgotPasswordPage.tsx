import { useCallback, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { ROUTES } from '@/config/routes'
import { resetPasswordApi, sendOtpApi } from '@/features/auth/api/authApi'
import { OtpVerificationStep } from '@/features/auth/components/OtpVerificationStep'
import { SetPasswordStep } from '@/features/auth/components/SetPasswordStep'
import { useOtpStep } from '@/features/auth/hooks/useOtpStep'
import { validatePhoneStep, validateSetPassword } from '@/features/auth/schemas/authFlowSchemas'
import {
  LOGIN_BANNER_VARIANT,
  OTP_PURPOSE,
  type LoginBannerState,
  type SendOtpResponse,
  type SetPasswordErrors,
  type SetPasswordValues,
} from '@/features/auth/types/auth.types'
import { useToast } from '@/hooks/useToast'
import { AuthCardLayout } from '@/layouts/AuthLayout/AuthCardLayout'
import { ApiError } from '@/lib/http/httpClient'

export interface ForgotPasswordPageProps {
  onNavigate: (path: string) => void
}

type ForgotStep = 1 | 2 | 3

function ForgotOtpBridge({
  phone,
  otpMeta,
  onVerified,
}: {
  phone: string
  otpMeta: SendOtpResponse
  onVerified: (token: string) => void
}) {
  const otpState = useOtpStep({
    phone,
    purpose: OTP_PURPOSE.ForgotPassword,
    initialOtpMeta: otpMeta,
    onVerified,
  })

  return (
    <OtpVerificationStep
      phone={phone}
      otp={otpState.otp}
      secondsLeft={otpState.secondsLeft}
      resendCooldown={otpState.resendCooldown}
      attemptsLeft={otpState.attemptsLeft}
      maxAttempts={otpState.maxAttempts}
      isExpired={otpState.isExpired}
      isExhausted={otpState.isExhausted}
      isLocked={otpState.isLocked}
      isVerifying={otpState.isVerifying}
      isResending={otpState.isResending}
      inlineError={otpState.inlineError}
      errorBanner={otpState.errorBanner}
      infoNotice="Nếu số điện thoại đã đăng ký và đang hoạt động, mã xác thực 6 chữ số sẽ được gửi qua SMS."
      devOtpHint={otpState.devOtpHint}
      onOtpChange={otpState.handleOtpChange}
      onVerify={() => {
        void otpState.handleVerify()
      }}
      onResend={() => {
        void otpState.handleResend()
      }}
    />
  )
}

/**
 * Screen: A04 · Quên mật khẩu (3 steps) | UC05 | Figma: 31:405, 31:430, 31:469
 */
export function ForgotPasswordPage({ onNavigate }: ForgotPasswordPageProps) {
  const { showToast } = useToast()

  const [step, setStep] = useState<ForgotStep>(1)
  const [phoneInput, setPhoneInput] = useState('')
  const [normalizedPhone, setNormalizedPhone] = useState('')
  const [phoneError, setPhoneError] = useState<string | undefined>()
  const [step1Banner, setStep1Banner] = useState<LoginBannerState | null>(null)
  const [isSendingOtp, setIsSendingOtp] = useState(false)
  const [otpMeta, setOtpMeta] = useState<SendOtpResponse | null>(null)
  const [verificationToken, setVerificationToken] = useState('')

  const [passwordValues, setPasswordValues] = useState<SetPasswordValues>({
    password: '',
    confirmPassword: '',
  })
  const [passwordErrors, setPasswordErrors] = useState<SetPasswordErrors>({})
  const [step3Banner, setStep3Banner] = useState<LoginBannerState | null>(null)
  const [isResetting, setIsResetting] = useState(false)

  const handleStep1Submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setStep1Banner(null)

    const validation = validatePhoneStep(phoneInput)
    if (!validation.isValid) {
      setPhoneError(validation.error)
      return
    }

    setPhoneError(undefined)
    setIsSendingOtp(true)

    try {
      const meta = await sendOtpApi({
        phone: validation.normalizedPhone,
        purpose: OTP_PURPOSE.ForgotPassword,
      })
      setNormalizedPhone(validation.normalizedPhone)
      setOtpMeta(meta)
      setStep(2)
    } catch (error) {
      setStep1Banner({
        variant: LOGIN_BANNER_VARIANT.Error,
        title: 'Không thể gửi yêu cầu',
        description:
          error instanceof ApiError
            ? error.message
            : 'Không thể kết nối máy chủ, vui lòng thử lại sau.',
      })
    } finally {
      setIsSendingOtp(false)
    }
  }

  const handlePasswordChange = useCallback((field: keyof SetPasswordValues, value: string) => {
    setPasswordValues((prev) => ({ ...prev, [field]: value }))
    setPasswordErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    setStep3Banner(null)
  }, [])

  const handleStep3Submit = useCallback(async () => {
    setStep3Banner(null)
    const validation = validateSetPassword(passwordValues)
    if (!validation.isValid) {
      setPasswordErrors(validation.errors)
      return
    }

    setPasswordErrors({})
    setIsResetting(true)

    try {
      await resetPasswordApi({
        verificationToken,
        phone: normalizedPhone,
        newPassword: passwordValues.password,
      })

      showToast({
        variant: 'success',
        title: 'Đặt lại mật khẩu thành công',
        description:
          'Mọi phiên đăng nhập cũ đã bị thu hồi. Vui lòng đăng nhập bằng mật khẩu mới.',
      })
      onNavigate(ROUTES.AUTH.LOGIN)
    } catch (error) {
      setStep3Banner({
        variant: LOGIN_BANNER_VARIANT.Error,
        title: 'Đặt lại mật khẩu không thành công',
        description: error instanceof ApiError ? error.message : 'Vui lòng thử lại sau.',
      })
    } finally {
      setIsResetting(false)
    }
  }, [normalizedPhone, onNavigate, passwordValues, showToast, verificationToken])

  const topRightConfig =
    step === 1
      ? { label: 'Quay lại Đăng nhập', action: () => onNavigate(ROUTES.AUTH.LOGIN) }
      : step === 2
        ? { label: 'Đổi số điện thoại', action: () => setStep(1) }
        : { label: 'Quay lại', action: () => setStep(2) }

  return (
    <AuthCardLayout topRightLabel={topRightConfig.label} onTopRightClick={topRightConfig.action}>
      {step === 1 && (
        <form
          noValidate
          onSubmit={(event) => {
            void handleStep1Submit(event)
          }}
          className="flex w-full flex-col items-start gap-[22px]"
        >
          <div className="flex flex-col items-start gap-[6px]">
            <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
              Bước 1 / 3
            </p>
            <h1 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary sm:text-[32px]">
              QUÊN MẬT KHẨU
            </h1>
            <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
              Nhập số điện thoại gắn với tài khoản của bạn để nhận mã OTP đặt lại mật khẩu.
            </p>
            <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
              <span className="text-brand-orange">*</span> Thông tin bắt buộc
            </p>
          </div>

          {step1Banner && (
            <InlineBanner
              variant={step1Banner.variant}
              title={step1Banner.title}
              description={step1Banner.description}
            />
          )}

          <TextField
            label="Số điện thoại tài khoản"
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="Nhập số điện thoại (ví dụ: 0912 345 678)"
            value={phoneInput}
            error={phoneError}
            disabled={isSendingOtp}
            onChange={(event) => {
              setPhoneInput(event.target.value)
              setPhoneError(undefined)
              setStep1Banner(null)
            }}
          />

          <Button
            type="submit"
            variant="primary"
            fullWidth
            isLoading={isSendingOtp}
            loadingText="ĐANG GỬI MÃ OTP..."
          >
            GỬI MÃ OTP SMS
          </Button>

          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
            Mất số điện thoại cũ? Mang CCCD đến quầy lễ tân để được hỗ trợ đổi SĐT mới.
          </p>
        </form>
      )}

      {step === 2 && otpMeta && (
        <ForgotOtpBridge
          phone={normalizedPhone}
          otpMeta={otpMeta}
          onVerified={(token) => {
            setVerificationToken(token)
            setStep(3)
          }}
        />
      )}

      {step === 3 && (
        <SetPasswordStep
          phone={normalizedPhone}
          heading="ĐẶT MẬT KHẨU MỚI"
          subtitleSuffix="đã xác minh thành công. Thiết lập mật khẩu mới để khôi phục quyền truy cập."
          submitLabel="ĐẶT LẠI MẬT KHẨU"
          loadingLabel="ĐANG CẬP NHẬT..."
          footerNote="Sau khi đặt lại mật khẩu thành công, mọi phiên đăng nhập cũ trên tất cả thiết bị sẽ bị thu hồi."
          values={passwordValues}
          fieldErrors={passwordErrors}
          banner={step3Banner}
          isSubmitting={isResetting}
          onFieldChange={handlePasswordChange}
          onSubmit={() => {
            void handleStep3Submit()
          }}
        />
      )}
    </AuthCardLayout>
  )
}
