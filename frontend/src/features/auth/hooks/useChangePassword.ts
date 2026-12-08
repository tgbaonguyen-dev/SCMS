import { useCallback, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { changePasswordApi } from '../api/authApi'
import { validateChangePassword } from '../schemas/authFlowSchemas'
import {
  LOGIN_BANNER_VARIANT,
  type ChangePasswordErrors,
  type ChangePasswordValues,
  type LoginBannerState,
} from '../types/auth.types'

interface UseChangePasswordOptions {
  onSuccess?: () => void
}

/**
 * UC06 — Change password hook (handles normal flow & forced first-time staff login).
 */
export function useChangePassword({ onSuccess }: UseChangePasswordOptions = {}) {
  const { markPasswordChanged } = useAuth()
  const { showToast } = useToast()

  const [values, setValues] = useState<ChangePasswordValues>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [fieldErrors, setFieldErrors] = useState<ChangePasswordErrors>({})
  const [banner, setBanner] = useState<LoginBannerState | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleFieldChange = useCallback((field: keyof ChangePasswordValues, nextValue: string) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }))
    setFieldErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    setBanner(null)
  }, [])

  const handleSubmit = useCallback(async () => {
    setBanner(null)
    const validation = validateChangePassword(values)
    if (!validation.isValid) {
      setFieldErrors(validation.errors)
      return
    }

    setFieldErrors({})
    setIsSubmitting(true)

    try {
      await changePasswordApi({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
      })

      markPasswordChanged()
      setValues({ currentPassword: '', newPassword: '', confirmPassword: '' })
      showToast({
        variant: 'success',
        title: 'Đổi mật khẩu thành công',
        description: 'Các phiên đăng nhập trên thiết bị khác đã được thu hồi an toàn.',
      })
      onSuccess?.()
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'INVALID_CURRENT_PASSWORD') {
          setFieldErrors({ currentPassword: 'Mật khẩu hiện tại không đúng.' })
          return
        }
        if (error.code === 'PASSWORD_UNCHANGED') {
          setFieldErrors({ newPassword: 'Mật khẩu mới phải khác mật khẩu hiện tại.' })
          return
        }
        setBanner({
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Đổi mật khẩu không thành công',
          description: error.message,
        })
      } else {
        setBanner({
          variant: LOGIN_BANNER_VARIANT.Error,
          title: 'Đã xảy ra lỗi không xác định',
          description: 'Vui lòng thử lại sau giây lát.',
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }, [markPasswordChanged, onSuccess, showToast, values])

  return {
    values,
    fieldErrors,
    banner,
    isSubmitting,
    handleFieldChange,
    handleSubmit,
  }
}
