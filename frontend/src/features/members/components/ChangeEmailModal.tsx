import { useEffect, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { OtpInput } from '@/components/ui/OtpInput'
import { TextField } from '@/components/ui/TextField'
import { ApiError } from '@/lib/http/httpClient'
import { isValidEmail, isValidOtp } from '@/lib/validation/common'
import { formatMmSs } from '@/utils/format'
import { confirmChangeEmailApi, sendChangeEmailOtpApi } from '../api/memberProfileApi'

export interface ChangeEmailModalProps {
  open: boolean
  currentEmail: string
  onClose: () => void
  onEmailChanged: (newEmail: string) => void
}

/**
 * Screen: M03 · Đổi Email đăng nhập (Modal) | UC08, FR-1.18, NFR-14 | Figma: 04 · Role — Member (36:186)
 */
export function ChangeEmailModal({
  open,
  currentEmail,
  onClose,
  onEmailChanged,
}: ChangeEmailModalProps) {
  const [step, setStep] = useState<'form' | 'otp'>('form')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [cooldownLeft, setCooldownLeft] = useState(0)
  const [attemptsLeft, setAttemptsLeft] = useState(5)
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    if (step !== 'otp') return
    if (secondsLeft <= 0 && cooldownLeft <= 0) return

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0))
      setCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)

    return () => window.clearInterval(timer)
  }, [cooldownLeft, open, secondsLeft, step])

  if (!open) return null

  const resetAndClose = () => {
    setStep('form')
    setCurrentPassword('')
    setNewEmail('')
    setOtp('')
    setErrorMsg(null)
    onClose()
  }

  const handleSendOtp = async (event?: FormEvent) => {
    event?.preventDefault()
    setErrorMsg(null)

    if (!currentPassword) {
      setErrorMsg('Vui lòng nhập mật khẩu hiện tại để xác thực danh tính.')
      return
    }
    const trimmedEmail = newEmail.trim().toLowerCase()
    if (!isValidEmail(trimmedEmail)) {
      setErrorMsg('Định dạng Email mới không hợp lệ.')
      return
    }
    if (trimmedEmail === currentEmail.trim().toLowerCase()) {
      setErrorMsg('Email mới phải khác Email đăng nhập hiện tại.')
      return
    }

    setIsSubmitting(true)
    try {
      const res = await sendChangeEmailOtpApi({
        currentPassword,
        newEmail: trimmedEmail,
      })
      setOtp('')
      setSecondsLeft(res.expiresInSeconds)
      setCooldownLeft(res.resendCooldownSeconds)
      setAttemptsLeft(res.maxAttempts)
      setDevOtpHint(res.devOtpHint)
      setStep('otp')
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Không gửi được mã xác thực, vui lòng thử lại sau.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmOtp = async (event: FormEvent) => {
    event.preventDefault()
    setErrorMsg(null)

    if (secondsLeft <= 0) {
      setErrorMsg('Mã xác thực đã hết hạn (5 phút). Vui lòng bấm Gửi lại mã.')
      return
    }
    if (attemptsLeft <= 0) {
      setErrorMsg('Đã vượt quá 5 lần nhập sai. Vui lòng bấm Gửi lại mã mới.')
      return
    }
    if (!isValidOtp(otp)) {
      setErrorMsg('Vui lòng nhập đủ 6 chữ số mã OTP.')
      return
    }

    setIsSubmitting(true)
    try {
      const normalized = newEmail.trim().toLowerCase()
      await confirmChangeEmailApi({
        newEmail: normalized,
        otpCode: otp,
      })
      onEmailChanged(normalized)
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'OTP_MAX_ATTEMPTS') {
          setAttemptsLeft(0)
          setCooldownLeft(0)
        } else if (error.code === 'OTP_INVALID') {
          setAttemptsLeft((prev) => Math.max(0, prev - 1))
        }
        setErrorMsg(error.message)
      } else {
        setErrorMsg('Xác minh OTP không thành công. Vui lòng thử lại.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-email-modal-title"
    >
      <div className="flex w-full max-w-[480px] flex-col gap-[18px] rounded-[4px] border border-border-strong bg-[#121212] p-[28px] shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="font-sans text-[11px] font-semibold tracking-[0.44px] text-brand-orange uppercase">
              UC08 · BẢO MẬT TÀI KHOẢN
            </span>
            <h2
              id="change-email-modal-title"
              className="font-display text-[22px] font-bold uppercase text-text-primary"
            >
              ĐỔI EMAIL ĐĂNG NHẬP
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Đóng hộp thoại"
            className="cursor-pointer font-sans text-[18px] text-text-muted hover:text-text-primary"
          >
            ✕
          </button>
        </div>

        {errorMsg ? (
          <InlineBanner variant="error" title="Không thể tiếp tục" description={errorMsg} />
        ) : null}

        {step === 'form' ? (
          <form onSubmit={(e) => void handleSendOtp(e)} className="flex flex-col gap-[16px]" noValidate>
            <p className="font-sans text-[13px] leading-[1.55] text-text-secondary">
              Email hiện tại: <strong className="text-text-primary">{currentEmail}</strong>. Mã OTP 6
              số sẽ được gửi tới Email mới để xác minh quyền sở hữu (FR-1.18).
            </p>

            <TextField
              id="change-email-password"
              name="currentPassword"
              type="password"
              label="Mật khẩu hiện tại"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Nhập mật khẩu đăng nhập hiện tại"
            />

            <TextField
              id="change-email-new"
              name="newEmail"
              type="email"
              label="Email đăng nhập mới"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="nhap.email.moi@example.com"
            />

            <p className="rounded-[4px] border border-border-subtle bg-[#0c0c0c] p-3 font-sans text-[12px] leading-[1.5] text-text-muted">
              Lưu ý (NFR-14): Ngay khi đổi Email thành công, mọi phiên đăng nhập hiện tại sẽ bị thu
              hồi và bạn cần đăng nhập lại bằng Email mới.
            </p>

            <div className="flex items-center justify-end gap-3 pt-1">
              <Button type="button" variant="secondary" onClick={resetAndClose}>
                HỦY
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={isSubmitting}
                loadingText="ĐANG GỬI OTP..."
              >
                GỬI MÃ XÁC THỰC
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={(e) => void handleConfirmOtp(e)} className="flex flex-col gap-[16px]" noValidate>
            <p className="font-sans text-[13px] leading-[1.55] text-text-secondary">
              Nhập mã OTP 6 chữ số đã gửi tới{' '}
              <strong className="text-brand-orange">{newEmail.trim().toLowerCase()}</strong>. Hiệu
              lực còn <strong className="text-text-primary">{formatMmSs(secondsLeft)}</strong>.
            </p>

            {devOtpHint ? (
              <div className="rounded-[4px] border border-status-info/40 bg-status-info/10 px-3 py-2 font-sans text-[12px] text-status-info">
                Mã OTP giả lập (DEV): <strong>{devOtpHint}</strong> (mật khẩu mẫu: Matkhau2026)
              </div>
            ) : null}

            <OtpInput value={otp} onChange={setOtp} disabled={secondsLeft <= 0 || attemptsLeft <= 0} />

            <div className="flex items-center justify-between font-sans text-[12px] text-text-muted">
              <span>Số lần thử còn lại: {attemptsLeft}/5</span>
              <button
                type="button"
                disabled={cooldownLeft > 0 && secondsLeft > 0 && attemptsLeft > 0}
                onClick={() => void handleSendOtp()}
                className="cursor-pointer font-semibold text-brand-orange disabled:cursor-not-allowed disabled:text-text-muted"
              >
                {cooldownLeft > 0 && secondsLeft > 0 && attemptsLeft > 0
                  ? `Gửi lại mã (${cooldownLeft}s)`
                  : 'Gửi lại mã OTP mới'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={() => setStep('form')}>
                ĐỔI ĐỊA CHỈ KHÁC
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={isSubmitting}
                loadingText="ĐANG XÁC NHẬN..."
                disabled={secondsLeft <= 0 || attemptsLeft <= 0}
              >
                XÁC NHẬN ĐỔI EMAIL
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
