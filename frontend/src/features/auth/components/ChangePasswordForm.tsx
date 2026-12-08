import type { FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import type {
  ChangePasswordErrors,
  ChangePasswordValues,
  LoginBannerState,
} from '../types/auth.types'

export interface ChangePasswordFormProps {
  isForcedFirstLogin: boolean
  values: ChangePasswordValues
  fieldErrors: ChangePasswordErrors
  banner: LoginBannerState | null
  isSubmitting: boolean
  onFieldChange: (field: keyof ChangePasswordValues, value: string) => void
  onSubmit: () => void
}

/**
 * Presentational Change Password Form (A05 · UC06):
 * - Normal mode matches Figma 29:313
 * - Forced first-time staff login mode matches Figma 79:133
 */
export function ChangePasswordForm({
  isForcedFirstLogin,
  values,
  fieldErrors,
  banner,
  isSubmitting,
  onFieldChange,
  onSubmit,
}: ChangePasswordFormProps) {
  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form
      noValidate
      onSubmit={handleFormSubmit}
      className="flex w-full flex-col items-start gap-[20px]"
    >
      <div className="flex flex-col items-start gap-[6px]">
        {!isForcedFirstLogin && (
          <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
            Bảo mật tài khoản · Bắt buộc ở lần đăng nhập đầu của nhân sự
          </p>
        )}
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary sm:text-[32px]">
          {isForcedFirstLogin ? 'ĐỔI MẬT KHẨU BẮT BUỘC' : 'ĐỔI MẬT KHẨU'}
        </h1>
        <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
          {isForcedFirstLogin
            ? 'Tài khoản nhân sự do Quản lý tạo cần đổi mật khẩu mặc định trước khi truy cập hệ thống.'
            : 'Nhập mật khẩu hiện tại (hoặc mật khẩu tạm được cấp) và thiết lập mật khẩu mới để tiếp tục sử dụng hệ thống.'}
        </p>
        {!isForcedFirstLogin && (
          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
            <span className="text-brand-orange">*</span> Thông tin bắt buộc
          </p>
        )}
      </div>

      {isForcedFirstLogin && (
        <InlineBanner
          variant="warning"
          title="Yêu cầu bảo mật tài khoản nhân sự"
          description="Các mục menu khác tạm ẩn cho đến khi bạn thiết lập mật khẩu mới (tối thiểu 8 ký tự, gồm chữ và số)."
        />
      )}

      {banner && (
        <InlineBanner
          variant={banner.variant}
          title={banner.title}
          description={banner.description}
        />
      )}

      <TextField
        label={isForcedFirstLogin ? 'Mật khẩu tạm thời hiện tại' : 'Mật khẩu hiện tại'}
        required
        type="password"
        autoComplete="current-password"
        placeholder="Nhập mật khẩu đang dùng"
        value={values.currentPassword}
        error={fieldErrors.currentPassword}
        disabled={isSubmitting}
        onChange={(event) => onFieldChange('currentPassword', event.target.value)}
      />

      <TextField
        label="Mật khẩu mới"
        required
        type="password"
        autoComplete="new-password"
        placeholder={
          isForcedFirstLogin
            ? 'Tối thiểu 8 ký tự, gồm chữ và số'
            : 'Tối thiểu 8 ký tự, không trùng mật khẩu cũ'
        }
        value={values.newPassword}
        error={fieldErrors.newPassword}
        disabled={isSubmitting}
        onChange={(event) => onFieldChange('newPassword', event.target.value)}
      />

      <TextField
        label="Xác nhận mật khẩu mới"
        required
        type="password"
        autoComplete="new-password"
        placeholder="Nhập lại mật khẩu mới"
        value={values.confirmPassword}
        error={fieldErrors.confirmPassword}
        disabled={isSubmitting}
        onChange={(event) => onFieldChange('confirmPassword', event.target.value)}
      />

      <Button
        type="submit"
        variant="primary"
        fullWidth
        isLoading={isSubmitting}
        loadingText="ĐANG CẬP NHẬT..."
      >
        {isForcedFirstLogin ? 'CẬP NHẬT & VÀO HỆ THỐNG' : 'LƯU MẬT KHẨU MỚI'}
      </Button>

      {isForcedFirstLogin ? (
        <p className="font-sans text-[12px] font-normal leading-[1.45] text-text-muted">
          <span className="text-brand-orange">*</span> Thông tin bắt buộc
        </p>
      ) : (
        <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
          Sau khi đổi mật khẩu thành công, các phiên đăng nhập cũ trên thiết bị khác sẽ tự động đăng
          xuất.
        </p>
      )}
    </form>
  )
}
