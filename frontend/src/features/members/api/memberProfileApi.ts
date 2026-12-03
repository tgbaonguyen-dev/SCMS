import { env } from '@/config/env'
import { GENDER, type Gender } from '@/features/auth/types/auth.types'
import { ApiError, httpRequest } from '@/lib/http/httpClient'
import { readStoredSession } from '@/lib/http/sessionStorage'
import {
  PAR_Q_QUESTIONS,
  type ChangeEmailConfirmPayload,
  type ChangeEmailSendOtpPayload,
  type ChangeEmailSendOtpResponse,
  type MemberProfile,
  type ParQAnswer,
  type UpdateMemberProfilePayload,
} from '../types/memberProfile.types'

/* --- Backend DTO Contracts (SCMS.Business.Services.Profiles) --- */

interface BackendMemberProfileDto {
  userId: number
  email: string
  fullName: string
  phone?: string | null
  memberCode: string
  dateOfBirth: string
  gender: string
  avatarUrl?: string | null
  trainingGoal?: string | null
  injuryNotes?: string | null
  emergencyContactName?: string | null
  emergencyContactPhone?: string | null
  aiConsent: boolean
  healthDeclaration?: boolean[] | null
  hasHealthFlag: boolean
  healthNote?: string | null
  healthDeclaredAt?: string | null
}

const PROFILE_STORAGE_KEY = 'scms.mock.member.profile.v1'
const MOCK_OTP_CODE = '482913'
const TAKEN_EMAILS = new Set([
  'hlv@kinetra.vn',
  'letan@kinetra.vn',
  'quanly@kinetra.vn',
  'locked@kinetra.vn',
])

let mockEmailOtpAttempts = 0

function mapBackendGender(raw?: string | null): Gender {
  switch ((raw ?? '').trim().toUpperCase()) {
    case 'FEMALE':
      return GENDER.Female
    case 'OTHER':
      return GENDER.Other
    default:
      return GENDER.Male
  }
}

function toBackendGender(gender: Gender): 'MALE' | 'FEMALE' | 'OTHER' {
  switch (gender) {
    case GENDER.Female:
      return 'FEMALE'
    case GENDER.Other:
      return 'OTHER'
    default:
      return 'MALE'
  }
}

function mapBoolArrayToParQ(arr?: boolean[] | null): Record<string, ParQAnswer> {
  const result: Record<string, ParQAnswer> = {}
  PAR_Q_QUESTIONS.forEach((q, idx) => {
    result[q.key] = arr?.[idx] ? 'YES' : 'NO'
  })
  return result
}

function mapParQToBoolArray(answers?: Record<string, ParQAnswer>): boolean[] | undefined {
  if (!answers) return undefined
  return PAR_Q_QUESTIONS.map((q) => answers[q.key] === 'YES')
}

function mapBackendProfileToUi(dto: BackendMemberProfileDto): MemberProfile {
  return {
    memberCode: dto.memberCode,
    email: dto.email,
    fullName: dto.fullName,
    dateOfBirth: dto.dateOfBirth,
    gender: mapBackendGender(dto.gender),
    phone: dto.phone ?? '',
    avatarUrl: dto.avatarUrl ?? undefined,
    trainingGoal: dto.trainingGoal ?? '',
    injuryNotes: dto.injuryNotes ?? '',
    emergencyContactName: dto.emergencyContactName ?? '',
    emergencyContactPhone: dto.emergencyContactPhone ?? '',
    aiConsent: dto.aiConsent,
    healthDeclaration: {
      answers: mapBoolArrayToParQ(dto.healthDeclaration),
      healthNotes: dto.healthNote ?? '',
    },
    hasHealthFlag: dto.hasHealthFlag,
  }
}

function computeHasHealthFlag(answers: Record<string, ParQAnswer>): boolean {
  return Object.values(answers).some((val) => val === 'YES')
}

function getDefaultMockProfile(): MemberProfile {
  const session = readStoredSession()
  const initialAnswers: Record<string, ParQAnswer> = {}
  for (const q of PAR_Q_QUESTIONS) {
    initialAnswers[q.key] = q.key === 'q6_bone_joint' ? 'YES' : 'NO'
  }

  return {
    memberCode: session?.user.memberCode ?? 'M000123',
    email: session?.user.email ?? 'hocvien@kinetra.vn',
    fullName: session?.user.fullName ?? 'Nguyễn Minh Khôi',
    dateOfBirth: '2001-05-18',
    gender: GENDER.Male,
    phone: session?.user.phone ?? '0912345678',
    trainingGoal: 'Tăng sức bền đối kháng Boxing, giảm tỷ lệ mỡ cơ thể xuống dưới 18% trong 12 tuần.',
    injuryNotes: '',
    emergencyContactName: 'Nguyễn Thị Mai',
    emergencyContactPhone: '0987654321',
    aiConsent: false,
    healthDeclaration: {
      answers: initialAnswers,
      healthNotes: '',
    },
    hasHealthFlag: true,
  }
}

function readMockProfile(): MemberProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY)
    if (!raw) return getDefaultMockProfile()
    const parsed = JSON.parse(raw) as MemberProfile
    const session = readStoredSession()
    return {
      ...parsed,
      email: session?.user.email ?? parsed.email,
      memberCode: session?.user.memberCode ?? parsed.memberCode,
    }
  } catch {
    return getDefaultMockProfile()
  }
}

function writeMockProfile(profile: MemberProfile): void {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile))
  } catch {
    // ignore storage quota errors
  }
}

/* --- REST API Functions --- */

