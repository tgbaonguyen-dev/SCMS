import { useCallback, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { ROUTES } from '@/config/routes'
import { completeRegisterApi, sendOtpApi } from '@/features/auth/api/authApi'
import { OtpVerificationStep } from '@/features/auth/components/OtpVerificationStep'
import { SetPasswordStep } from '@/features/auth/components/SetPasswordStep'
import { useOtpStep, type RegisterOtpProfile } from '@/features/auth/hooks/useOtpStep'
import {
  validateRegisterInfo,
  validateSetPassword,
} from '@/features/auth/schemas/authFlowSchemas'
import {
  GENDER,
  LOGIN_BANNER_VARIANT,
  OTP_PURPOSE,
  type Gender,
  type LoginBannerState,
  type RegisterInfoErrors,
  type RegisterInfoValues,
  type SendOtpResponse,
  type SetPasswordErrors,
  type SetPasswordValues,
} from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { AuthCardLayout } from '@/layouts/AuthLayout/AuthCardLayout'
import { ApiError } from '@/lib/http/httpClient'
import { cn } from '@/utils/cn'

export interface RegisterPageProps {
  initialEmail?: string
  onNavigate: (path: string, prefillEmail?: string) => void
}

type RegisterStep = 1 | 2 | 3

interface RegisterOtpBridgeProps {
  email: string
  otpMeta: SendOtpResponse
  registerProfile: RegisterOtpProfile
  onVerified: (token: string) => void
}

function RegisterOtpBridge({
  email,
  otpMeta,
  registerProfile,
  onVerified,
}: RegisterOtpBridgeProps) {
  const otpState = useOtpStep({
    email,
    purpose: OTP_PURPOSE.Register,
    initialOtpMeta: otpMeta,
    registerProfile,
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
 * Screen: A02 · Đăng ký tài khoản (3 steps) | UC01 | Figma: 31:208, 31:241, 31:280, 79:104
 */
export function RegisterPage({ initialEmail = '', onNavigate }: RegisterPageProps) {
  const { setSession } = useAuth()
  const { showToast } = useToast()

  const [step, setStep] = useState<RegisterStep>(1)
  const [infoValues, setInfoValues] = useState<RegisterInfoValues>({
    fullName: '',
    email: initialEmail,
    dateOfBirth: '',
    gender: '',
    phone: '',
  })
  const [normalizedEmail, setNormalizedEmail] = useState('')
  const [normalizedPhone, setNormalizedPhone] = useState<string | undefined>(undefined)
  const [infoErrors, setInfoErrors] = useState<RegisterInfoErrors>({})
  const [step1Banner, setStep1Banner] = useState<LoginBannerState | null>(null)
  const [isSendingOtp, setIsSendingOtp] = useState(false)
  const [otpMeta, setOtpMeta] = useState<SendOtpResponse | null>(null)
  const [verificationToken, setVerificationToken] = useState('')

  const [passwordValues, setPasswordValues] = useState<SetPasswordValues>({
    password: '',
    confirmPassword: '',
  })
  const [passwordErrors, setPasswordErrors] = useState<SetPasswordErrors>({})
  const [aiConsent, setAiConsent] = useState(false)
  const [step3Banner, setStep3Banner] = useState<LoginBannerState | null>(null)
  const [isCompleting, setIsCompleting] = useState(false)

  const handleInfoChange = useCallback(
    <K extends keyof RegisterInfoValues>(field: K, value: RegisterInfoValues[K]) => {
      setInfoValues((prev) => ({ ...prev, [field]: value }))
      setInfoErrors((prev) => {
        if (!prev[field]) return prev
        const next = { ...prev }
        delete next[field]
        return next
      })
      setStep1Banner(null)
    },
    [],
  )

  const handleStep1Submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setStep1Banner(null)

    const validation = validateRegisterInfo(infoValues)
    if (!validation.isValid) {
      setInfoErrors(validation.errors)
      return
    }

    setInfoErrors({})
    setIsSendingOtp(true)

    try {
      const meta = await sendOtpApi({
        email: validation.normalizedEmail,
        purpose: OTP_PURPOSE.Register,
        fullName: infoValues.fullName.trim(),
        dateOfBirth: infoValues.dateOfBirth,
        gender: infoValues.gender as Gender,
        phone: validation.normalizedPhone,
      })
      setNormalizedEmail(validation.normalizedEmail)
      setNormalizedPhone(validation.normalizedPhone)
      setOtpMeta(meta)
      setStep(2)
    } catch (error) {
      if (error instanceof ApiError) {
        // UC01 Exc 3: Unactivated receptionist-created account -> redirect to UC02 with email prefilled
        if (error.code === 'ACCOUNT_UNACTIVATED' || error.code === 'EMAIL_UNACTIVATED') {
          showToast({
            variant: 'warning',
            title: 'Email đã được trung tâm đăng ký',
            description: 'Vui lòng kích hoạt tài khoản bằng mã OTP gửi qua Email.',
          })
          onNavigate(ROUTES.AUTH.ACTIVATE, validation.normalizedEmail)
          return
        }

        // UC01 Exc 2: Already active or locked -> suggest Login & Forgot Password
        if (error.code === 'EMAIL_ALREADY_REGISTERED') {
          setStep1Banner({
            variant: LOGIN_BANNER_VARIANT.Error,
            title: 'Email đã được đăng ký',
            description:
              'Email này đã thuộc một tài khoản Kinetra. Bạn có thể đăng nhập hoặc đặt lại mật khẩu.',
            action: { label: 'Đăng nhập ngay', actionType: 'login' },
            secondaryAction: { label: 'Quên mật khẩu', actionType: 'forgot-password' },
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

  const handleOtpVerified = useCallback((token: string) => {
    setVerificationToken(token)
    setStep(3)
  }, [])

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

    if (!infoValues.gender) return

    setPasswordErrors({})
    setIsCompleting(true)

    try {
      const session = await completeRegisterApi({
        verificationToken,
        fullName: infoValues.fullName.trim(),
        email: normalizedEmail,
        dateOfBirth: infoValues.dateOfBirth,
        gender: infoValues.gender as Gender,
        phone: normalizedPhone,
        password: passwordValues.password,
        confirmPassword: passwordValues.confirmPassword,
        aiConsent,
      })

      setSession(session)
      showToast({
        variant: 'success',
        title: `Chào mừng ${session.user.fullName} đến với Kinetra!`,
        description: session.user.memberCode
          ? `Tài khoản đã được tạo với mã thành viên ${session.user.memberCode}.`
          : 'Đăng ký tài khoản thành công.',
      })
      onNavigate(ROUTES.MEMBER.HOME)
    } catch (error) {
      setStep3Banner({
        variant: LOGIN_BANNER_VARIANT.Error,
        title: 'Hoàn tất đăng ký không thành công',
        description:
          error instanceof ApiError ? error.message : 'Vui lòng kiểm tra lại và thử gửi lại.',
      })
    } finally {
      setIsCompleting(false)
    }
  }, [
    aiConsent,
    infoValues,
    normalizedEmail,
    normalizedPhone,
    onNavigate,
    passwordValues,
    setSession,
    showToast,
    verificationToken,
  ])

  const topRightConfig =
    step === 1
      ? { label: 'Đã có tài khoản? Đăng nhập', action: () => onNavigate(ROUTES.AUTH.LOGIN) }
      : step === 2
        ? { label: 'Đổi email', action: () => setStep(1) }
        : { label: 'Quay lại', action: () => setStep(2) }

  return (
    <AuthCardLayout topRightLabel={topRightConfig.label} onTopRightClick={topRightConfig.action}>
      {step === 1 && (
        <form
          noValidate
          onSubmit={(event) => {
            void handleStep1Submit(event)
          }}
          className="flex w-full flex-col items-start gap-[20px]"
        >
          <div className="flex flex-col items-start gap-[6px]">
            <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
              Bước 1 / 3
            </p>
            <h1 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary sm:text-[32px]">
              TẠO TÀI KHOẢN MỚI
            </h1>
            <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
              Nhập email và thông tin cơ bản để nhận mã xác minh OTP qua Email.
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
            label="Họ và tên"
            required
            autoComplete="name"
            placeholder="Nguyễn Văn A"
            value={infoValues.fullName}
            error={infoErrors.fullName}
            disabled={isSendingOtp}
            onChange={(event) => handleInfoChange('fullName', event.target.value)}
          />

          <TextField
            label="Email (định danh duy nhất)"
            required
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="Nhập email (ví dụ: ten@example.com)"
            value={infoValues.email}
            error={infoErrors.email}
            disabled={isSendingOtp}
            onChange={(event) => handleInfoChange('email', event.target.value)}
          />

          {/* SRS UC01 Table 2-10 required fields: Date of Birth & Gender */}
          <div className="grid w-full grid-cols-1 gap-[16px] sm:grid-cols-2">
            <TextField
              label="Ngày sinh"
              required
              type="date"
              value={infoValues.dateOfBirth}
              error={infoErrors.dateOfBirth}
              disabled={isSendingOtp}
              className="[color-scheme:dark]"
              onChange={(event) => handleInfoChange('dateOfBirth', event.target.value)}
            />

            <div className="flex w-full flex-col items-start gap-[8px]">
              <label
                htmlFor="register-gender"
                className="font-sans text-[13px] font-medium leading-[1.5] text-text-primary"
              >
                Giới tính
                <span aria-hidden="true" className="text-brand-orange">
                  {' '}
                  *
                </span>
              </label>
              <select
                id="register-gender"
                value={infoValues.gender}
                disabled={isSendingOtp}
                aria-invalid={Boolean(infoErrors.gender)}
                onChange={(event) =>
                  handleInfoChange('gender', event.target.value as RegisterInfoValues['gender'])
                }
                className={cn(
                  'w-full rounded-[4px] border bg-bg-surface px-[16px] py-[12px] font-sans text-[14px] leading-[1.55] transition-colors focus:outline-none',
                  infoValues.gender ? 'text-text-primary' : 'text-text-muted',
                  infoErrors.gender
                    ? 'border-status-danger focus:border-status-danger'
                    : 'border-border-strong focus:border-brand-orange',
                )}
              >
                <option value="">Chọn giới tính</option>
                <option value={GENDER.Male}>Nam</option>
                <option value={GENDER.Female}>Nữ</option>
                <option value={GENDER.Other}>Khác</option>
              </select>
              {infoErrors.gender && (
                <p role="alert" className="font-sans text-[12px] leading-[1.45] text-status-danger">
                  {infoErrors.gender}
                </p>
              )}
            </div>
          </div>

          <TextField
            label="Số điện thoại liên hệ (tùy chọn)"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="Ví dụ: 0912 345 678 (để lễ tân liên hệ khi cần)"
            value={infoValues.phone}
            error={infoErrors.phone}
            disabled={isSendingOtp}
            onChange={(event) => handleInfoChange('phone', event.target.value)}
          />

          <Button
            type="submit"
            variant="primary"
            fullWidth
            isLoading={isSendingOtp}
            loadingText="ĐANG GỬI MÃ OTP..."
          >
            TIẾP TỤC · GỬI MÃ OTP
          </Button>

          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
            Mã OTP gửi qua Email có hiệu lực trong 5 phút.
          </p>
        </form>
      )}

      {step === 2 && otpMeta && infoValues.gender && (
        <RegisterOtpBridge
          email={normalizedEmail}
          otpMeta={otpMeta}
          registerProfile={{
            fullName: infoValues.fullName.trim(),
            dateOfBirth: infoValues.dateOfBirth,
            gender: infoValues.gender as Gender,
            phone: normalizedPhone,
          }}
          onVerified={handleOtpVerified}
        />
      )}

      {step === 3 && (
        <SetPasswordStep
          email={normalizedEmail}
          heading="ĐẶT MẬT KHẨU"
          subtitleSuffix="đã xác minh thành công. Thiết lập mật khẩu để hoàn tất đăng ký."
          submitLabel="HOÀN TẤT ĐĂNG KÝ"
          loadingLabel="ĐANG TẠO TÀI KHOẢN..."
          footerNote="Bằng việc đăng ký, bạn đồng ý với Điều khoản sử dụng của Kinetra."
          values={passwordValues}
          fieldErrors={passwordErrors}
          banner={step3Banner}
          isSubmitting={isCompleting}
          showAiConsent
          aiConsent={aiConsent}
          onAiConsentChange={setAiConsent}
          onFieldChange={handlePasswordChange}
          onSubmit={() => {
            void handleStep3Submit()
          }}
        />
      )}
    </AuthCardLayout>
  )
}
