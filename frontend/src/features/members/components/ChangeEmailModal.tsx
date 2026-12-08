import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { OtpInput } from '@/components/ui/OtpInput'
import { TextField } from '@/components/ui/TextField'
import { ApiError } from '@/lib/http/httpClient'
import { isValidEmail, isValidOtp } from '@/lib/validation/common'
import { formatMmSs } from '@/utils/format'
import { confirmChangeEmailApi, sendChangeEmailOtpApi } from '../api/memberProfileApi'

/** The endpoints are not implemented yet (SCMS-20): say so instead of showing a bare 404. */
function describeError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback
  if (error.status === 404 || error.status === 405) {
    return 'Chức năng đổi Email chưa khả dụng trên máy chủ. Email đăng nhập của bạn không thay đổi.'
  }
  return error.message
}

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

  const resetAndClose = useCallback(() => {
    // A request in flight may still change the account, so the dialog waits for its result.
    if (isSubmitting) return
    setSecondsLeft(0)
    setCooldownLeft(0)
    setDevOtpHint(undefined)
    setStep('form')
    setCurrentPassword('')
    setNewEmail('')
    setOtp('')
    setErrorMsg(null)
    onClose()
  }, [isSubmitting, onClose])

  // On window: focus drops to <body> when the focused button is disabled during a request.
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') resetAndClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, resetAndClose])

  if (!open) return null

  const handleSendOtp = async (event?: FormEvent) => {
    event?.preventDefault()
    if (isSubmitting) return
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
      setErrorMsg(describeError(error, 'Không gửi được mã xác thực, vui lòng thử lại sau.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmOtp = async (event: FormEvent) => {
    event.preventDefault()
    if (isSubmitting) return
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
          setAttemptsLeft((prev) => error.attemptsRemaining ?? Math.max(0, prev - 1))
        }
      }
      setErrorMsg(describeError(error, 'Xác minh OTP không thành công. Vui lòng thử lại.'))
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
      <div className="flex max-h-full w-full max-w-[520px] flex-col gap-[20px] overflow-y-auto rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[36px] py-[32px] shadow-2xl backdrop-blur-[8px]">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="change-email-modal-title"
            className="font-display text-[22px] leading-[1.25] font-bold uppercase text-text-primary"
          >
            ĐỔI EMAIL
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            disabled={isSubmitting}
            aria-label="Đóng hộp thoại"
            className="cursor-pointer font-sans text-[13px] font-medium text-text-muted hover:text-text-primary disabled:cursor-not-allowed"
          >
            Đóng
          </button>
        </div>

        <p className="font-sans text-[13px] leading-[1.5] font-medium text-brand-orange">
          * Thông tin bắt buộc · Email mới phải chưa từng đăng ký trên hệ thống.
        </p>

        {errorMsg ? (
          <InlineBanner variant="error" title="Không thể tiếp tục" description={errorMsg} />
        ) : null}

        {step === 'form' ? (
          <form onSubmit={(e) => void handleSendOtp(e)} className="flex flex-col gap-[16px]" noValidate>
            <TextField
              id="change-email-password"
              autoFocus
              name="currentPassword"
              type="password"
              label="Mật khẩu hiện tại"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Nhập mật khẩu để xác nhận chính chủ"
            />

            <TextField
              id="change-email-new"
              name="newEmail"
              type="email"
              label="Email mới"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Nhập email mới (ví dụ: moi@example.com)"
            />

            <p className="rounded-[4px] border border-border-subtle bg-[#0c0c0c] p-3 font-sans text-[12px] leading-[1.5] text-text-muted">
              Lưu ý: Ngay khi đổi Email thành công, mọi phiên đăng nhập hiện tại sẽ bị thu
              hồi và bạn cần đăng nhập lại bằng Email mới.
            </p>

            <div className="flex items-center justify-end gap-3 pt-1">
              <Button type="button" variant="secondary" onClick={resetAndClose} disabled={isSubmitting}>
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
                disabled={isSubmitting || (cooldownLeft > 0 && secondsLeft > 0 && attemptsLeft > 0)}
                onClick={() => void handleSendOtp()}
                className="cursor-pointer font-semibold text-brand-orange disabled:cursor-not-allowed disabled:text-text-muted"
              >
                {cooldownLeft > 0 && secondsLeft > 0 && attemptsLeft > 0
                  ? `Gửi lại mã (${cooldownLeft}s)`
                  : 'Gửi lại mã OTP mới'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                disabled={isSubmitting}
                onClick={() => {
                  setErrorMsg(null)
                  setStep('form')
                }}
              >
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
