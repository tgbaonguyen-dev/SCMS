import { useId } from 'react'
import { TextField } from '@/components/ui/TextField'
import { GENDER, type RegisterInfoErrors, type RegisterInfoValues } from '@/features/auth/types/auth.types'
import { getMemberDobBounds } from '@/features/members/schemas/memberProfileValidation'
import { cn } from '@/utils/cn'
import { Select } from '@/components/ui/Select'

interface RegistrationFieldsProps {
  values: RegisterInfoValues
  errors: RegisterInfoErrors
  disabled: boolean
  onChange: <K extends keyof RegisterInfoValues>(field: K, value: RegisterInfoValues[K]) => void
}

export function RegistrationFields({ values, errors, disabled, onChange }: RegistrationFieldsProps) {
  const genderId = useId()
  const dobBounds = getMemberDobBounds()
  return (
    <>
      <TextField
        label="Họ và tên"
        required
        autoComplete="name"
        placeholder="Nguyễn Văn A"
        value={values.fullName}
        error={errors.fullName}
        disabled={disabled}
        onChange={(event) => onChange('fullName', event.target.value)}
      />

      <TextField
        label="Email (định danh duy nhất)"
        required
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="Nhập email (ví dụ: ten@example.com)"
        value={values.email}
        error={errors.email}
        disabled={disabled}
        onChange={(event) => onChange('email', event.target.value)}
      />

      {/* SRS UC01 Table 2-10 required fields: Date of Birth & Gender */}
      <div className="grid min-w-0 w-full grid-cols-1 gap-[16px] sm:grid-cols-2">
        <TextField
          label="Ngày sinh"
          required
          type="date" id="registration-birth"
          min={dobBounds.min}
          max={dobBounds.max}
          value={values.dateOfBirth}
          error={errors.dateOfBirth}
          disabled={disabled}
          className="[color-scheme:dark]"
          onChange={(event) => onChange('dateOfBirth', event.target.value)}
        />

        <div className="flex min-w-0 w-full flex-col items-start gap-[8px]">
          <label
            htmlFor={genderId}
            className="font-sans text-[13px] font-medium leading-[1.5] text-text-primary"
          >
            Giới tính
            <span aria-hidden="true" className="text-brand-orange">
              {' '}
              *
            </span>
          </label>
          <Select
            id={genderId} data-testid="registration-gender"
            required
            value={values.gender}
            disabled={disabled}
            aria-invalid={Boolean(errors.gender)}
            onChange={(event) =>
              onChange('gender', event.target.value as RegisterInfoValues['gender'])
            }
            className={cn(
              'w-full rounded-[4px] border bg-bg-surface px-[16px] py-[12px] font-sans text-[14px] leading-[1.55] transition-colors focus:outline-none',
              values.gender ? 'text-text-primary' : 'text-text-muted',
              errors.gender
                ? 'border-status-danger focus:border-status-danger'
                : 'border-border-strong focus:border-brand-orange',
            )}
          >
            <option value="">Chọn giới tính</option>
            <option value={GENDER.Male}>Nam</option>
            <option value={GENDER.Female}>Nữ</option>
            <option value={GENDER.Other}>Khác</option>
          </Select>
          {errors.gender && (
            <p role="alert" className="font-sans text-[12px] leading-[1.45] text-status-danger">
              {errors.gender}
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
        value={values.phone}
        error={errors.phone}
        disabled={disabled}
        onChange={(event) => onChange('phone', event.target.value)}
      />
    </>
  )
}
