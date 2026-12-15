import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton, Skeleton } from '@/components/ui/Skeleton'
import { TextField } from '@/components/ui/TextField'
import { env } from '@/config/env'
import { canAccessPortalRoute, isAccessDenied } from '@/config/portalAccess'
import { getCurrentUserApi } from '@/features/auth/api/authApi'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import {
  getMyCoachProfile,
  updateMyCoachProfile,
  type CoachProfile,
  type UpdateCoachProfileRequest,
} from '@/features/training/api/coachProfileApi'
import {
  getCoachReviewSummaryApi,
  type CoachReviewSummaryDto,
} from '@/features/training/api/staffTrainingApi'
import {
  formatRatingVi,
  isCoachRatingAuthorized,
  RATING_UNAVAILABLE_TEXT,
} from '@/features/training/utils/coachRating'
import { ApiError } from '@/lib/http/httpClient'
import {
  IMAGE_UPLOAD_ACCEPT,
  resolveUploadedImageUrl,
  uploadImageApi,
} from '@/lib/uploads/imageUpload'

const editAccess = { role: USER_ROLE.Coach, permission: 'coach_profile.edit_own' } as const
const fieldLabel = 'text-[13px] font-medium text-text-secondary'
const fieldBox = 'w-full rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-3 text-sm leading-relaxed'

interface Draft {
  avatarUrl: string | null
  bio: string
  yearsExperience: string
  specialties: string
  certifications: { id: number; name: string }[]
}

type FieldErrors = Partial<Record<keyof Draft, string>>

async function canEditProfile(userId: string, signal: AbortSignal) {
  if (env.useMockAuth) return false
  const account = await getCurrentUserApi(signal)
  return account.id === userId && canAccessPortalRoute(editAccess, account.role, account.permissions)
}

function validate(payload: UpdateCoachProfileRequest, original: CoachProfile): FieldErrors {
  const errors: FieldErrors = {}
  if (payload.bio !== original.bio && (payload.bio?.length ?? 0) > 2000) {
    errors.bio = 'Giới thiệu tối đa 2.000 ký tự.'
  }
  const years = payload.yearsExperience
  if (years !== null && (!Number.isInteger(years) || years < 0 || years > 60)) {
    errors.yearsExperience = 'Nhập số nguyên từ 0 đến 60.'
  }
  if (payload.specialties !== original.specialties && (payload.specialties?.length ?? 0) > 150) {
    errors.specialties = 'Chuyên môn tối đa 150 ký tự.'
  }
  const { certifications } = payload
  const certificationsChanged = certifications.length !== original.certifications.length ||
    certifications.some((name, index) => name !== original.certifications[index])
  if (certificationsChanged && (certifications.length > 20 ||
    certifications.some((name) => !name || name.length > 150))) {
    errors.certifications = 'Nhập tối đa 20 chứng chỉ, mỗi chứng chỉ từ 1 đến 150 ký tự.'
  }
  return errors
}

