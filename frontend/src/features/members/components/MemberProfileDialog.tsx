import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { useCallback, useState, type FormEvent } from 'react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementFilters,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
} from '@/components/management/ManagementTable'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { TextField } from '@/components/ui/TextField'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import type { ManagementResource } from '@/features/management/managementQuery'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useAuth } from '@/hooks/useAuth'
import { ApiError } from '@/lib/http/httpClient'
import { isValidEmail, isValidOtp } from '@/lib/validation/common'
import {
  confirmDeskChangeEmail,
  listMemberBodyMeasurements,
  listMemberCheckIns,
  loadManagedMemberProfile,
  sendDeskChangeEmailOtp,
  type MemberBodyMeasurement,
} from '../api/memberManagementApi'
import { MemberProfileForm, type MemberProfileFields } from './MemberProfileForm'
import { formatDateVn, formatTimeVn } from '@/utils/date'
import { RoomImage } from '@/features/catalog/components/RoomImage'

export interface MemberDirectoryEntry {
  id: number
  fullName: string
  email: string
  memberCode: string
  phone?: string
  membership?: string
  membershipExpiry?: string
  classNames?: string
  status: string
}

export interface ManagedMemberProfile extends MemberProfileFields {
  avatarUrl?: string
  injuryNotes: string
  healthDeclaration?: { question: string; answer: string }[]
}

const tabs = [
  { value: 'profile', label: 'Hồ sơ' },
  { value: 'check-ins', label: 'Lượt vào' },
  { value: 'health', label: 'Sức khỏe & PAR-Q+' },
] as const
type Tab = (typeof tabs)[number]['value']

function MemberCheckIns({ memberId }: { memberId: number }) {
  const [page, setPage] = useState(1)
  const load = useCallback((signal: AbortSignal) => listMemberCheckIns(memberId, page, signal), [memberId, page])
  const { resource, retry } = useManagementQuery(load)
  const data = resource.status === 'ready' ? resource.data : undefined

  return (
    <ManagementTable
      label="Lịch sử lượt vào"
      headers={['Ngày vào', 'Giờ vào', 'Người ghi nhận']}
      busy={resource.status === 'loading'}
      footer={<ManagementPagination page={page} totalCount={data?.totalCount} onPage={setPage} />}
    >
      {data?.items.length ? data.items.map((item, index) => (
        <tr key={`${page}:${index}`} className={managementRow}>
          <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(item.checkedInAt)}</td>
          <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatTimeVn(item.checkedInAt)}</td>
          <td className={managementCell}>{item.recordedByName}</td>
        </tr>
      )) : (
        <ManagementTableState columns={3} resource={resource} empty="Thành viên chưa có lượt vào." unavailable="" onRetry={retry} />
      )}
    </ManagementTable>
  )
}

const metricLabels = {
  weightKg: 'Cân nặng (kg)',
  heightCm: 'Chiều cao (cm)',
  bmi: 'BMI (kg/m²)',
  bodyFatPct: 'Mỡ cơ thể (%)',
  skeletalMuscleKg: 'Khối lượng cơ xương (kg)',
  visceralFatLevel: 'Mức mỡ nội tạng',
  bmrKcal: 'Chuyển hóa cơ bản (kcal/ngày)',
  waistCm: 'Vòng eo (cm)',
  hipCm: 'Vòng hông (cm)',
  waistHipRatio: 'Tỷ lệ eo/hông',
  chestCm: 'Vòng ngực (cm)',
  armCm: 'Vòng tay (cm)',
  thighCm: 'Vòng đùi (cm)',
  restingHr: 'Nhịp tim nghỉ (nhịp/phút)',
  bpSystolic: 'Huyết áp tâm thu (mmHg)',
  bpDiastolic: 'Huyết áp tâm trương (mmHg)',
} satisfies Partial<Record<keyof MemberBodyMeasurement, string>>

const metricFields = Object.keys(metricLabels) as (keyof typeof metricLabels)[]
const measurementMethods: Record<string, string> = {
  SCALE: 'Cân',
  BODY_COMPOSITION: 'Máy đo thành phần cơ thể',
  TAPE: 'Thước dây',
  OTHER: 'Khác',
}
const metricFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 20 })

