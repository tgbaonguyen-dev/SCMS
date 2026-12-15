import { HealthDeclarationSection } from '@/features/members/components/HealthDeclarationSection'
import { toHealthAnswers } from '@/features/members/schemas/healthDeclaration'
import type { MemberHealthDeclaration } from '@/features/members/types/memberProfile.types'
import { useCallback, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { RegistrationFields } from '@/features/auth/components/RegistrationFields'
import { ROUTES } from '@/config/routes'
import { completeRegisterApi, sendOtpApi } from '@/features/auth/api/authApi'
import { RegistrationOtpStep } from '@/features/auth/components/RegistrationOtpStep'
import { SetPasswordStep } from '@/features/auth/components/SetPasswordStep'
import {
  validateRegisterInfo,
  validateSetPassword,
} from '@/features/auth/schemas/authFlowSchemas'
import {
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

export interface RegisterPageProps {
  initialEmail?: string
  onNavigate: (path: string, prefillEmail?: string) => void
}

type RegisterStep = 1 | 2 | 3 | 4

const emptyHealth: MemberHealthDeclaration = { answers: {}, healthNotes: '' }

/**
 * Screen: A02 · Đăng ký tài khoản (4 steps) | UC01 | Figma: 31:208, 31:241, 31:280, 79:104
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

  const [health, setHealth] = useState(emptyHealth)
  const [passwordValues, setPasswordValues] = useState<SetPasswordValues>({
    password: '',
    confirmPassword: '',
  })
  const [passwordErrors, setPasswordErrors] = useState<SetPasswordErrors>({})
  const [aiConsent, setAiConsent] = useState(false)
  const [step4Banner, setStep4Banner] = useState<LoginBannerState | null>(null)
  const [isCompleting, setIsCompleting] = useState(false)

  const handleInfoChange = useCallback(
    <K extends keyof RegisterInfoValues>(field: K, value: RegisterInfoValues[K]) => {
      setHealth(emptyHealth)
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
    window.scrollTo(0, 0)
  }, [])

  const handlePasswordChange = useCallback((field: keyof SetPasswordValues, value: string) => {
    setPasswordValues((prev) => ({ ...prev, [field]: value }))
    setPasswordErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    setStep4Banner(null)
  }, [])

  const handleStep4Submit = useCallback(async () => {
    setStep4Banner(null)
    const validation = validateSetPassword(passwordValues)
    if (!validation.isValid) {
      setPasswordErrors(validation.errors)
      return
    }

    if (!infoValues.gender) return

    setPasswordErrors({})
    setIsCompleting(true)

    try {
      const answers = toHealthAnswers(health, infoValues.gender as Gender)
      const note = health.healthNotes.trim()
      const session = await completeRegisterApi({
        ...((answers.some(answer => answer !== null) || note) && {
          healthDeclaration: answers,
          healthNote: note || null,
        }),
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
      if (error instanceof ApiError && error.code === 'VERIFICATION_TOKEN_INVALID') {
        setVerificationToken('')
        setPasswordValues({ password: '', confirmPassword: '' })
        setAiConsent(false)
        setStep1Banner({
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Vui lòng xác minh lại email',
          description: 'Hãy gửi lại mã OTP. Khai báo được giữ tạm nếu bạn không sửa thông tin đăng ký.',
        })
        setStep(1)
        window.scrollTo(0, 0)
        return
      }
      setStep4Banner({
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
    health,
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
        : step === 4
          ? { label: 'Quay lại', action: () => { if (!isCompleting) setStep(3) } }
          : { label: 'Sửa thông tin', action: () => {
              setHealth(emptyHealth)
              setPasswordValues({ password: '', confirmPassword: '' })
              setAiConsent(false)
              setVerificationToken('')
              setPasswordErrors({})
              setStep4Banner(null)
              setStep(1)
            } }

  return (
    <AuthCardLayout wide={step === 3} topRightLabel={topRightConfig.label} onTopRightClick={topRightConfig.action}>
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
              Bước 1 / 4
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

          <RegistrationFields values={infoValues} errors={infoErrors} disabled={isSendingOtp} onChange={handleInfoChange} />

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
        <RegistrationOtpStep
          totalSteps={4}
          showDevHint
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

      {step === 3 && infoValues.gender && (
        <>
          <div className="flex w-full items-center justify-between gap-2">
            <p className="text-xs font-semibold text-brand-orange">Bước 3 / 4</p>
            <Button type="button" variant="secondary" onClick={() => {
              setHealth(emptyHealth)
              setStep(4)
              window.scrollTo(0, 0)
            }}>
              Bỏ qua
            </Button>
          </div>
          <HealthDeclarationSection
            gender={infoValues.gender}
            value={health}
            onChange={setHealth}
            hasHealthFlag={false}
            isSaving={false}
          />
          <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-border-divider pt-4">
            <p className="text-xs text-text-muted">Bạn có thể cập nhật khai báo sau trong Hồ sơ cá nhân.</p>
            <Button type="button" variant="primary" onClick={() => {
              setStep(4)
              window.scrollTo(0, 0)
            }}>
              Tiếp tục
            </Button>
          </div>
        </>
      )}

      {step === 4 && (
        <SetPasswordStep
          totalSteps={4}
          email={normalizedEmail}
          heading="ĐẶT MẬT KHẨU"
          subtitleSuffix="đã xác minh thành công. Thiết lập mật khẩu để hoàn tất đăng ký."
          submitLabel="HOÀN TẤT ĐĂNG KÝ"
          loadingLabel="ĐANG TẠO TÀI KHOẢN..."
          footerNote="Bằng việc đăng ký, bạn đồng ý với Điều khoản sử dụng của Kinetra."
          values={passwordValues}
          fieldErrors={passwordErrors}
          banner={step4Banner}
          isSubmitting={isCompleting}
          showAiConsent
          aiConsent={aiConsent}
          onAiConsentChange={setAiConsent}
          onFieldChange={handlePasswordChange}
          onSubmit={() => {
            void handleStep4Submit()
          }}
        />
      )}
    </AuthCardLayout>
  )
}