function errorText(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

function getFieldErrors(error: ApiError): FieldErrors {
  const errors: FieldErrors = {}
  for (const [key, messages] of Object.entries(error.fieldErrors ?? {})) {
    const name = key.replace(/^\$\./, '').split('[')[0].toLowerCase()
    const field = (['bio', 'yearsExperience', 'specialties', 'certifications'] as const)
      .find((entry) => entry.toLowerCase() === name)
    if (field && messages[0]) errors[field] = messages[0]
  }
  return errors
}

export function CoachProfilePage({ userId }: { userId: string }) {
  const { permissions: portalPermissions, hasPermission } = usePortalPermissionCheck()
  const [attempt, setAttempt] = useState(0)
  const [profile, setProfile] = useState<CoachProfile>()
  const [loadError, setLoadError] = useState('')
  const [canEdit, setCanEdit] = useState(false)
  const [permissionChecked, setPermissionChecked] = useState(false)
  const [permissionFailed, setPermissionFailed] = useState(false)
  const [draft, setDraft] = useState<Draft>()
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const saveRequest = useRef<AbortController | null>(null)
  const nextCertificateId = useRef(0)
  /** undefined = loading, null = could not load; never filled with invented values. */
  const [reviewSummary, setReviewSummary] = useState<CoachReviewSummaryDto | null | undefined>(undefined)

  useEffect(() => {
    const controller = new AbortController()
    void getMyCoachProfile(controller.signal).then((data) => {
      if (controller.signal.aborted) return
      if (String(data.userId) !== userId) {
        setLoadError('Không thể xác minh hồ sơ của phiên đăng nhập.')
        return
      }
      setProfile(data)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setLoadError(errorText(error, 'Vui lòng thử tải lại hồ sơ.'))
      }
    })
    void getCoachReviewSummaryApi(undefined, controller.signal).then((summary) => {
      if (!controller.signal.aborted) setReviewSummary(summary)
    }).catch(() => {
      if (!controller.signal.aborted) setReviewSummary(null)
    })
    void canEditProfile(userId, controller.signal).then((allowed) => {
      if (!controller.signal.aborted) {
        setCanEdit(allowed)
        setPermissionChecked(true)
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setPermissionFailed(true)
        setPermissionChecked(true)
      }
    })
    return () => {
      controller.abort()
      saveRequest.current?.abort()
    }
  }, [attempt, userId])

  function retry() {
    setLoadError('')
    setPermissionFailed(false)
    setPermissionChecked(false)
    setCanEdit(false)
    setAttempt((current) => current + 1)
  }

  const effectiveCanEdit =
    portalPermissions !== undefined
      ? canEdit && hasPermission('coach_profile.edit_own')
      : canEdit

  function startEditing() {
    if (!profile || !effectiveCanEdit) return
    setSaved(false)
    setSaveError('')
    setUploadError('')
    setErrors({})
    setDraft({
      avatarUrl: profile.avatarUrl,
      bio: profile.bio ?? '',
      yearsExperience: profile.yearsExperience?.toString() ?? '',
      specialties: profile.specialties ?? '',
      certifications: profile.certifications.map((name) => ({ id: nextCertificateId.current++, name })),
    })
  }

  async function handleAvatarUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || uploadingAvatar || saving) return
    setUploadError('')
    setUploadingAvatar(true)
    try {
      const uploaded = await uploadImageApi(file, 'coaches')
      setDraft((current) => (current ? { ...current, avatarUrl: uploaded.url } : current))
    } catch (error) {
      setUploadError(errorText(error, 'Không thể tải ảnh hồ sơ lên, vui lòng thử lại.'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || !profile || !effectiveCanEdit || saveRequest.current) return
    const years = draft.yearsExperience.trim()
    const body: UpdateCoachProfileRequest = {
      avatarUrl: draft.avatarUrl,
      bio: draft.bio.trim() || null,
      yearsExperience: years === '' ? null : /^\d+$/.test(years) ? Number(years) : NaN,
      specialties: draft.specialties.trim() || null,
      certifications: draft.certifications.map(({ name }) => name.trim()),
    }
    const validation = validate(body, profile)
    setErrors(validation)
    setSaveError('')
    if (Object.keys(validation).length) return

    const controller = new AbortController()
    saveRequest.current = controller
    setSaving(true)
    try {
      const allowed = await canEditProfile(userId, controller.signal)
      if (controller.signal.aborted) return
      if (!allowed) {
        setCanEdit(false)
        setDraft(undefined)
        setSaveError('Tài khoản hiện chỉ có quyền xem hồ sơ.')
        return
      }
      const updated = await updateMyCoachProfile(profile.userId, body, controller.signal)
      if (controller.signal.aborted) return
      setProfile(updated)
      setDraft(undefined)
      setSaved(true)
    } catch (error) {
      if (controller.signal.aborted) return
      if (isAccessDenied(error)) {
        setCanEdit(false)
        setDraft(undefined)
      }
      if (error instanceof ApiError) setErrors(getFieldErrors(error))
      setSaveError(errorText(error, 'Vui lòng thử lưu lại hồ sơ.'))
    } finally {
      saveRequest.current = null
      if (!controller.signal.aborted) setSaving(false)
    }
  }

  return (
    <section className="flex flex-col items-start gap-5">
      <header className="w-full border-b border-white/[0.08] pb-3.5">
        <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
          Hồ Sơ HLV
        </h1>
      </header>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
        className="flex w-full max-w-[720px] flex-col gap-5 rounded-xl border border-white/[0.08] bg-[#0e0e12] p-5 sm:p-7"
      >
            {loadError ? (
              <InlineBanner variant="error" title="Không thể tải hồ sơ" description={loadError}
                actionLabel="Thử lại" onAction={retry} />
            ) : !profile ? (
              <DetailPanelSkeleton sections={2} label="Đang tải hồ sơ…" />
            ) : (
              <>
                <div
                  data-testid="coach-rating"
                  className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-sm tabular-nums text-text-secondary"
                >
                  {reviewSummary === undefined ? (
                    <div role="status" className="flex items-center">
                      <span className="sr-only">Đang tải điểm đánh giá…</span>
                      <Skeleton className="h-5 w-32" />
                    </div>
                  ) : reviewSummary === null ? (
                    'Chưa tải được điểm đánh giá.'
                  ) : isCoachRatingAuthorized(reviewSummary) && reviewSummary.avgCoachRating != null ? (
                    `Điểm đánh giá trung bình của bạn: ${formatRatingVi(reviewSummary.avgCoachRating)} / 5,0 (${reviewSummary.reviewCount} lượt đánh giá ẩn danh)`
                  ) : (
                    RATING_UNAVAILABLE_TEXT
                  )}
                </div>
                <div className="flex items-center gap-4">
                  {(draft ? draft.avatarUrl : profile.avatarUrl) && (
                    <img
                      src={resolveUploadedImageUrl(draft ? draft.avatarUrl : profile.avatarUrl)}
                      alt=""
                      className="size-14 shrink-0 rounded-full border border-white/[0.1] object-cover"
                    />
                  )}
                  <p className="min-w-0 break-words font-display text-[18px] font-bold text-text-primary">{profile.fullName}</p>
                </div>
                {permissionFailed && (
                  <InlineBanner variant="warning" title="Chưa xác minh được quyền chỉnh sửa"
                    description="Bạn vẫn có thể xem hồ sơ." actionLabel="Thử lại" onAction={retry} />
                )}
                {saved && (
                  <InlineBanner variant="success" title="Đã cập nhật hồ sơ Huấn luyện viên"
                    description="Thông tin hồ sơ đã được lưu." />
                )}
                {saveError && (
                  <InlineBanner variant="error" title="Không thể lưu hồ sơ" description={saveError} />
                )}

                {draft ? (
                  <motion.form
                    key="edit"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={(event) => void save(event)}
                    noValidate
                    aria-busy={saving || uploadingAvatar}
                  >
                    <fieldset disabled={saving || uploadingAvatar} className="flex min-w-0 flex-col gap-[18px]">
                      <div className="flex flex-col gap-2">
                        <span className={fieldLabel}>Ảnh hồ sơ Huấn luyện viên</span>
                        <div className="flex flex-wrap items-center gap-3">
                          <label
                            className={`inline-flex h-[40px] items-center justify-center whitespace-nowrap rounded-lg border border-white/[0.12] bg-[#121318] px-3.5 text-xs font-semibold uppercase tracking-[0.04em] text-text-primary transition-colors ${
                              saving || uploadingAvatar
                                ? 'cursor-not-allowed opacity-60'
                                : 'cursor-pointer hover:border-[#ff7a00]'
                            }`}
                          >
                            {uploadingAvatar ? 'Đang tải ảnh…' : 'Tải ảnh hồ sơ'}
                            <input
                              type="file"
                              accept={IMAGE_UPLOAD_ACCEPT}
                              disabled={saving || uploadingAvatar}
                              onChange={(event) => void handleAvatarUpload(event)}
                              className="hidden"
                            />
                          </label>
                          {draft.avatarUrl && (
                            <Button
                              variant="ghost"
                              onClick={() => setDraft({ ...draft, avatarUrl: null })}
                            >
                              Xóa ảnh
                            </Button>
                          )}
                          <span className="text-xs text-text-muted">JPG, PNG hoặc WEBP, tối đa 5 MB.</span>
                        </div>
                        {uploadError && (
                          <p role="alert" className="text-xs text-status-danger">
                            {uploadError}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className={fieldLabel} htmlFor="coach-profile-bio">Giới thiệu ngắn</label>
                        <textarea id="coach-profile-bio" rows={3} value={draft.bio}
                          className={`${fieldBox} text-text-primary focus:border-[#ff7a00] focus:outline-none`}
                          aria-invalid={Boolean(errors.bio)}
                          aria-describedby={errors.bio ? 'coach-profile-bio-error' : undefined}
                          onChange={(event) => setDraft({ ...draft, bio: event.target.value })} />
                        {errors.bio && <p role="alert" id="coach-profile-bio-error" className="text-xs text-status-danger">{errors.bio}</p>}
                      </div>
                      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
                        <TextField label="Số năm kinh nghiệm" inputMode="numeric"
                          value={draft.yearsExperience} error={errors.yearsExperience}
                          onChange={(event) => setDraft({ ...draft, yearsExperience: event.target.value })} />
                        <TextField label="Chuyên môn" value={draft.specialties} error={errors.specialties}
                          onChange={(event) => setDraft({ ...draft, specialties: event.target.value })} />
                      </div>
                      <fieldset className="min-w-0 space-y-2" aria-describedby={errors.certifications ? 'coach-profile-certifications-error' : undefined}>
                        <legend className={fieldLabel}>Chứng chỉ</legend>
                        {draft.certifications.map(({ id, name }, index) => (
                          <div key={id} className="flex items-end gap-2">
                            <TextField label={`Chứng chỉ ${index + 1}`} value={name}
                              onChange={(event) => setDraft({
                                ...draft,
                                certifications: draft.certifications.map((entry) =>
                                  entry.id === id ? { ...entry, name: event.target.value } : entry),
                              })} />
                            <Button variant="secondary" aria-label={`Xóa chứng chỉ ${index + 1}`}
                              onClick={() => setDraft({
                                ...draft, certifications: draft.certifications.filter((entry) => entry.id !== id),
                              })}>
                              Xóa
                            </Button>
                          </div>
                        ))}
                        {errors.certifications && (
                          <p role="alert" id="coach-profile-certifications-error" className="text-xs text-status-danger">
                            {errors.certifications}
                          </p>
                        )}
                        <Button variant="secondary" disabled={draft.certifications.length >= 20}
                          onClick={() => setDraft({
                            ...draft, certifications: [...draft.certifications, { id: nextCertificateId.current++, name: '' }],
                          })}>
                          Thêm chứng chỉ
                        </Button>
                      </fieldset>
                      <div className="flex flex-wrap gap-3">
                        <Button type="submit" disabled={!effectiveCanEdit} isLoading={saving} loadingText="Đang lưu…">Lưu hồ sơ công khai</Button>
                        <Button variant="ghost" onClick={() => { setDraft(undefined); setSaveError('') }}>Hủy</Button>
                      </div>
                    </fieldset>
                  </motion.form>
                ) : (
                  <motion.div
                    key="view"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col gap-[18px]"
                  >
                    <dl className="space-y-[18px]">
                      <div className="space-y-2">
                        <dt className={fieldLabel}>Giới thiệu ngắn</dt>
                        <dd className={`${fieldBox} whitespace-pre-wrap break-words text-text-secondary`}>{profile.bio || 'Chưa cập nhật'}</dd>
                      </div>
                      <div className="space-y-2">
                        <dt className={fieldLabel}>Số năm kinh nghiệm &amp; Chuyên môn</dt>
                        <dd className={`${fieldBox} break-words text-text-secondary`}>
                          {[
                            profile.yearsExperience === null ? null : `${profile.yearsExperience} năm kinh nghiệm`,
                            profile.specialties,
                          ].filter(Boolean).join(' · ') || 'Chưa cập nhật'}
                        </dd>
                      </div>
                      <div className="space-y-2">
                        <dt className={fieldLabel}>Chứng chỉ</dt>
                        <dd className={`${fieldBox} break-words text-text-secondary`}>
                          {profile.certifications.join(' · ') || 'Chưa cập nhật'}
                        </dd>
                      </div>
                    </dl>
                    {effectiveCanEdit ? (
                      <Button className="self-start" onClick={startEditing}>Sửa hồ sơ</Button>
                    ) : (permissionChecked || portalPermissions !== undefined) && !permissionFailed ? (
                      <p className="font-sans text-xs text-text-muted" data-testid="c08-readonly-notice">
                        Chế độ chỉ xem: tài khoản hiện không được cấp quyền chỉnh sửa hồ sơ công khai.
                      </p>
                    ) : null}
                  </motion.div>
                )}
              </>
            )}
      </motion.div>
    </section>
  )
}
