import { StatusDot } from '@/components/domain/StatusDot'
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { reportAccessDenied } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import {
  GENDER,
  LOGOUT_REASON,
  type Gender,
  type LogoutReason,
} from '@/features/auth/types/auth.types'
import {
  getMyMemberProfileApi,
  updateMyMemberProfileApi,
} from '@/features/members/api/memberProfileApi'
import { ChangeEmailModal } from '@/features/members/components/ChangeEmailModal'
import { HealthDeclarationSection } from '@/features/members/components/HealthDeclarationSection'
import {
  ProfileLoadState,
  type ProfileLoadStatus,
} from '@/features/members/components/ProfileLoadState'
import { isHealthDeclarationChanged } from '@/features/members/schemas/healthDeclaration'
import {
  getMemberDobBounds,
  isUnder16,
  PROFILE_TEXT_MAX_LENGTH,
  validateMemberProfile,
  type MemberProfileFieldErrors,
} from '@/features/members/schemas/memberProfileValidation'
import type {
  MemberHealthDeclaration,
  MemberProfile,
} from '@/features/members/types/memberProfile.types'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import {
  IMAGE_UPLOAD_ACCEPT,
  resolveUploadedImageUrl,
  uploadImageApi,
} from '@/lib/uploads/imageUpload'
import { normalizePhoneNumber } from '@/lib/validation/phone'
import { formatDateVn } from '@/utils/date'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'
import { Checkbox } from '@/components/ui/Checkbox'

export interface MemberProfilePageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const PROFILE_FORM_ID = 'member-profile-form'

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={`${id}-error`} role="alert" className="font-sans text-[12px] text-status-danger">
      {message}
    </p>
  )
}

/**
 * Screen: M02 · Hồ sơ của tôi (Thông tin, Liên hệ khẩn cấp, AI Consent, PAR-Q+)
 * UC07, UC08 (Modal M03) | Figma: 04 · Role — Member (36:105)
 */
