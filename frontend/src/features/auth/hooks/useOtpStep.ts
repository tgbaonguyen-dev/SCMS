import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@/lib/http/httpClient'
import { isValidOtp } from '@/lib/validation/common'
import { sendOtpApi, verifyOtpApi } from '../api/authApi'
import {
  LOGIN_BANNER_VARIANT,
  type Gender,
  type LoginBannerState,
  type OtpPurpose,
  type SendOtpResponse,
} from '../types/auth.types'

export interface RegisterOtpProfile {
  fullName: string
  dateOfBirth: string
  gender: Gender
  phone?: string
}

interface UseOtpStepOptions {
  email: string
  purpose: OtpPurpose
  initialOtpMeta: SendOtpResponse
  registerProfile?: RegisterOtpProfile
  onVerified: (verificationToken: string) => void
}

/**
 * Shared OTP verification business logic (FR-1.3, UC01, UC02, UC05, Figma 31:241 & 79:104):
 * - 6 digits, 5-minute countdown (300s), 60-second resend cooldown, max 5 wrong attempts.
 * - Handles invalid OTP (remaining attempts), max attempts exhausted, and expiry states.
 */
export function useOtpStep({
  email,
  purpose,
  initialOtpMeta,
  registerProfile,
  onVerified,
}: UseOtpStepOptions) {
  const [otp, setOtp] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(initialOtpMeta.expiresInSeconds)
  const [resendCooldown, setResendCooldown] = useState(initialOtpMeta.resendCooldownSeconds)
  const [maxAttempts, setMaxAttempts] = useState(initialOtpMeta.maxAttempts)
  const [attemptsLeft, setAttemptsLeft] = useState(initialOtpMeta.maxAttempts)
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(initialOtpMeta.devOtpHint)

  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [inlineError, setInlineError] = useState<string | null>(null)
  const [errorBanner, setErrorBanner] = useState<LoginBannerState | null>(null)

  const isExpired = secondsLeft <= 0
  const isExhausted = attemptsLeft <= 0
  const isLocked = isExpired || isExhausted

  useEffect(() => {
    if (secondsLeft <= 0 && resendCooldown <= 0) return

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0))
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)

    return () => window.clearInterval(timer)
  }, [secondsLeft, resendCooldown])

  const handleOtpChange = useCallback((nextValue: string) => {
    const digitsOnly = nextValue.replace(/\D/g, '').slice(0, 6)
    setOtp(digitsOnly)
    setInlineError(null)
    setErrorBanner((prev) => (prev?.variant === LOGIN_BANNER_VARIANT.Error ? null : prev))
  }, [])

  const handleVerify = useCallback(async () => {
    if (isLocked || isVerifying) return

    if (!isValidOtp(otp)) {
      setInlineError('Vui lòng nhập đủ 6 chữ số mã xác thực OTP.')
      return
    }

    setInlineError(null)
    setErrorBanner(null)
    setIsVerifying(true)

    try {
      const response = await verifyOtpApi({ email, purpose, otp })
      onVerified(response.verificationToken)
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'OTP_MAX_ATTEMPTS') {
          setAttemptsLeft(0)
          setSecondsLeft(0)
          setResendCooldown(0)
          setErrorBanner({
            variant: LOGIN_BANNER_VARIANT.Error,
            title: 'Đã vượt quá 5 lần nhập sai OTP',
            description:
              'Mã OTP hiện tại đã bị vô hiệu hóa để bảo vệ tài khoản. Vui lòng yêu cầu gửi mã OTP mới.',
          })
          return
        }

        if (error.code === 'OTP_EXPIRED') {
          setSecondsLeft(0)
          setResendCooldown(0)
          setErrorBanner({
            variant: LOGIN_BANNER_VARIANT.Error,
            title: 'Mã xác thực đã hết hạn',
            description:
              'Mã OTP chỉ có hiệu lực trong 5 phút. Vui lòng yêu cầu gửi mã OTP mới để tiếp tục.',
          })
          return
        }

        if (error.code === 'OTP_INVALID') {
          const nextRemaining =
            typeof error.attemptsRemaining === 'number'
              ? error.attemptsRemaining
              : typeof error.retryAfterMinutes === 'number'
                ? error.retryAfterMinutes
                : Math.max(0, attemptsLeft - 1)
          setAttemptsLeft(nextRemaining)
          setInlineError(error.message)
          return
        }

        setErrorBanner({
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Xác minh OTP không thành công',
          description: error.message,
        })
      } else {
        setErrorBanner({
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Đã xảy ra lỗi không xác định',
          description: 'Vui lòng thử lại sau giây lát.',
        })
      }
    } finally {
      setIsVerifying(false)
    }
  }, [attemptsLeft, email, isLocked, isVerifying, onVerified, otp, purpose])

  const handleResend = useCallback(async () => {
    if (isResending || (!isLocked && resendCooldown > 0)) return

    setIsResending(true)
    setInlineError(null)
    setErrorBanner(null)

    try {
      const response = await sendOtpApi({
        email,
        purpose,
        ...(registerProfile ?? {}),
      })
      setOtp('')
      setSecondsLeft(response.expiresInSeconds)
      setResendCooldown(response.resendCooldownSeconds)
      setMaxAttempts(response.maxAttempts)
      setAttemptsLeft(response.maxAttempts)
      setDevOtpHint(response.devOtpHint)
      setErrorBanner({
        variant: LOGIN_BANNER_VARIANT.Info,
        title: 'Đã gửi lại mã OTP mới',
        description: 'Mã OTP cũ đã được hủy. Vui lòng kiểm tra hộp thư Email và nhập mã mới.',
      })
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Không gửi được mã xác thực, vui lòng thử lại sau.'
      setErrorBanner({
        variant: LOGIN_BANNER_VARIANT.Error,
        title: 'Không gửi được mã xác thực',
        description: message,
      })
    } finally {
      setIsResending(false)
    }
  }, [email, isLocked, isResending, purpose, registerProfile, resendCooldown])

  return {
    otp,
    secondsLeft,
    resendCooldown,
    maxAttempts,
    attemptsLeft,
    isExpired,
    isExhausted,
    isLocked,
    isVerifying,
    isResending,
    inlineError,
    errorBanner,
    devOtpHint,
    handleOtpChange,
    handleVerify,
    handleResend,
  }
}
