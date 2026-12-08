import { useCallback, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { ROUTES } from '@/config/routes'
import { completeActivateApi, sendOtpApi } from '@/features/auth/api/authApi'
import { OtpVerificationStep } from '@/features/auth/components/OtpVerificationStep'
import { SetPasswordStep } from '@/features/auth/components/SetPasswordStep'
import { useOtpStep } from '@/features/auth/hooks/useOtpStep'
import { validateEmailStep, validateSetPassword } from '@/features/auth/schemas/authFlowSchemas'
import {
  LOGIN_BANNER_VARIANT,
  OTP_PURPOSE,
  type LoginBannerState,
  type SendOtpResponse,
  type SetPasswordErrors,
  type SetPasswordValues,
} from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { AuthCardLayout } from '@/layouts/AuthLayout/AuthCardLayout'
import { ApiError } from '@/lib/http/httpClient'

export interface ActivateAccountPageProps {
  initialEmail?: string
  onNavigate: (path: string, prefillEmail?: string) => void
}

type ActivateStep = 1 | 2 | 3

function ActivateOtpBridge({
  email,
  otpMeta,
  onVerified,
}: {
  email: string
  otpMeta: SendOtpResponse
  onVerified: (token: string) => void
}) {
  const otpState = useOtpStep({
    email,
    purpose: OTP_PURPOSE.Activate,
    initialOtpMeta: otpMeta,
    onVerified,
  })

  return (
    <OtpVerificationStep
      email={email}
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
 * Screen: A03 · Kích hoạt tài khoản do Lễ tân tạo (3 steps) | UC02 | Figma: 31:312, 31:337, 31:376
 */
export function ActivateAccountPage({
  initialEmail = '',
  onNavigate,
}: ActivateAccountPageProps) {
  const { setSession } = useAuth()
  const { showToast } = useToast()

  const [step, setStep] = useState<ActivateStep>(1)
  const [emailInput, setEmailInput] = useState(initialEmail)
  const [normalizedEmail, setNormalizedEmail] = useState('')
  const [emailError, setEmailError] = useState<string | undefined>()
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
  const [isCompleting, setIsCompleting] = useState(false)

  const handleStep1Submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setStep1Banner(null)

    const validation = validateEmailStep(emailInput)
    if (!validation.isValid) {
      setEmailError(validation.error)
      return
    }

    setEmailError(undefined)
    setIsSendingOtp(true)

    try {
      const meta = await sendOtpApi({
        email: validation.normalizedEmail,
        purpose: OTP_PURPOSE.Activate,
      })
      setNormalizedEmail(validation.normalizedEmail)
      setOtpMeta(meta)
      setStep(2)
    } catch (error) {
      if (error instanceof ApiError) {
        // UC02 Exc 2: Unregistered email -> redirect to UC01 with email prefilled
        if (error.code === 'EMAIL_NOT_REGISTERED') {
          showToast({
            variant: 'info',
            title: 'Email chưa được đăng ký',
            description: 'Chuyển sang màn hình Đăng ký mới với địa chỉ email đã điền sẵn.',
          })
          onNavigate(ROUTES.AUTH.REGISTER, validation.normalizedEmail)
          return
        }

        // UC02 Exc 3: Already active -> suggest Login & Forgot Password
        if (error.code === 'ACCOUNT_ALREADY_ACTIVE') {
          setStep1Banner({
            variant: LOGIN_BANNER_VARIANT.Info,
            title: 'Tài khoản đã được kích hoạt',
            description: 'Bạn có thể đăng nhập trực tiếp hoặc dùng chức năng Quên mật khẩu.',
            action: { label: 'Đăng nhập', actionType: 'login' },
            secondaryAction: { label: 'Quên mật khẩu', actionType: 'forgot-password' },
          })
          return
        }

        // UC02 Exc 4: Account locked
        if (error.code === 'ACCOUNT_LOCKED') {
          setStep1Banner({
            variant: LOGIN_BANNER_VARIANT.Error,
            title: 'Tài khoản đã bị khóa',
            description: 'Vui lòng liên hệ quầy lễ tân hoặc gọi 1900 6868 để được hỗ trợ.',
          })
          return
        }

        setStep1Banner({
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Không gửi được mã xác thực',
          description: error.message,
        })
      } else {
        setStep1Banner({
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Không gửi được mã xác thực',
          description: 'Vui lòng thử lại sau.',
        })
      }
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
    setIsCompleting(true)

    try {
      const session = await completeActivateApi({
        verificationToken,
        email: normalizedEmail,
        password: passwordValues.password,
        confirmPassword: passwordValues.confirmPassword,
      })

      setSession(session)
      showToast({
        variant: 'success',
        title: 'Kích hoạt tài khoản thành công',
        description:
          'Gói thành viên và lớp đã đăng ký tại quầy vẫn được giữ nguyên. Hãy bổ sung thêm thông tin trong Hồ sơ của tôi.',
      })
      onNavigate(ROUTES.MEMBER.PROFILE)
    } catch (error) {
      setStep3Banner({
        variant: LOGIN_BANNER_VARIANT.Error,
        title: 'Kích hoạt không thành công',
        description: error instanceof ApiError ? error.message : 'Vui lòng thử lại sau.',
      })
    } finally {
      setIsCompleting(false)
    }
  }, [normalizedEmail, onNavigate, passwordValues, setSession, showToast, verificationToken])

  const topRightConfig =
    step === 1
      ? { label: 'Quay lại Đăng nhập', action: () => onNavigate(ROUTES.AUTH.LOGIN) }
      : step === 2
        ? { label: 'Đổi email', action: () => setStep(1) }
        : { label: 'Quay lại', action: () => setStep(1) }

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
              KÍCH HOẠT TÀI KHOẢN
            </h1>
            <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
              Dành cho khách hàng được lễ tân tạo tài khoản tại quầy. Nhập email để nhận mã OTP.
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
              actionLabel={step1Banner.action?.label}
              onAction={
                step1Banner.action?.actionType === 'login'
                  ? () => onNavigate(ROUTES.AUTH.LOGIN)
                  : undefined
              }
              secondaryActionLabel={step1Banner.secondaryAction?.label}
              onSecondaryAction={
                step1Banner.secondaryAction?.actionType === 'forgot-password'
                  ? () => onNavigate(ROUTES.AUTH.FORGOT_PASSWORD)
                  : undefined
              }
            />
          )}

          <TextField
            label="Email đã đăng ký tại quầy"
            required
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="Nhập email (ví dụ: ten@example.com)"
            value={emailInput}
            error={emailError}
            disabled={isSendingOtp}
            onChange={(event) => {
              setEmailInput(event.target.value)
              setEmailError(undefined)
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
            GỬI MÃ OTP QUA EMAIL
          </Button>

          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
            Tài khoản chưa kích hoạt vẫn có thể mua gói và đăng ký lớp trực tiếp tại quầy.
          </p>
        </form>
      )}

      {step === 2 && otpMeta && (
        <ActivateOtpBridge
          email={normalizedEmail}
          otpMeta={otpMeta}
          onVerified={(token) => {
            setVerificationToken(token)
            setStep(3)
          }}
        />
      )}

      {step === 3 && (
        <SetPasswordStep
          email={normalizedEmail}
          heading="ĐẶT MẬT KHẨU"
          subtitleSuffix="đã xác minh thành công. Thiết lập mật khẩu để kích hoạt tài khoản."
          submitLabel="HOÀN TẤT KÍCH HOẠT"
          loadingLabel="ĐANG KÍCH HOẠT..."
          footerNote="Mã thành viên, gói thành viên và các lớp đã đăng ký tại quầy của bạn sẽ được giữ nguyên."
          values={passwordValues}
          fieldErrors={passwordErrors}
          banner={step3Banner}
          isSubmitting={isCompleting}
          onFieldChange={handlePasswordChange}
          onSubmit={() => {
            void handleStep3Submit()
          }}
        />
      )}
    </AuthCardLayout>
  )
}
