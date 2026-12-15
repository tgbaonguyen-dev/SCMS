import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { RegistrationFields } from '@/features/auth/components/RegistrationFields'
import { validateRegisterInfo } from '@/features/auth/schemas/authFlowSchemas'
import type { RegisterInfoValues, RegisterInfoErrors } from '@/features/auth/types/auth.types'
import { isUnder16, validateEmergencyContact } from '@/features/members/schemas/memberProfileValidation'
import { httpRequest } from '@/lib/http/httpClient'
import { isValidEmail } from '@/lib/validation/common'
import { isValidVietnamPhone, normalizePhoneNumber } from '@/lib/validation/phone'

import type { MemberDirectoryItem } from '@/features/members/api/memberManagementApi'
interface DeskRegistrationProps {
  initialSearch?: string
  busy: boolean
  setBusy: (value: boolean) => void
  onCreated: (member: MemberDirectoryItem) => void
}

const emptyContact = { emergencyContactName: '', emergencyContactPhone: '' }

export function DeskRegistrationForm({ initialSearch = '', busy, setBusy, onCreated }: DeskRegistrationProps) {
  const [profile, setProfile] = useState<RegisterInfoValues>({
    fullName: '', gender: '', dateOfBirth: '',
    email: isValidEmail(initialSearch) ? initialSearch : '',
    phone: isValidVietnamPhone(initialSearch) ? normalizePhoneNumber(initialSearch) : '',
  })
  const [contact, setContact] = useState(emptyContact)
  const [errors, setErrors] = useState<RegisterInfoErrors & Partial<typeof emptyContact>>({})
  const [error, setError] = useState('')
  const minor = isUnder16(profile.dateOfBirth)

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    const validation = validateRegisterInfo(profile)
    const fieldErrors = { ...validation.errors, ...validateEmergencyContact(contact, minor) }
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length || !profile.gender) return
    const body = {
      email: validation.normalizedEmail, fullName: profile.fullName.trim(),
      dateOfBirth: profile.dateOfBirth, gender: profile.gender.toUpperCase(), phone: validation.normalizedPhone,
      ...(minor && {
        emergencyContactName: contact.emergencyContactName.trim(),
        emergencyContactPhone: normalizePhoneNumber(contact.emergencyContactPhone),
      }),
    }
    setBusy(true)
    try {
      const member = await httpRequest<MemberDirectoryItem>('/api/members/register-on-behalf', { method: 'POST', body })
      onCreated(member)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tạo được tài khoản học viên.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    {error && <p role="alert" className="text-status-danger">{error}</p>}
    <form noValidate className="grid min-w-0 max-w-full gap-4" onSubmit={register}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-text-primary">Tạo tài khoản học viên</h2>
        <p className="text-[13px] text-text-muted">
          <span className="text-brand-orange">*</span> Thông tin bắt buộc
        </p>
      </div>
      <RegistrationFields values={profile} errors={errors} disabled={busy} onChange={(field, value) => {
        setProfile(previous => ({ ...previous, [field]: value }))
        if (field === 'dateOfBirth' && !isUnder16(value)) setContact(emptyContact)
        setErrors(previous => ({ ...previous, [field]: undefined }))
        setError('')
      }} />
      {minor && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <fieldset className="grid min-w-0 max-w-full gap-4 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4 sm:grid-cols-2">
            <legend className="max-w-full whitespace-normal px-1 text-sm font-semibold text-text-primary">
              Người liên hệ khẩn cấp cho học viên dưới 16 tuổi
            </legend>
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
          </fieldset>
        </motion.div>
      )}
      <Button type="submit" className="max-w-full" isLoading={busy} loadingText="Đang lưu…">
        Tạo tài khoản học viên
      </Button>
    </form>
  </>
}
