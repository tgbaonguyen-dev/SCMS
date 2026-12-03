import { useCallback, useState } from 'react'
import { ApiError } from '@/lib/http/httpClient'
import { loginApi } from '../api/authApi'
import { validateLoginForm } from '../schemas/loginSchema'
import {
  LOGIN_BANNER_VARIANT,
  type LoginBannerState,
  type LoginFieldErrors,
  type LoginFormValues,
  type LoginResponse,
} from '../types/auth.types'

interface UseLoginFormOptions {
  onSuccess?: (response: LoginResponse) => void
}

function mapLoginErrorToUi(error: unknown, emailDisplay: string): {
  banner?: LoginBannerState
  fieldErrors?: LoginFieldErrors
} {
  if (!(error instanceof ApiError)) {
    return {
      banner: {
        variant: LOGIN_BANNER_VARIANT.Error,
        title: 'Đã xảy ra lỗi không xác định',
        description: 'Vui lòng thử lại sau giây lát.',
      },
    }
  }

  switch (error.code) {
    // UC03 Exception 2: Wrong email or password (never disclose which field is wrong)
    case 'INVALID_CREDENTIALS':
    case 'HTTP_401':
      return {
        fieldErrors: {
          password: 'Email hoặc mật khẩu không đúng.',
        },
      }

    // UC03 Exception 3 & 4: Temporary lockout (5 failed attempts -> 15 min)
    case 'ACCOUNT_TEMP_LOCKED':
    case 'TEMP_LOCKED':
    case 'TOO_MANY_ATTEMPTS':
    case 'HTTP_423':
    case 'HTTP_429': {
      const minutes = error.retryAfterMinutes ?? 15
      return {
        banner: {
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Tài khoản tạm khóa đăng nhập',
          description: `Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau ${minutes} phút.`,
        },
      }
    }

    // UC03 Exception 5: Account created by receptionist, not activated yet
    case 'ACCOUNT_UNACTIVATED':
      return {
        banner: {
          variant: LOGIN_BANNER_VARIANT.Warning,
          title: 'Tài khoản chưa được kích hoạt',
          description:
            'Email này được lễ tân tạo tại quầy và chưa đặt mật khẩu. Vui lòng kích hoạt bằng mã OTP gửi qua Email.',
          action: {
            label: 'Kích hoạt tài khoản',
            actionType: 'activate',
          },
        },
      }

    // UC03 Exception 6 (Figma 79:81): Locked by Manager
    case 'ACCOUNT_LOCKED':
    case 'HTTP_403':
      return {
        banner: {
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Tài khoản đang bị tạm khóa',
          description: `Tài khoản ${emailDisplay || 'của bạn'} hiện đã bị khóa bởi Quản lý. Vui lòng liên hệ quầy lễ tân hoặc gọi 1900 6868 để được xác minh mở khóa.`,
        },
      }

    case 'NETWORK_ERROR':
      return {
        banner: {
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Không thể kết nối máy chủ',
          description:
            'Kiểm tra kết nối mạng hoặc trạng thái backend API và thử gửi lại. Dữ liệu bạn nhập vẫn được giữ nguyên.',
        },
      }

    default:
      return {
        banner: {
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Đăng nhập không thành công',
          description: error.message,
        },
      }
  }
}

export function useLoginForm(options: UseLoginFormOptions = {}) {
  const { onSuccess } = options
  const [values, setValues] = useState<LoginFormValues>({
    email: '',
    password: '',
  })
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({})
  const [banner, setBanner] = useState<LoginBannerState | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleFieldChange = useCallback((field: keyof LoginFormValues, nextValue: string) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }))
    setFieldErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    setBanner((prev) => (prev ? null : prev))
  }, [])

  const handleSubmit = useCallback(async () => {
    setBanner(null)

    const validation = validateLoginForm(values)
    if (!validation.isValid) {
      setFieldErrors(validation.errors)
      return
    }

    setFieldErrors({})
    setIsSubmitting(true)

    try {
      const response = await loginApi({
        email: validation.normalizedEmail,
        password: values.password,
      })

      if (response.mustChangePassword) {
        setBanner({
          variant: LOGIN_BANNER_VARIANT.Info,
          title: 'Yêu cầu đổi mật khẩu tạm',
          description: 'Tài khoản nhân sự cần đổi mật khẩu lần đầu trước khi vào trang làm việc.',
        })
      } else {
        setBanner({
          variant: LOGIN_BANNER_VARIANT.Success,
          title: 'Đăng nhập thành công',
          description: `Chào mừng ${response.user.fullName} quay lại Kinetra.`,
        })
      }

      onSuccess?.(response)
    } catch (error) {
      const mapped = mapLoginErrorToUi(error, values.email.trim())
      if (mapped.fieldErrors) {
        setFieldErrors(mapped.fieldErrors)
      }
      if (mapped.banner) {
        setBanner(mapped.banner)
      }
    } finally {
      setIsSubmitting(false)
    }
  }, [onSuccess, values])

  return {
    values,
    fieldErrors,
    banner,
    isSubmitting,
    handleFieldChange,
    handleSubmit,
    clearBanner: useCallback(() => setBanner(null), []),
  }
}
