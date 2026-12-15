import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { RegistrationFields } from '@/features/auth/components/RegistrationFields'
import { validateRegisterInfo } from '@/features/auth/schemas/authFlowSchemas'
import type { RegisterInfoValues, RegisterInfoErrors } from '@/features/auth/types/auth.types'
import { isUnder16, validateEmergencyContact } from '@/features/members/schemas/memberProfileValidation'
import { ApiError, httpRequest } from '@/lib/http/httpClient'
import { isValidEmail } from '@/lib/validation/common'
import { isValidVietnamPhone, normalizePhoneNumber } from '@/lib/validation/phone'

import type { MemberDirectoryItem } from '@/features/members/api/memberManagementApi'
interface DeskRegistrationProps {
  initialSearch?: string
  busy: boolean
  setBusy: (value: boolean) => void
  onCreated: (member: MemberDirectoryItem) => void
  /**
   * Opens the profile of a member the email already belongs to. Pass it only when the actor may read member profiles
   * (`member.view`); without it the form explains the conflict but offers no shortcut and reveals no member data.
   */
  onOpenExistingMember?: (memberId: number) => Promise<void>
}

const emptyContact = { emergencyContactName: '', emergencyContactPhone: '' }

export function DeskRegistrationForm({ initialSearch = '', busy, setBusy, onCreated, onOpenExistingMember }: DeskRegistrationProps) {
  const [profile, setProfile] = useState<RegisterInfoValues>({
    fullName: '', gender: '', dateOfBirth: '',
    email: isValidEmail(initialSearch) ? initialSearch : '',
    phone: isValidVietnamPhone(initialSearch) ? normalizePhoneNumber(initialSearch) : '',
  })
  const [contact, setContact] = useState(emptyContact)
  const [errors, setErrors] = useState<RegisterInfoErrors & Partial<typeof emptyContact>>({})
  const [error, setError] = useState('')
  // From the 409 EMAIL_ALREADY_REGISTERED answer only: `memberId` is set by the backend when the email is a Member's.
  const [existingMemberId, setExistingMemberId] = useState<number>()
  const [openingExisting, setOpeningExisting] = useState(false)
  const [openError, setOpenError] = useState('')
  const minor = isUnder16(profile.dateOfBirth)

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    setExistingMemberId(undefined)
    setOpenError('')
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
      if (err instanceof ApiError && err.status === 409 && err.code === 'EMAIL_ALREADY_REGISTERED') {
        setExistingMemberId(err.memberId)
        setError(
          err.memberId
            ? 'Email này đã thuộc một hồ sơ học viên, nên không tạo tài khoản mới. Mở hồ sơ đã có hoặc sửa email.'
            : 'Email này đã được dùng cho một tài khoản không phải học viên, nên không thể tạo tài khoản học viên. Vui lòng sửa email.',
        )
      } else {
        setError(err instanceof Error ? err.message : 'Chưa tạo được tài khoản học viên.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function openExisting() {
    if (!existingMemberId || !onOpenExistingMember || openingExisting) return
    setOpeningExisting(true)
    setOpenError('')
    try {
      await onOpenExistingMember(existingMemberId)
    } catch (err) {
      setOpenError(
        err instanceof ApiError && err.status === 403
          ? 'Bạn không có quyền xem hồ sơ học viên này.'
          : err instanceof Error
            ? err.message
            : 'Chưa mở được hồ sơ học viên.',
      )
    } finally {
      setOpeningExisting(false)
    }
  }

  return <>
    {error && (
      <div role="alert" data-testid="desk-register-error" className="grid gap-2 text-status-danger">
        <p>{error}</p>
        {existingMemberId && onOpenExistingMember && (
          <div>
            <Button type="button" variant="secondary" className="whitespace-nowrap" isLoading={openingExisting}
              loadingText="Đang mở hồ sơ…" onClick={() => void openExisting()}>
              Mở hồ sơ học viên đã có
            </Button>
          </div>
        )}
        {openError && <p>{openError}</p>}
      </div>
    )}
    <form noValidate className="grid min-w-0 gap-4" onSubmit={register}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-text-primary">Tạo tài khoản học viên</h2>
        <p className="whitespace-nowrap text-[13px] text-text-muted">
          <span className="text-brand-orange">*</span> Thông tin bắt buộc
        </p>
      </div>
      <RegistrationFields values={profile} errors={errors} disabled={busy} onChange={(field, value) => {
        setProfile(previous => ({ ...previous, [field]: value }))
        if (field === 'dateOfBirth' && !isUnder16(value)) setContact(emptyContact)
        setErrors(previous => ({ ...previous, [field]: undefined }))
        setError('')
        setExistingMemberId(undefined)
        setOpenError('')
      }} />
      {minor && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <fieldset className="grid min-w-0 gap-4 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold text-text-primary">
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
      <Button type="submit" className="whitespace-nowrap" isLoading={busy} loadingText="Đang lưu…">
        Tạo tài khoản học viên
      </Button>
    </form>
  </>
}