export function MemberProfilePage({ onNavigate, onLoggedOut }: MemberProfilePageProps) {
  const { session, setSession, clearSession } = useAuth()
  const { membershipSummary } = useMemberPortal()
  const { showToast } = useToast()

  const [profile, setProfile] = useState<MemberProfile | null>(null)
  const [fullName, setFullName] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [gender, setGender] = useState<Gender>(GENDER.Male)
  const [phone, setPhone] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>()
  const [trainingGoal, setTrainingGoal] = useState('')
  const [injuryNotes, setInjuryNotes] = useState('')
  const [emergencyContactName, setEmergencyContactName] = useState('')
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('')
  const [aiConsent, setAiConsent] = useState(false)
  const [health, setHealth] = useState<MemberHealthDeclaration>({ answers: {}, healthNotes: '' })

  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<MemberProfileFieldErrors>({})
  const [loadStatus, setLoadStatus] = useState<ProfileLoadStatus>({ kind: 'loading' })
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)
  const formErrorRef = useRef<HTMLDivElement>(null)
  const emergencyNameInputRef = useRef<HTMLInputElement>(null)
  const promptParam = new URLSearchParams(window.location.search).get('prompt')
  const [dismissedPrompt, setDismissedPrompt] = useState(false)

  const applyProfile = useCallback((data: MemberProfile) => {
    setProfile(data)
    setFullName(data.fullName)
    setDateOfBirth(data.dateOfBirth)
    setGender(data.gender)
    setPhone(data.phone)
    setAvatarUrl(data.avatarUrl)
    setTrainingGoal(data.trainingGoal)
    setInjuryNotes(data.injuryNotes)
    setEmergencyContactName(data.emergencyContactName)
    setEmergencyContactPhone(data.emergencyContactPhone)
    setAiConsent(data.aiConsent)
    setHealth(data.healthDeclaration)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getMyMemberProfileApi(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        applyProfile(data)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (reportAccessDenied(error)) return
        if (error instanceof ApiError && error.status === 404) {
          setLoadStatus({ kind: 'empty' })
          return
        }
        setLoadStatus({
          kind: 'error',
          message:
            error instanceof ApiError ? error.message : 'Không tải được dữ liệu, vui lòng thử lại.',
        })
      })
    return () => controller.abort()
  }, [applyProfile, loadAttempt])

  const retryLoad = () => {
    setLoadStatus({ kind: 'loading' })
    setLoadAttempt((attempt) => attempt + 1)
  }

  // The health section saves from below the fold, so bring a save error into view.
  useEffect(() => {
    if (formError) formErrorRef.current?.scrollIntoView({ block: 'nearest' })
  }, [formError])

  useEffect(() => {
    if (profile && promptParam === 'emergency-contact') {
      emergencyNameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      emergencyNameInputRef.current?.focus()
    }
  }, [profile, promptParam])

  const under16 = isUnder16(dateOfBirth)
  const missingContact =
    under16 && (!emergencyContactName.trim() || !emergencyContactPhone.trim())

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    setFormError(null)
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || isUploadingAvatar) return

    setIsUploadingAvatar(true)
    try {
      const uploaded = await uploadImageApi(file, 'avatars')
      setAvatarUrl(uploaded.url)
      showToast({
        variant: 'success',
        title: 'Đã tải ảnh đại diện',
        description: 'Nhấn Lưu thay đổi để cập nhật hồ sơ của bạn.',
      })
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : 'Không thể tải ảnh lên, vui lòng thử lại.',
      )
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!profile || isSaving || isUploadingAvatar) return
    setFormError(null)

    const healthChanged = isHealthDeclarationChanged(health, profile.healthDeclaration, gender)
    const errors = validateMemberProfile({
      fullName,
      dateOfBirth,
      phone,
      trainingGoal,
      injuryNotes,
      emergencyContactName,
      emergencyContactPhone,
      healthNotes: healthChanged ? health.healthNotes : undefined,
    })
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      setFormError('Vui lòng sửa các trường được đánh dấu.')
      return
    }

    setIsSaving(true)
    try {
      const updated = await updateMyMemberProfileApi({
        fullName: fullName.trim().normalize('NFC'),
        dateOfBirth,
        gender,
        phone: normalizePhoneNumber(phone) || undefined,
        avatarUrl,
        trainingGoal,
        injuryNotes,
        emergencyContactName: emergencyContactName.trim().normalize('NFC') || undefined,
        emergencyContactPhone: normalizePhoneNumber(emergencyContactPhone) || undefined,
        aiConsent,
        healthDeclaration: healthChanged ? health : undefined,
      })
      applyProfile(updated)

      if (session) {
        setSession({
          ...session,
          user: {
            ...session.user,
            fullName: updated.fullName,
            phone: updated.phone || undefined,
          },
        })
      }

      showToast({
        variant: 'success',
        title: 'Đã cập nhật hồ sơ',
        description: 'Thay đổi hồ sơ của bạn đã được lưu.',
      })
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors) {
        setFieldErrors(
          Object.fromEntries(
            Object.entries(error.fieldErrors).map(([key, messages]) => [
              key.charAt(0).toLowerCase() + key.slice(1),
              messages[0],
            ]),
          ),
        )
      }
      setFormError(
        error instanceof ApiError ? error.message : 'Không thể lưu hồ sơ, vui lòng thử lại.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  const handleEmailChanged = (newEmail: string) => {
    setIsEmailModalOpen(false)
    clearSession(LOGOUT_REASON.EmailChanged)
    showToast({
      variant: 'success',
      title: 'Đã đổi Email đăng nhập',
      description: `Vui lòng đăng nhập lại bằng Email mới: ${newEmail}`,
    })
    onLoggedOut(LOGOUT_REASON.EmailChanged)
  }

  const layoutProps = {
    activeNav: 'profile',
    title: 'Hồ Sơ Cá Nhân',
    subtitle: '',
    onNavigate,
    onLoggedOut,
  } as const

  if (!profile) {
    return (
      <MemberPortalLayout {...layoutProps}>
        <ProfileLoadState status={loadStatus} onRetry={retryLoad} />
      </MemberPortalLayout>
    )
  }

  return (
    <MemberPortalLayout {...layoutProps}>
      {/* Top Account & Membership Identity Strip (UC07 Step 1) */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.03, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col justify-between gap-5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md lg:flex-row lg:items-center"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.12] bg-[#0b0d12] font-display text-[26px] font-bold text-brand-orange">
            {avatarUrl ? (
              <img
                src={resolveUploadedImageUrl(avatarUrl)}
                alt={fullName}
                className="h-full w-full object-cover"
              />
            ) : (
              (fullName.trim()[0] ?? 'K').toUpperCase()
            )}
          </div>

          <div className="min-w-0 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="whitespace-nowrap rounded-md border border-brand-orange/35 bg-brand-orange/15 px-2.5 py-0.5 font-sans text-xs font-semibold tracking-[0.04em] tabular-nums text-brand-orange uppercase">
                MÃ TV · {profile.memberCode}
              </span>
              {membershipSummary.activePlanName ? (
                <StatusDot
                  tone="success"
                  className="max-w-full"
                  textClassName="min-w-0 whitespace-normal [overflow-wrap:anywhere]"
                  label={membershipSummary.activePlanName}
                />
              ) : (
                <StatusDot tone="muted" textClassName="whitespace-normal" className="max-w-full" label="Chưa có gói thành viên đang hiệu lực" />
              )}
            </div>
            {membershipSummary.activePlanName && membershipSummary.chainEndDateIso && (
              <p className="text-sm tabular-nums text-text-secondary">
                Đã thanh toán đến {formatDateVn(membershipSummary.chainEndDateIso)}
              </p>
            )}

            <h2 className="font-display text-[22px] font-bold text-text-primary">
              {profile.fullName}
            </h2>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <label
            className={`inline-flex h-[42px] items-center justify-center whitespace-nowrap rounded-lg border border-white/[0.12] bg-[#121318] px-4 font-sans text-[12px] font-semibold tracking-[0.04em] text-text-primary uppercase transition-colors ${
              isSaving || isUploadingAvatar
                ? 'cursor-not-allowed opacity-60'
                : 'cursor-pointer hover:border-brand-orange/60'
            }`}
          >
            {isUploadingAvatar ? 'Đang tải ảnh…' : 'Đổi ảnh đại diện'}
            <input
              type="file"
              disabled={isSaving || isUploadingAvatar}
              accept={IMAGE_UPLOAD_ACCEPT}
              onChange={(event) => void handleAvatarChange(event)}
              className="hidden"
            />
          </label>
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate(ROUTES.MEMBER.HEALTH)}
          >
            Chỉ số cơ thể
          </Button>
        </div>
      </motion.section>

      {formError ? (
        <div ref={formErrorRef}>
          <InlineBanner
            variant="error"
            title="Vui lòng kiểm tra lại thông tin"
            description={formError}
          />
        </div>
      ) : null}

      {!dismissedPrompt && promptParam === 'activated' ? (
        <InlineBanner
          variant="success"
          title="Kích hoạt tài khoản thành công"
          description="Chào mừng bạn đến với Kinetra! Hãy kiểm tra thông tin cá nhân và hoàn tất khai báo sức khỏe PAR-Q+ trước khi tập luyện."
          actionLabel="Đã hiểu"
          onAction={() => setDismissedPrompt(true)}
        />
      ) : null}

      {!dismissedPrompt && promptParam === 'emergency-contact' ? (
        <InlineBanner
          variant="warning"
          title="Cần bổ sung người liên hệ khẩn cấp"
          description="Học viên dưới 16 tuổi cần điền đầy đủ Họ tên và Số điện thoại người liên hệ khẩn cấp bên dưới trước khi mua gói thành viên hoặc đăng ký lớp."
        />
      ) : null}

      {missingContact ? (
        <InlineBanner
          variant="warning"
          title="Thành viên dưới 16 tuổi"
          description="Vui lòng bổ sung đầy đủ Họ tên và Số điện thoại người liên hệ khẩn cấp để có thể mua gói hoặc đăng ký lớp học."
        />
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,680fr)_minmax(0,396fr)]">
        <form
          id={PROFILE_FORM_ID}
          onSubmit={(e) => void handleSave(e)}
          className="flex flex-col items-stretch gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md"
          noValidate
        >
          {/* Locked while saving or uploading avatar: the response replaces the form, which would drop later edits. */}
          <fieldset disabled={isSaving || isUploadingAvatar} className="contents">
            <p className="font-sans text-[13px] font-medium text-text-muted">
              <span className="text-brand-orange">*</span> Thông tin bắt buộc
            </p>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-fullname" className="font-sans text-[13px] font-medium text-text-primary">
                  Họ và tên <span className="text-brand-orange">*</span>
                </label>
                <input
                  id="profile-fullname"
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  aria-describedby={fieldErrors.fullName ? 'profile-fullname-error' : undefined}
                  name="fullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-[44px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
                <FieldError id="profile-fullname" message={fieldErrors.fullName} />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-phone" className="font-sans text-[13px] font-medium text-text-primary">
                  Số điện thoại liên hệ (tùy chọn)
                </label>
                <input
                  id="profile-phone"
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={fieldErrors.phone ? 'profile-phone-error' : undefined}
                  name="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value)
                    setFieldErrors((prev) => ({ ...prev, phone: undefined }))
                    setFormError(null)
                  }}
                  placeholder="0912345678"
                  className="h-[44px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                />
                <FieldError id="profile-phone" message={fieldErrors.phone} />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-dob" className="font-sans text-[13px] font-medium text-text-primary">
                  Ngày sinh <span className="text-brand-orange">*</span>
                </label>
                <DatePicker
                  id="profile-dob"
                  aria-invalid={Boolean(fieldErrors.dateOfBirth)}
                  aria-describedby={fieldErrors.dateOfBirth ? 'profile-dob-error' : undefined}
                  name="dateOfBirth"
                  min={getMemberDobBounds().min}
                  max={getMemberDobBounds().max}
                  value={dateOfBirth}
                  onChange={(e) => {
                    const nextDob = e.target.value
                    setDateOfBirth(nextDob)
                    setFieldErrors((prev) => ({
                      ...prev,
                      dateOfBirth: undefined,
                      ...(isUnder16(nextDob)
                        ? {}
                        : { emergencyContactName: undefined, emergencyContactPhone: undefined }),
                    }))
                    setFormError(null)
                  }}
                  className="h-[44px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
                <FieldError id="profile-dob" message={fieldErrors.dateOfBirth} />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-gender" className="font-sans text-[13px] font-medium text-text-primary">
                  Giới tính <span className="text-brand-orange">*</span>
                </label>
                <Select
                  id="profile-gender"
                  name="gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="h-[44px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value={GENDER.Male}>Nam</option>
                  <option value={GENDER.Female}>Nữ</option>
                  <option value={GENDER.Other}>Khác</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-goal" className="font-sans text-[13px] font-medium text-text-primary">
                Mục tiêu tập luyện
              </label>
              <textarea
                id="profile-goal"
                aria-invalid={Boolean(fieldErrors.trainingGoal)}
                aria-describedby={fieldErrors.trainingGoal ? 'profile-goal-error' : undefined}
                name="trainingGoal"
                maxLength={PROFILE_TEXT_MAX_LENGTH}
                rows={2}
                value={trainingGoal}
                onChange={(e) => setTrainingGoal(e.target.value)}
                placeholder="VD: Giảm 5 kg trong 3 tháng, cải thiện sức bền tim mạch..."
                className="resize-none rounded-lg border border-white/[0.09] bg-[#0b0d12] p-3.5 font-sans text-[14px] leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
              />
              <FieldError id="profile-goal" message={fieldErrors.trainingGoal} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-injury" className="font-sans text-[13px] font-medium text-text-primary">
                Ghi chú chấn thương
              </label>
              <textarea
                id="profile-injury"
                aria-invalid={Boolean(fieldErrors.injuryNotes)}
                aria-describedby={fieldErrors.injuryNotes ? 'profile-injury-error' : undefined}
                name="injuryNotes"
                maxLength={PROFILE_TEXT_MAX_LENGTH}
                rows={2}
                value={injuryNotes}
                onChange={(e) => setInjuryNotes(e.target.value)}
                placeholder="VD: Đau gối phải khi chạy nhanh, cần tránh bài nhảy cao..."
                className="resize-none rounded-lg border border-white/[0.09] bg-[#0b0d12] p-3.5 font-sans text-[14px] leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
              />
              <FieldError id="profile-injury" message={fieldErrors.injuryNotes} />
              <p className="font-sans text-[11px] text-text-muted">
                Bảo mật: Chỉ Huấn luyện viên phụ trách lớp của bạn và Quản lý xem được;
                Lễ tân hoàn toàn không xem được.
              </p>
            </div>

            <div className="flex flex-col gap-1">
              <p className="font-sans text-[13px] font-medium text-text-primary">
                Người liên hệ khẩn cấp{under16 ? ' (bắt buộc vì dưới 16 tuổi)' : ''}
              </p>
              <p className="font-sans text-[12px] text-text-muted">
                Trung tâm chỉ liên hệ trong tình huống y tế khẩn cấp tại phòng tập.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-em-name" className="font-sans text-[13px] font-medium text-text-primary">
                  Tên người liên hệ {under16 ? <span className="text-brand-orange">*</span> : null}
                </label>
                <input
                  ref={emergencyNameInputRef}
                  id="profile-em-name"
                  aria-invalid={Boolean(fieldErrors.emergencyContactName)}
                  aria-describedby={fieldErrors.emergencyContactName ? 'profile-em-name-error' : undefined}
                  name="emergencyContactName"
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => {
                    setEmergencyContactName(e.target.value)
                    setFieldErrors((prev) => ({ ...prev, emergencyContactName: undefined }))
                    setFormError(null)
                  }}
                  placeholder="VD: Nguyễn Thị Mai"
                  className={`h-[44px] rounded-lg border bg-[#0b0d12] px-3.5 font-sans text-[14px] text-text-primary focus:outline-none ${under16 && !emergencyContactName.trim()
                    ? 'border-status-warning'
                    : 'border-white/[0.09] focus:border-brand-orange'
                    }`}
                />
                <FieldError id="profile-em-name" message={fieldErrors.emergencyContactName} />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-em-phone" className="font-sans text-[13px] font-medium text-text-primary">
                  SĐT khẩn cấp {under16 ? <span className="text-brand-orange">*</span> : null}
                </label>
                <input
                  id="profile-em-phone"
                  aria-invalid={Boolean(fieldErrors.emergencyContactPhone)}
                  aria-describedby={fieldErrors.emergencyContactPhone ? 'profile-em-phone-error' : undefined}
                  name="emergencyContactPhone"
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => {
                    setEmergencyContactPhone(e.target.value)
                    setFieldErrors((prev) => ({ ...prev, emergencyContactPhone: undefined }))
                    setFormError(null)
                  }}
                  placeholder="0987654321"
                  className={`h-[44px] rounded-lg border bg-[#0b0d12] px-3.5 font-sans text-[14px] text-text-primary focus:outline-none ${under16 && !emergencyContactPhone.trim()
                    ? 'border-status-warning'
                    : 'border-white/[0.09] focus:border-brand-orange'
                    }`}
                />
                <FieldError id="profile-em-phone" message={fieldErrors.emergencyContactPhone} />
              </div>
            </div>

            {/* AI Consent (FR-1.6, FR-5.7, NFR-4) */}
            <label className="flex cursor-pointer items-start gap-3 pt-1.5">
              <Checkbox
                name="aiConsent"
                checked={aiConsent}
                onChange={(e) => setAiConsent(e.target.checked)}
                className="mt-[2px] h-[18px] w-[18px] shrink-0 accent-brand-orange"
              />
              <span className="flex flex-col gap-1 font-sans text-[13px] leading-[1.5] font-medium text-text-secondary">
                <span className="text-text-primary">
                  Đồng ý dùng dữ liệu tập luyện cho gợi ý bài tập AI
                </span>
                <span>
                  Cho phép Huấn luyện viên sử dụng chỉ số cơ thể và kết quả buổi tập đã ẩn danh để
                  tạo gợi ý bài tập hỗ trợ. Khai báo sức khỏe PAR-Q+ và sinh hiệu tuyệt đối không
                  bao giờ gửi cho AI.
                </span>
              </span>
            </label>
          </fieldset>
        </form>

        <div className="flex flex-col gap-5">
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-start gap-3 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md"
          >
            <h3 className="font-sans text-xs font-semibold tracking-[0.06em] text-brand-orange uppercase">
              Email định danh
            </h3>
            <p className="font-display text-[20px] leading-[1.25] font-bold break-all text-text-primary">
              {profile.email}
            </p>
            <p className="font-sans text-[13px] leading-[1.5] font-medium text-text-secondary">
              Đổi email yêu cầu mật khẩu hiện tại và xác minh OTP gửi về email mới. Nếu mất email cũ,
              vui lòng đến quầy lễ tân kèm CCCD.
            </p>
            <Button type="button" variant="secondary" onClick={() => setIsEmailModalOpen(true)}>
              Đổi email
            </Button>
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-start gap-3 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md"
          >
            <h3 className="font-sans text-xs font-semibold tracking-[0.06em] text-text-muted uppercase">
              Bảo mật mật khẩu
            </h3>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD)}
            >
              Đổi mật khẩu
            </Button>
          </motion.section>
        </div>
      </div>

      <HealthDeclarationSection
        formId={PROFILE_FORM_ID}
        gender={gender}
        value={health}
        onChange={setHealth}
        hasHealthFlag={profile.hasHealthFlag}
        healthDeclaredAt={profile.healthDeclaredAt}
        noteError={fieldErrors.healthNotes}
        isSaving={isSaving || isUploadingAvatar}
      />

      <ChangeEmailModal
        open={isEmailModalOpen}
        currentEmail={profile.email}
        onClose={() => setIsEmailModalOpen(false)}
        onEmailChanged={handleEmailChanged}
      />
    </MemberPortalLayout>
  )
}
