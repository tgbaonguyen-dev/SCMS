import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { sendOtpApi } from '@/features/auth/api/authApi'
import { RegistrationFields } from '@/features/auth/components/RegistrationFields'
import { RegistrationOtpStep } from '@/features/auth/components/RegistrationOtpStep'
import type { RegisterOtpProfile } from '@/features/auth/hooks/useOtpStep'
import { validateRegisterInfo } from '@/features/auth/schemas/authFlowSchemas'
import {
  OTP_PURPOSE, type RegisterInfoValues, type RegisterInfoErrors,
  type SendOtpResponse,
} from '@/features/auth/types/auth.types'
import { isUnder16, validateEmergencyContact } from '@/features/members/schemas/memberProfileValidation'
import { ApiError, httpRequest } from '@/lib/http/httpClient'
import { normalizePhoneNumber } from '@/lib/validation/phone'

export interface DeskMember {
  id: number
  fullName: string
  memberCode: string
  email: string
}

interface DeskProfile extends RegisterOtpProfile {
  email: string
  emergencyContactName?: string
  emergencyContactPhone?: string
}

type RegistrationStep =
  | { name: 'profile' }
  | { name: 'otp'; profile: DeskProfile; meta: SendOtpResponse }
  | { name: 'verified'; profile: DeskProfile; token: string }

interface DeskRegistrationProps {
  busy: boolean
  setBusy: (value: boolean) => void
  onCreated: (member: DeskMember) => void
}

const emptyContact = { emergencyContactName: '', emergencyContactPhone: '' }

export function DeskRegistrationForm({ busy, setBusy, onCreated }: DeskRegistrationProps) {
  const [step, setStep] = useState<RegistrationStep>({ name: 'profile' })
  const [profile, setProfile] = useState<RegisterInfoValues>({
    fullName: '', email: '', gender: '', dateOfBirth: '', phone: '',
  })
  const [contact, setContact] = useState(emptyContact)
  const [errors, setErrors] = useState<RegisterInfoErrors & Partial<typeof emptyContact>>({})
  const [error, setError] = useState('')
  const minor = isUnder16(profile.dateOfBirth)

  function editProfile() {
    setError('')
    setStep({ name: 'profile' })
  }

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    const validation = validateRegisterInfo(profile)
    const fieldErrors = { ...validation.errors, ...validateEmergencyContact(contact, minor) }
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length || !profile.gender) return
    const normalized: DeskProfile = {
      email: validation.normalizedEmail, fullName: profile.fullName.trim(),
      dateOfBirth: profile.dateOfBirth, gender: profile.gender, phone: validation.normalizedPhone,
      ...(minor && {
        emergencyContactName: contact.emergencyContactName.trim(),
        emergencyContactPhone: normalizePhoneNumber(contact.emergencyContactPhone),
      }),
    }
    setBusy(true)
    try {
      const meta = await sendOtpApi({ ...normalized, purpose: OTP_PURPOSE.Register })
      setStep({ name: 'otp', profile: normalized, meta })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa gửi được mã xác thực.')
    } finally {
      setBusy(false)
    }
  }

  async function complete() {
    if (busy || step.name !== 'verified') return
    setBusy(true)
    setError('')
    try {
      const member = await httpRequest<DeskMember>('/api/members/register-on-behalf', {
        method: 'POST',
        body: {
          ...step.profile, gender: step.profile.gender.toUpperCase(),
          verificationToken: step.token,
        },
      })
      onCreated(member)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VERIFICATION_TOKEN_INVALID') editProfile()
      setError(err instanceof Error ? err.message : 'Chưa tạo được tài khoản học viên.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    {error && <p role="alert" className="text-status-danger">{error}</p>}
    {step.name === 'profile' && <form className="grid gap-4" onSubmit={sendCode}>
      <h2 className="text-xl font-bold">Tạo tài khoản học viên</h2>
      <p className="text-[13px] text-text-muted"><span className="text-brand-orange">*</span> Thông tin bắt buộc</p>
      <RegistrationFields values={profile} errors={errors} disabled={busy} onChange={(field, value) => {
        setProfile(previous => ({ ...previous, [field]: value }))
        if (field === 'dateOfBirth' && !isUnder16(value)) setContact(emptyContact)
        setErrors(previous => ({ ...previous, [field]: undefined }))
        setError('')
      }} />
      {minor && <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2">Người liên hệ khẩn cấp cho học viên dưới 16 tuổi</legend>
        <TextField label="Họ tên người liên hệ" required disabled={busy} value={contact.emergencyContactName}
          error={errors.emergencyContactName} onChange={event => {
            setContact({ ...contact, emergencyContactName: event.target.value })
            setErrors({ ...errors, emergencyContactName: undefined })
          }} />
        <TextField label="Số điện thoại người liên hệ" type="tel" required disabled={busy} value={contact.emergencyContactPhone}
          error={errors.emergencyContactPhone} onChange={event => {
            setContact({ ...contact, emergencyContactPhone: event.target.value })
            setErrors({ ...errors, emergencyContactPhone: undefined })
          }} />
      </fieldset>}
      <Button type="submit" isLoading={busy} loadingText="Đang gửi mã...">Gửi mã OTP</Button>
    </form>}
    {step.name === 'otp' && <RegistrationOtpStep
      email={step.profile.email} otpMeta={step.meta} registerProfile={step.profile}
      onVerified={token => setStep({ name: 'verified', profile: step.profile, token })}
      onBack={editProfile}
    />}
    {step.name === 'verified' && <>
      <p>Email của học viên đã được xác minh. Khi tạo tài khoản, hệ thống sẽ gửi mật khẩu tạm đến email này.</p>
      <Button isLoading={busy} onClick={complete}>Tạo tài khoản học viên</Button>
      <Button variant="secondary" disabled={busy} onClick={editProfile}>Sửa thông tin học viên</Button>
    </>}
  </>
}
