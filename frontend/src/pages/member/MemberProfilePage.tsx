import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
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
import {
  PAR_Q_QUESTIONS,
  type MemberProfile,
  type ParQAnswer,
} from '@/features/members/types/memberProfile.types'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { calculateAge, isValidOptionalPhone } from '@/lib/validation/common'
import { formatDateVn, todayIso } from '@/utils/date'

export interface MemberProfilePageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const MAX_AVATAR_BYTES = 5 * 1024 * 1024
const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/**
 * Screen: M02 · Hồ sơ của tôi (Thông tin, PAR-Q+ 9 câu, Liên hệ khẩn cấp, AI Consent)
 * UC07, UC08 (Modal M03) | Figma: 04 · Role — Member (36:105)
 */
export function MemberProfilePage({ onNavigate, onLoggedOut }: MemberProfilePageProps) {
  const { session, setSession, clearSession } = useAuth()
  const { membershipSummary } = useMemberPortal()
  const { showToast } = useToast()

  const [profile, setProfile] = useState<MemberProfile | null>(null)
  const [fullName, setFullName] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('2001-05-18')
  const [gender, setGender] = useState<Gender>(GENDER.Male)
  const [phone, setPhone] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>()
  const [trainingGoal, setTrainingGoal] = useState('')
  const [injuryNotes, setInjuryNotes] = useState('')
  const [emergencyContactName, setEmergencyContactName] = useState('')
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('')
  const [aiConsent, setAiConsent] = useState(false)
  const [answers, setAnswers] = useState<Record<string, ParQAnswer>>({})
  const [healthNotes, setHealthNotes] = useState('')

  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const data = await getMyMemberProfileApi()
        if (!active) return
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
        setAnswers(data.healthDeclaration.answers)
        setHealthNotes(data.healthDeclaration.healthNotes)
      } catch {
        // fallback handled inside API
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const age = useMemo(() => calculateAge(dateOfBirth), [dateOfBirth])
  const isUnder16 = age !== null && age < 16
  const hasAnyParQYes = useMemo(
    () => Object.values(answers).some((val) => val === 'YES'),
    [answers],
  )

  const handleAvatarChange = (event: ChangeEvent<HTMLInputElement>) => {
    setFormError(null)
    const file = event.target.files?.[0]
    if (!file) return

    if (!ALLOWED_AVATAR_TYPES.has(file.type) || file.size > MAX_AVATAR_BYTES) {
      setFormError('Ảnh phải là JPG, PNG hoặc WebP, tối đa 5 MB (UC07).')
      event.target.value = ''
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    const trimmedName = fullName.trim()
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setFormError('Họ và tên bắt buộc từ 2 đến 100 ký tự.')
      return
    }
    if (!dateOfBirth || dateOfBirth > todayIso()) {
      setFormError('Ngày sinh không hợp lệ hoặc nằm ở tương lai.')
      return
    }
    if (phone.trim() && !isValidOptionalPhone(phone.trim())) {
      setFormError('Số điện thoại liên hệ phải gồm 10 chữ số và bắt đầu bằng số 0.')
      return
    }
    if (trainingGoal.length > 2000 || injuryNotes.length > 2000 || healthNotes.length > 2000) {
      setFormError('Mục tiêu tập luyện và các ghi chú tối đa 2.000 ký tự.')
      return
    }

    // UC07 Exc 3 / FR-1.5: Under 16 must provide emergency contact
    if (isUnder16) {
      if (
        emergencyContactName.trim().length < 2 ||
        !isValidOptionalPhone(emergencyContactPhone.trim()) ||
        !emergencyContactPhone.trim()
      ) {
        setFormError('Thành viên dưới 16 tuổi cần có đầy đủ tên và SĐT người liên hệ khẩn cấp (FR-1.5).')
        return
      }
    } else if (
      emergencyContactPhone.trim() &&
      !isValidOptionalPhone(emergencyContactPhone.trim())
    ) {
      setFormError('SĐT người liên hệ khẩn cấp phải gồm 10 chữ số và bắt đầu bằng số 0.')
      return
    }

    setIsSaving(true)
    try {
      const updated = await updateMyMemberProfileApi({
        fullName: trimmedName,
        dateOfBirth,
        gender,
        phone: phone.trim() || undefined,
        avatarUrl,
        trainingGoal,
        injuryNotes,
        emergencyContactName,
        emergencyContactPhone,
        aiConsent,
        healthDeclaration: {
          answers,
          healthNotes,
        },
      })
      setProfile(updated)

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
        description: 'Thông tin cá nhân, khai báo sức khỏe và tùy chọn AI đã được lưu.',
      })
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Không thể lưu hồ sơ, vui lòng thử lại.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  const handleEmailChanged = (newEmail: string) => {
    setIsEmailModalOpen(false)
    clearSession(LOGOUT_REASON.SessionExpired)
    showToast({
      variant: 'success',
      title: 'Đã đổi Email đăng nhập',
      description: `Vui lòng đăng nhập lại bằng Email mới: ${newEmail}`,
    })
    onLoggedOut(LOGOUT_REASON.SessionExpired)
  }

  const displayEmail = profile?.email ?? session?.user.email ?? 'hocvien@kinetra.vn'
  const displayMemberCode = profile?.memberCode ?? session?.user.memberCode ?? 'M000123'

  return (
    <MemberPortalLayout
      activeNav="profile"
      title="HỒ SƠ CÁ NHÂN CỦA TÔI"
      subtitle="Quản lý thông tin liên hệ, khai báo sức khỏe PAR-Q+, người liên hệ khẩn cấp và quyền riêng tư dữ liệu AI."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Top Account & Membership Identity Strip (UC07 Step 1) */}
      <section className="flex flex-col justify-between gap-[20px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px] lg:flex-row lg:items-center">
        <div className="flex flex-col gap-[16px] sm:flex-row sm:items-center">
          <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] border border-border-strong bg-bg-elevated font-display text-[26px] font-bold text-brand-orange">
            {avatarUrl ? (
              <img src={avatarUrl} alt={fullName} className="h-full w-full object-cover" />
            ) : (
              (fullName.trim()[0] ?? 'K').toUpperCase()
            )}
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-[3px] border border-brand-orange/40 bg-brand-orange/15 px-2.5 py-0.5 font-sans text-[11px] font-semibold tracking-[0.4px] text-brand-orange uppercase">
                MÃ TV · {displayMemberCode}
              </span>
              {membershipSummary.activePlanName ? (
                <StatusDot
                  tone="success"
                  label={`${membershipSummary.activePlanName} · Hết hạn ${formatDateVn(membershipSummary.activeEndDateIso ?? '')}`}
                />
              ) : (
                <StatusDot tone="muted" label="Chưa có gói thành viên đang hiệu lực" />
              )}
            </div>

            <h2 className="font-display text-[22px] font-bold text-text-primary">
              {fullName || session?.user.fullName || 'Học viên Kinetra'}
            </h2>

            <p className="font-sans text-[13px] text-text-secondary">
              Email đăng nhập (chỉ đọc):{' '}
              <strong className="text-text-primary">{displayEmail}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-[10px]">
          <label className="inline-flex h-[42px] cursor-pointer items-center justify-center rounded-[3px] border border-border-strong bg-bg-elevated px-4 font-sans text-[12px] font-semibold tracking-[0.36px] text-text-primary uppercase transition-colors hover:border-brand-orange">
            ĐỔI ẢNH ĐẠI DIỆN
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              className="hidden"
            />
          </label>
          <Button type="button" variant="secondary" onClick={() => setIsEmailModalOpen(true)}>
            ĐỔI EMAIL (M03)
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD)}
          >
            ĐỔI MẬT KHẨU (A05)
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate(ROUTES.MEMBER.HEALTH)}
          >
            CHỈ SỐ CƠ THỂ (M13)
          </Button>
        </div>
      </section>

      {formError ? (
        <InlineBanner
          variant="error"
          title="Vui lòng kiểm tra lại thông tin"
          description={formError}
        />
      ) : null}

      {isUnder16 ? (
        <InlineBanner
          variant="warning"
          title="Thành viên dưới 16 tuổi (FR-1.5)"
          description="Vui lòng bổ sung đầy đủ Họ tên và Số điện thoại người liên hệ khẩn cấp để có thể mua gói hoặc đăng ký lớp học."
        />
      ) : null}

      <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-[24px]" noValidate>
        <div className="grid grid-cols-1 gap-[24px] xl:grid-cols-2">
          {/* Card 1: Basic Info & Emergency Contact */}
          <section className="flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[26px] backdrop-blur-[8px]">
            <h3 className="font-display text-[20px] font-bold uppercase text-text-primary">
              THÔNG TIN CÁ NHÂN &amp; KHẨN CẤP
            </h3>

            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="profile-fullname" className="font-sans text-[13px] font-medium text-text-primary">
                  Họ và tên <span className="text-brand-orange">*</span>
                </label>
                <input
                  id="profile-fullname"
                  name="fullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-[44px] rounded-[4px] border border-border-subtle bg-[#151413] px-3.5 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-dob" className="font-sans text-[13px] font-medium text-text-primary">
                  Ngày sinh <span className="text-brand-orange">*</span>
                </label>
                <input
                  id="profile-dob"
                  name="dateOfBirth"
                  type="date"
                  max={todayIso()}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="h-[44px] rounded-[4px] border border-border-subtle bg-[#151413] px-3.5 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-gender" className="font-sans text-[13px] font-medium text-text-primary">
                  Giới tính <span className="text-brand-orange">*</span>
                </label>
                <select
                  id="profile-gender"
                  name="gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="h-[44px] rounded-[4px] border border-border-subtle bg-[#151413] px-3.5 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value={GENDER.Male}>Nam</option>
                  <option value={GENDER.Female}>Nữ</option>
                  <option value={GENDER.Other}>Khác</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="profile-phone" className="font-sans text-[13px] font-medium text-text-primary">
                  Số điện thoại liên hệ (tùy chọn — FR-1.4)
                </label>
                <input
                  id="profile-phone"
                  name="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0912345678"
                  className="h-[44px] rounded-[4px] border border-border-subtle bg-[#151413] px-3.5 font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                />
              </div>
            </div>

            <div className="my-1 h-px w-full bg-border-divider" />

            <div className="flex flex-col gap-1">
              <p className="font-sans text-[12px] font-semibold tracking-[0.44px] text-brand-orange uppercase">
                NGƯỜI LIÊN HỆ KHẨN CẤP {isUnder16 ? '(BẮT BUỘC VÌ DƯỚI 16 TUỔI)' : '(KHUYẾN NGHỊ)'}
              </p>
              <p className="font-sans text-[12px] text-text-muted">
                Trung tâm chỉ liên hệ trong tình huống y tế khẩn cấp tại phòng tập.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-em-name" className="font-sans text-[13px] font-medium text-text-primary">
                  Tên người liên hệ {isUnder16 ? <span className="text-brand-orange">*</span> : null}
                </label>
                <input
                  id="profile-em-name"
                  name="emergencyContactName"
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="VD: Nguyễn Thị Mai"
                  className={`h-[44px] rounded-[4px] border bg-[#151413] px-3.5 font-sans text-[14px] text-text-primary focus:outline-none ${
                    isUnder16 && !emergencyContactName.trim()
                      ? 'border-status-warning'
                      : 'border-border-subtle focus:border-brand-orange'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-em-phone" className="font-sans text-[13px] font-medium text-text-primary">
                  SĐT khẩn cấp {isUnder16 ? <span className="text-brand-orange">*</span> : null}
                </label>
                <input
                  id="profile-em-phone"
                  name="emergencyContactPhone"
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="0987654321"
                  className={`h-[44px] rounded-[4px] border bg-[#151413] px-3.5 font-sans text-[14px] text-text-primary focus:outline-none ${
                    isUnder16 && !emergencyContactPhone.trim()
                      ? 'border-status-warning'
                      : 'border-border-subtle focus:border-brand-orange'
                  }`}
                />
              </div>
            </div>
          </section>

          {/* Card 2: Goals, Injury Notes & AI Consent */}
          <section className="flex flex-col justify-between gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[26px] backdrop-blur-[8px]">
            <div className="flex flex-col gap-[16px]">
              <h3 className="font-display text-[20px] font-bold uppercase text-text-primary">
                MỤC TIÊU, CHẤN THƯƠNG &amp; QUYỀN RIÊNG TƯ AI
              </h3>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-goal" className="font-sans text-[13px] font-medium text-text-primary">
                  Mục tiêu tập luyện (tối đa 2.000 ký tự)
                </label>
                <textarea
                  id="profile-goal"
                  name="trainingGoal"
                  rows={3}
                  value={trainingGoal}
                  onChange={(e) => setTrainingGoal(e.target.value)}
                  placeholder="VD: Giảm 5 kg trong 3 tháng, cải thiện sức bền tim mạch..."
                  className="resize-none rounded-[4px] border border-border-subtle bg-[#151413] p-3.5 font-sans text-[14px] leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-injury" className="font-sans text-[13px] font-medium text-text-primary">
                  Ghi chú chấn thương (FR-4.8, NFR-21)
                </label>
                <textarea
                  id="profile-injury"
                  name="injuryNotes"
                  rows={3}
                  value={injuryNotes}
                  onChange={(e) => setInjuryNotes(e.target.value)}
                  placeholder="VD: Đau gối phải khi chạy nhanh, cần tránh bài nhảy cao..."
                  className="resize-none rounded-[4px] border border-border-subtle bg-[#151413] p-3.5 font-sans text-[14px] leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                />
                <p className="font-sans text-[11px] text-text-muted">
                  Bảo mật (NFR-21): Chỉ Huấn luyện viên phụ trách lớp của bạn và Quản lý xem được;
                  Lễ tân hoàn toàn không xem được.
                </p>
              </div>
            </div>

            {/* AI Consent Box (FR-1.6, FR-5.7, NFR-4) */}
            <div className="rounded-[4px] border border-brand-orange/35 bg-brand-orange/5 p-[16px]">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="aiConsent"
                  checked={aiConsent}
                  onChange={(e) => setAiConsent(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-brand-orange"
                />
                <span className="flex flex-col gap-1">
                  <span className="font-sans text-[13px] font-semibold text-text-primary">
                    Đồng ý dùng dữ liệu tập luyện cho gợi ý bài tập AI (FR-1.6)
                  </span>
                  <span className="font-sans text-[12px] leading-[1.55] text-text-secondary">
                    Cho phép Huấn luyện viên sử dụng chỉ số cơ thể và kết quả buổi tập đã ẩn danh để
                    tạo gợi ý bài tập hỗ trợ. Khai báo sức khỏe PAR-Q+ và sinh hiệu tuyệt đối không
                    bao giờ gửi cho AI (FR-5.7).
                  </span>
                </span>
              </label>
            </div>
          </section>
        </div>

        {/* Card 3: 9-Question PAR-Q+ Health Declaration (FR-1.24) */}
        <section className="flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[26px] backdrop-blur-[8px]">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-[20px] font-bold uppercase text-text-primary">
                KHAI BÁO SỨC KHỎE 9 CÂU (PAR-Q+ · FR-1.24)
              </h3>
              <p className="font-sans text-[13px] text-text-secondary">
                Không bắt buộc và không chặn đăng ký lớp. Giúp Huấn luyện viên điều chỉnh cường độ
                an toàn cho bạn.
              </p>
            </div>
            {hasAnyParQYes ? (
              <StatusDot tone="warning" label="Có lưu ý sức khỏe cần tham khảo bác sĩ" />
            ) : (
              <StatusDot tone="success" label="Không có cảnh báo PAR-Q+" />
            )}
          </div>

          {hasAnyParQYes ? (
            <InlineBanner
              variant="warning"
              title="Khuyến nghị tham khảo ý kiến bác sĩ (FR-1.24)"
              description="Bạn có ít nhất một câu trả lời 'Có'. Bạn vẫn đăng ký lớp bình thường, nhưng nên hỏi ý kiến bác sĩ trước khi tập nặng; HLV phụ trách sẽ thấy nhãn lưu ý để hỗ trợ bạn sát hơn."
            />
          ) : null}

          <div className="flex flex-col divide-y divide-border-divider">
            {PAR_Q_QUESTIONS.map((item) => {
              const currentVal = answers[item.key] ?? ''
              return (
                <div
                  key={item.key}
                  className="flex flex-col justify-between gap-3 py-3.5 lg:flex-row lg:items-center"
                >
                  <p className="font-sans text-[13px] leading-[1.55] text-text-primary">
                    {item.question}
                  </p>
                  <div className="flex shrink-0 items-center gap-2">
                    {(
                      [
                        { val: 'YES', label: 'Có' },
                        { val: 'NO', label: 'Không' },
                        { val: '', label: 'Bỏ trống' },
                      ] as const
                    ).map((opt) => {
                      const active = currentVal === opt.val
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [item.key]: opt.val,
                            }))
                          }
                          className={`cursor-pointer rounded-[3px] border px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
                            active
                              ? opt.val === 'YES'
                                ? 'border-status-warning bg-status-warning/20 text-status-warning'
                                : 'border-brand-orange bg-brand-orange/20 text-brand-orange'
                              : 'border-border-subtle bg-[#121212] text-text-muted hover:text-text-secondary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex flex-col gap-1.5 pt-2">
            <label htmlFor="profile-health-notes" className="font-sans text-[13px] font-medium text-text-primary">
              Ghi chú sức khỏe bổ sung (mô tả thêm nếu có câu trả lời Có)
            </label>
            <textarea
              id="profile-health-notes"
              name="healthNotes"
              rows={2}
              value={healthNotes}
              onChange={(e) => setHealthNotes(e.target.value)}
              placeholder="VD: Đang dùng thuốc huyết áp hàng sáng, huyết áp ổn định 120/80..."
              className="resize-none rounded-[4px] border border-border-subtle bg-[#151413] p-3.5 font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
            />
          </div>
        </section>

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            isLoading={isSaving}
            loadingText="ĐANG LƯU HỒ SƠ..."
          >
            LƯU HỒ SƠ CÁ NHÂN
          </Button>
        </div>
      </form>

      <ChangeEmailModal
        open={isEmailModalOpen}
        currentEmail={displayEmail}
        onClose={() => setIsEmailModalOpen(false)}
        onEmailChanged={handleEmailChanged}
      />
    </MemberPortalLayout>
  )
}
