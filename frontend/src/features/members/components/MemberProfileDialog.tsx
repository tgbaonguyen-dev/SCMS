import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { useCallback, useState } from 'react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementFilters,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
} from '@/components/management/ManagementTable'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import type { ManagementResource } from '@/features/management/managementQuery'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useAuth } from '@/hooks/useAuth'
import { listMemberBodyMeasurements, listMemberCheckIns, type MemberBodyMeasurement } from '../api/memberManagementApi'
import { MemberProfileForm, type MemberProfileFields } from './MemberProfileForm'

export interface MemberDirectoryEntry {
  id: number
  fullName: string
  email: string
  memberCode: string
  phone?: string
  membership?: string
  classNames?: string
  status: string
}

export interface ManagedMemberProfile extends MemberProfileFields {
  injuryNotes?: string
  healthDeclaration?: { question: string; answer: string }[]
}

const tabs = [
  { value: 'profile', label: 'Hồ sơ' },
  { value: 'check-ins', label: 'Lượt vào' },
  { value: 'health', label: 'Sức khỏe & PAR-Q+' },
] as const
type Tab = (typeof tabs)[number]['value']

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit',
})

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
        // Check-in IDs are JSON int64 numbers. Display-only rows use their page position.
        <tr key={`${page}:${index}`} className={managementRow}>
          <td className={managementCell}>{dateFormat.format(new Date(item.checkedInAt))}</td>
          <td className={managementCell}>{timeFormat.format(new Date(item.checkedInAt))}</td>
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
      return <InlineBanner variant="info" title="Đang tải hồ sơ" description="Vui lòng chờ trong giây lát." />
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
    <>
      <section className="space-y-2 rounded border border-border-divider bg-bg-elevated p-4 text-sm">
        <h3 className="font-semibold">Ghi chú chấn thương và PAR-Q+</h3>
        {profile ? (
          <>
            <p className="whitespace-pre-wrap text-text-secondary">{profile.injuryNotes || 'Chưa có ghi chú chấn thương.'}</p>
            {profile.healthDeclaration?.length ? (
              <dl className="space-y-2">
                {profile.healthDeclaration.map(({ question, answer }) => (
                  <div key={question} className="flex justify-between gap-2"><dt>{question}</dt><dd>{answer}</dd></div>
                ))}
              </dl>
            ) : <p className="text-text-muted">Chưa có khai báo PAR-Q+.</p>}
          </>
        ) : <ProfileLoadState resource={profileResource} onRetry={onRetryProfile} />}
      </section>
      <ManagementTable
        label="Chỉ số cơ thể"
        headers={['Ngày đo', 'Chỉ số và ghi chú']}
        busy={resource.status === 'loading'}
      >
        {data?.length ? data.map((item) => (
          <tr key={item.id} className={managementRow}>
            <th scope="row" className={`${managementCell} whitespace-nowrap font-medium`}>
              {dateFormat.format(new Date(item.measuredOn))}
              {item.method && <span className="block text-xs text-text-muted">{measurementMethods[item.method] ?? item.method}</span>}
            </th>
            <td className={managementCell}>
              <dl className="flex max-w-[min(70vw,34rem)] flex-wrap gap-x-5 gap-y-2">
                {metricFields.map((field) => {
                  const value = item[field]
                  if (value == null) return null
                  return (
                    <div key={field}>
                      <dt className="text-xs text-text-muted">{metricLabels[field]}</dt>
                      <dd className="text-text-primary">{metricFormat.format(value)}</dd>
                    </div>
                  )
                })}
              </dl>
              {item.note && <p className="mt-2 max-w-[min(70vw,34rem)] wrap-break-word whitespace-pre-wrap">{item.note}</p>}
            </td>
          </tr>
        )) : (
          <ManagementTableState columns={2} resource={resource} empty="Chưa có lần đo nào." unavailable="Chỉ số cơ thể chưa khả dụng." onRetry={retry} />
        )}
      </ManagementTable>
    </>
  )
}

export function MemberProfileDialog({
  member, loadProfile, onClose,
}: {
  member: MemberDirectoryEntry
  loadProfile?: (id: number, signal: AbortSignal) => Promise<ManagedMemberProfile | null>
  onClose: () => void
}) {
  const { session } = useAuth()
  const canReadHealth = session?.user.role === USER_ROLE.Manager
  const [tab, setTab] = useState<Tab>('profile')
  const load = useCallback(async (signal: AbortSignal) => {
    if (!loadProfile) throw new Error('Member profile unavailable')
    return loadProfile(member.id, signal)
  }, [loadProfile, member.id])
  const { resource, retry } = useManagementQuery(loadProfile ? load : undefined)
  const profile = resource.status === 'ready' ? resource.data : undefined

  return (
    <ManagementDialog title={member.fullName} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-text-secondary">{member.memberCode} · {member.email}</p>
        {tab === 'profile' && (member.membership || member.classNames) && (
          <dl className="grid gap-3 rounded border border-border-divider bg-bg-elevated p-4 text-sm sm:grid-cols-2">
            {member.membership && <div><dt className="text-text-muted">Gói thành viên</dt><dd>{member.membership}</dd></div>}
            {member.classNames && <div><dt className="text-text-muted">Lớp đang học</dt><dd>{member.classNames}</dd></div>}
          </dl>
        )}
        <ManagementFilters<Tab>
          label="Thông tin thành viên"
          options={canReadHealth ? tabs : tabs.filter((item) => item.value !== 'health')}
          value={tab}
          onChange={setTab}
        />
        {tab === 'profile' && (profile ? <MemberProfileForm profile={profile} /> : (
          <ProfileLoadState resource={resource} onRetry={retry} />
        ))}
        {tab === 'check-ins' && <MemberCheckIns memberId={member.id} />}
        {canReadHealth && tab === 'health' && <MemberHealth memberId={member.id} profileResource={resource} onRetryProfile={retry} />}
      </div>
    </ManagementDialog>
  )
}