function ProfileLoadState({
  resource, onRetry,
}: { resource: ManagementResource<ManagedMemberProfile | null>; onRetry: () => void }) {
  switch (resource.status) {
    case 'loading':
      return <DetailPanelSkeleton sections={2} label="Đang tải hồ sơ thành viên…" />
    case 'error':
      return <InlineBanner variant="error" title="Không tải được hồ sơ thành viên" description={resource.message} actionLabel="Thử lại" onAction={onRetry} />
    case 'unavailable':
      return <InlineBanner variant="info" title="Hồ sơ quản trị chưa khả dụng" description="Backend chưa cung cấp API hồ sơ quản trị." />
    case 'ready':
      return resource.data === null ? <p role="status" className="text-text-muted">Chưa có dữ liệu hồ sơ thành viên.</p> : null
  }
}

function MemberHealth({
  memberId, profileResource, onRetryProfile,
}: {
  memberId: number
  profileResource: ManagementResource<ManagedMemberProfile | null>
  onRetryProfile: () => void
}) {
  const profile = profileResource.status === 'ready' ? profileResource.data : null
  const load = useCallback((signal: AbortSignal) => listMemberBodyMeasurements(memberId, signal), [memberId])
  const { resource, retry } = useManagementQuery(load)
  const data = resource.status === 'ready' ? resource.data : undefined

  return (
    <div className="flex flex-col gap-4">
      <section className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#161822] text-sm">
        <div className="border-b border-white/[0.07] px-4 py-3">
          <h3 className="font-sans text-[15px] font-bold text-text-primary">
            Ghi chú chấn thương & PAR-Q+
          </h3>
        </div>
        <div className="space-y-3 p-4">
          {profile ? (
            <>
              <p className="rounded-[6px] border border-white/[0.06] bg-[#0e1017] px-3 py-2 text-[13px] whitespace-pre-wrap text-text-secondary">
                {profile.injuryNotes || 'Chưa có ghi chú chấn thương.'}
              </p>
              {profile.healthDeclaration?.length ? (
                <dl data-testid="health-declaration" className="divide-y divide-white/[0.06]">
                  {profile.healthDeclaration.map(({ question, answer }) => {
                    const isYes = answer.trim().toLowerCase() === 'có'
                    return (
                      <div key={question} className="flex items-start justify-between gap-4 py-2.5 text-[13px]">
                        <dt className="text-text-secondary">{question}</dt>
                        <dd
                          className={`shrink-0 rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${
                            isYes
                              ? 'border-amber-500/35 bg-amber-500/12 text-amber-300'
                              : 'border-white/[0.08] bg-white/[0.04] text-text-muted'
                          }`}
                        >
                          {answer}
                        </dd>
                      </div>
                    )
                  })}
                </dl>
              ) : (
                <p className="text-[13px] text-text-muted">Chưa có khai báo PAR-Q+.</p>
              )}
            </>
          ) : (
            <ProfileLoadState resource={profileResource} onRetry={onRetryProfile} />
          )}
        </div>
      </section>

      <section aria-label="Chỉ số cơ thể" className="flex flex-col gap-3">
        <h3 className="font-sans text-[15px] font-bold text-text-primary">
          Chỉ số cơ thể
        </h3>
        {resource.status === 'loading' && (
          <DetailPanelSkeleton sections={1} label="Đang tải chỉ số cơ thể…" />
        )}
        {resource.status === 'error' && (
          <InlineBanner
            variant="error"
            title="Không tải được chỉ số cơ thể"
            description={resource.message}
            actionLabel="Thử lại"
            onAction={retry}
          />
        )}
        {resource.status === 'unavailable' && (
          <p className="rounded-[8px] border border-white/[0.08] bg-[#161822] p-4 text-[13px] text-text-muted">
            Chỉ số cơ thể chưa khả dụng.
          </p>
        )}
        {data && data.length === 0 && (
          <p className="rounded-[8px] border border-white/[0.08] bg-[#161822] p-4 text-[13px] text-text-muted">
            Chưa có lần đo nào.
          </p>
        )}
        {data && data.length > 0 && (
          <PaginatedRows fixedPageSize={MANAGEMENT_PAGE_SIZE} rows={data}>
            {(pageRows) => (
              <div className="flex flex-col gap-3">
                {pageRows.map((item) => (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#161822]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-white/[0.02] px-4 py-2.5 text-[12px]">
                      <span className="whitespace-nowrap font-sans font-semibold tabular-nums text-text-primary">
                        {formatDateVn(item.measuredOn)}
                      </span>
                      {item.method && (
                        <span className="text-text-muted">
                          {measurementMethods[item.method] ?? item.method}
                        </span>
                      )}
                    </div>
                    <div className="p-4">
                      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {metricFields.map((field) => {
                          const value = item[field]
                          if (value == null) return null
                          return (
                            <div
                              key={field}
                              className="rounded-[6px] border border-white/[0.06] bg-[#0e1017] px-3 py-2"
                            >
                              <dt className="text-[11px] text-text-muted">{metricLabels[field]}</dt>
                              <dd className="mt-0.5 font-sans text-[16px] font-bold tabular-nums text-text-primary">
                                {metricFormat.format(value)}
                              </dd>
                            </div>
                          )
                        })}
                      </dl>
                      {item.note && (
                        <p className="mt-3 rounded-[6px] border border-white/[0.06] bg-[#0e1017] px-3 py-2 text-[12px] whitespace-pre-wrap text-text-secondary">
                          {item.note}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </PaginatedRows>
        )}
      </section>
    </div>
  )
}

function DeskChangeEmailSection({
  memberId,
  currentEmail,
  onChanged,
  onCancel,
}: {
  memberId: number
  currentEmail: string
  onChanged: (newEmail: string) => void
  onCancel: () => void
}) {
  const [step, setStep] = useState<'email' | 'otp'>('email')
  const [newEmail, setNewEmail] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  async function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const normalized = newEmail.trim().toLowerCase()
    if (!isValidEmail(normalized)) {
      setErrorMsg('Nhập Email mới hợp lệ.')
      return
    }
    if (normalized === currentEmail.trim().toLowerCase()) {
      setErrorMsg('Email mới phải khác Email đăng nhập hiện tại.')
      return
    }

    setSubmitting(true)
    setErrorMsg(null)
    try {
      await sendDeskChangeEmailOtp(memberId, normalized)
      setStep('otp')
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không gửi được mã xác thực.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (!isValidOtp(otpCode)) {
      setErrorMsg('Mã xác thực phải gồm 6 chữ số.')
      return
    }

    setSubmitting(true)
    setErrorMsg(null)
    try {
      await confirmDeskChangeEmail(memberId, newEmail.trim().toLowerCase(), otpCode.trim())
      onChanged(newEmail.trim().toLowerCase())
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể xác nhận đổi Email.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="space-y-3 rounded border border-brand-orange/40 bg-bg-elevated p-4">
      <h3 className="text-sm font-semibold text-text-primary">Đổi Email đăng nhập cho học viên</h3>
      {errorMsg && <InlineBanner variant="error" title="Lỗi đổi Email" description={errorMsg} />}
      {step === 'email' ? (
        <form onSubmit={handleSendOtp} className="flex flex-col gap-3" noValidate>
          <TextField
            label="Email mới"
            type="email"
            required
            value={newEmail}
            maxLength={254}
            onChange={(e) => { setNewEmail(e.target.value); setErrorMsg(null) }}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={submitting} onClick={onCancel}>Hủy</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Đang gửi OTP…' : 'Gửi mã xác thực'}</Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleConfirm} className="flex flex-col gap-3" noValidate>
          <p className="text-xs text-text-secondary">
            Mã OTP 6 chữ số đã được gửi tới <strong>{newEmail.trim().toLowerCase()}</strong>. Nhập mã học viên cung cấp để hoàn tất.
          </p>
          <TextField
            label="Mã OTP (6 chữ số)"
            required
            value={otpCode}
            maxLength={6}
            onChange={(e) => { setOtpCode(e.target.value.replace(/\D/g, '')); setErrorMsg(null) }}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={submitting} onClick={() => { setStep('email'); setOtpCode(''); setErrorMsg(null) }}>Đổi Email khác</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Đang xác nhận…' : 'Xác nhận đổi Email'}</Button>
          </div>
        </form>
      )}
    </section>
  )
}

export function MemberProfileDialog({
  member,
  loadProfile = loadManagedMemberProfile,
  onSaved,
  onClose,
  initialChangeEmail = false,
}: {
  member: MemberDirectoryEntry
  loadProfile?: (id: number, signal: AbortSignal) => Promise<ManagedMemberProfile | null>
  onSaved?: () => void
  onClose: () => void
  /** Opens with the change-email form already showing (when the actor may change it). */
  initialChangeEmail?: boolean
}) {
  const { session } = useAuth()
  const { hasPermission } = usePortalPermissionCheck()
  const isManager = session?.user.role === USER_ROLE.Manager
  const canReadHealth = isManager || hasPermission('health.view')
  const canEditProfile = isManager || hasPermission('member.edit')
  const canChangeEmail = (isManager || hasPermission('member.change_email')) &&
    (member.status === 'ACTIVE' || member.status === 'PENDING_ACTIVATION')

  const [tab, setTab] = useState<Tab>('profile')
  const [displayEmail, setDisplayEmail] = useState(member.email)
  const [showChangeEmail, setShowChangeEmail] = useState(initialChangeEmail && canChangeEmail)
  const [emailChangedNotice, setEmailChangedNotice] = useState<string | null>(null)
  const [profileSavedNotice, setProfileSavedNotice] = useState<string | null>(null)

  const load = useCallback((signal: AbortSignal) => loadProfile(member.id, signal), [loadProfile, member.id])
  const { resource, retry } = useManagementQuery(load)
  const profile = resource.status === 'ready' ? resource.data : undefined

  return (
    <ManagementDialog size="wide" title={member.fullName} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-white/[0.08] bg-[#181b25] px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3 text-sm">
            {profile?.avatarUrl && (
              <RoomImage key={profile.avatarUrl} src={profile.avatarUrl} alt={`Ảnh đại diện ${member.fullName}`}
                className="size-14 shrink-0 rounded-full" />
            )}
            <span className="rounded-[4px] border border-brand-orange/30 bg-brand-orange/10 px-2 py-0.5 font-sans text-xs font-semibold tabular-nums text-brand-orange">
              {member.memberCode}
            </span>
            <span className="min-w-0 break-words text-text-secondary">{displayEmail}</span>
            {member.phone && <span className="tabular-nums text-text-secondary">{member.phone}</span>}
          </div>
          {canChangeEmail && !showChangeEmail && (
            <Button variant="secondary" onClick={() => { setShowChangeEmail(true); setEmailChangedNotice(null) }}>
              Đổi Email
            </Button>
          )}
        </div>
        {emailChangedNotice && (
          <InlineBanner variant="success" title="Đã đổi Email" description={emailChangedNotice} />
        )}
        {profileSavedNotice && (
          <InlineBanner variant="success" title="Thành công" description={profileSavedNotice} />
        )}
        {showChangeEmail && (
          <DeskChangeEmailSection
            memberId={member.id}
            currentEmail={displayEmail}
            onCancel={() => setShowChangeEmail(false)}
            onChanged={(updatedEmail) => {
              setDisplayEmail(updatedEmail)
              setShowChangeEmail(false)
              setEmailChangedNotice(`Email đăng nhập đã chuyển sang ${updatedEmail}. Mọi phiên đăng nhập cũ của học viên đã bị thu hồi.`)
              onSaved?.()
            }}
          />
        )}
        {tab === 'profile' && (member.membership || member.classNames) && (
          <dl className="grid divide-y divide-white/[0.07] rounded-[8px] border border-white/[0.09] bg-[#171a24] text-sm sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            {member.membership && (
              <div className="min-w-0 px-4 py-3">
                <dt className="text-[11px] font-medium text-text-muted">Gói thành viên</dt>
                <dd className="mt-1 break-words font-medium text-text-primary">
                  {member.membership}{member.membershipExpiry && ` · ${member.membershipExpiry}`}
                </dd>
              </div>
            )}
            {member.classNames && (
              <div className="min-w-0 px-4 py-3">
                <dt className="text-[11px] font-medium text-text-muted">Lớp đang học</dt>
                <dd className="mt-1 break-words font-sans text-[16px] font-bold tabular-nums text-brand-orange">
                  {member.classNames}
                </dd>
              </div>
            )}
          </dl>
        )}
        <ManagementFilters<Tab>
          label="Thông tin thành viên"
          options={canReadHealth ? tabs : tabs.filter((item) => item.value !== 'health')}
          value={tab}
          onChange={setTab}
        />
        {tab === 'profile' && (profile ? (
          <MemberProfileForm
            memberId={member.id}
            profile={profile}
            canEdit={canEditProfile}
            canEditInjuryNotes={isManager}
            onSaved={() => {
              setProfileSavedNotice('Đã cập nhật hồ sơ thành viên.')
              retry()
              onSaved?.()
            }}
          />
        ) : (
          <ProfileLoadState resource={resource} onRetry={retry} />
        ))}
        {tab === 'check-ins' && <MemberCheckIns memberId={member.id} />}
        {canReadHealth && tab === 'health' && <MemberHealth memberId={member.id} profileResource={resource} onRetryProfile={retry} />}
      </div>
    </ManagementDialog>
  )
}