/** UC07 (M02) — GET /api/members/me/profile (Authorize: MEMBER) */
export async function getMyMemberProfileApi(signal?: AbortSignal): Promise<MemberProfile> {
  if (env.useMockApi) {
    return readMockProfile()
  }
  const dto = await httpRequest<BackendMemberProfileDto>('/api/members/me/profile', {
    method: 'GET',
    auth: true,
    signal,
  })
  return mapBackendProfileToUi(dto)
}

/** UC07 (M02) — PUT /api/members/me/profile (Authorize: MEMBER) */
export async function updateMyMemberProfileApi(
  payload: UpdateMemberProfilePayload,
  signal?: AbortSignal,
): Promise<MemberProfile> {
  if (env.useMockApi) {
    const existing = readMockProfile()
    const answers = payload.healthDeclaration?.answers ?? existing.healthDeclaration.answers
    const updated: MemberProfile = {
      ...existing,
      fullName: payload.fullName.trim(),
      dateOfBirth: payload.dateOfBirth,
      gender: payload.gender,
      phone: payload.phone?.trim() ?? '',
      avatarUrl: payload.avatarUrl ?? existing.avatarUrl,
      trainingGoal: payload.trainingGoal?.trim() ?? '',
      injuryNotes: payload.injuryNotes?.trim() ?? '',
      emergencyContactName: payload.emergencyContactName?.trim() ?? '',
      emergencyContactPhone: payload.emergencyContactPhone?.trim() ?? '',
      aiConsent: payload.aiConsent,
      healthDeclaration: {
        answers,
        healthNotes: payload.healthDeclaration?.healthNotes?.trim() ?? '',
      },
      hasHealthFlag: computeHasHealthFlag(answers),
    }
    writeMockProfile(updated)
    return updated
  }

  const dto = await httpRequest<BackendMemberProfileDto>('/api/members/me/profile', {
    method: 'PUT',
    auth: true,
    body: {
      fullName: payload.fullName.trim(),
      dateOfBirth: payload.dateOfBirth || null,
      gender: toBackendGender(payload.gender),
      phone: payload.phone?.trim() || null,
      avatarUrl: payload.avatarUrl || null,
      trainingGoal: payload.trainingGoal?.trim() || null,
      injuryNotes: payload.injuryNotes?.trim() || null,
      emergencyContactName: payload.emergencyContactName?.trim() || null,
      emergencyContactPhone: payload.emergencyContactPhone?.trim() || null,
      aiConsent: payload.aiConsent,
      healthDeclaration: mapParQToBoolArray(payload.healthDeclaration?.answers),
      healthNote: payload.healthDeclaration?.healthNotes?.trim() || null,
    },
    signal,
  })
  return mapBackendProfileToUi(dto)
}

/**
 * UC08 (M03) — POST /api/users/me/change-email/send-otp
 * Temporary mock exception: /api/users/me/change-email/* is not yet merged on dev.
 */
export async function sendChangeEmailOtpApi(
  payload: ChangeEmailSendOtpPayload,
  signal?: AbortSignal,
): Promise<ChangeEmailSendOtpResponse> {
  const normalizedNewEmail = payload.newEmail.trim().toLowerCase()

  if (env.useMockApi || env.useMockPayments) {
    const current = readMockProfile()
    if (!payload.currentPassword) {
      throw new ApiError({
        status: 400,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Vui lòng nhập mật khẩu hiện tại.',
      })
    }
    if (normalizedNewEmail === current.email.toLowerCase()) {
      throw new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Email mới phải khác Email đăng nhập hiện tại.',
      })
    }
    if (TAKEN_EMAILS.has(normalizedNewEmail)) {
      throw new ApiError({
        status: 409,
        code: 'DUPLICATE_CONFLICT',
        message: 'Email đã được đăng ký cho một tài khoản khác.',
      })
    }

    mockEmailOtpAttempts = 0
    return {
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
      maxAttempts: 5,
      devOtpHint: MOCK_OTP_CODE,
    }
  }

  const raw = await httpRequest<{ cooldownSeconds?: number; expiresInSeconds?: number }>(
    '/api/users/me/change-email/send-otp',
    {
      method: 'POST',
      auth: true,
      body: {
        currentPassword: payload.currentPassword,
        newEmail: normalizedNewEmail,
      },
      signal,
    },
  )

  return {
    expiresInSeconds: raw.expiresInSeconds ?? 300,
    resendCooldownSeconds: raw.cooldownSeconds ?? 60,
    maxAttempts: 5,
  }
}

/**
 * UC08 (M03) — POST /api/users/me/change-email/confirm
 * Temporary mock exception: /api/users/me/change-email/* is not yet merged on dev.
 */
export async function confirmChangeEmailApi(
  payload: ChangeEmailConfirmPayload,
  signal?: AbortSignal,
): Promise<void> {
  if (env.useMockApi || env.useMockPayments) {
    if (payload.otpCode.trim() !== MOCK_OTP_CODE) {
      mockEmailOtpAttempts += 1
      const remaining = Math.max(0, 5 - mockEmailOtpAttempts)
      if (remaining === 0) {
        throw new ApiError({
          status: 400,
          code: 'OTP_MAX_ATTEMPTS',
          message: 'Đã nhập sai quá 5 lần. Mã OTP hiện tại đã bị hủy, vui lòng gửi lại mã mới.',
        })
      }
      throw new ApiError({
        status: 400,
        code: 'OTP_INVALID',
        message: `Mã xác thực không đúng. Còn ${remaining} lần thử.`,
        attemptsRemaining: remaining,
      })
    }

    const current = readMockProfile()
    writeMockProfile({
      ...current,
      email: payload.newEmail.trim().toLowerCase(),
    })
    return
  }

  await httpRequest<void>('/api/users/me/change-email/confirm', {
    method: 'POST',
    auth: true,
    body: {
      newEmail: payload.newEmail.trim().toLowerCase(),
      otpCode: payload.otpCode.trim(),
    },
    signal,
  })
}
