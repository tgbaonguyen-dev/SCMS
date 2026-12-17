import { env } from '@/config/env'
import { httpRequest, revokeStoredSignIn } from '@/lib/http/httpClient'
import {
  GENDER,
  OTP_PURPOSE,
  USER_ROLE,
  type ActivateCompleteRequest,
  type AuthSession,
  type AuthUser,
  type ChangePasswordRequest,
  type Gender,
  type LoginRequest,
  type LoginResponse,
  type RegisterCompleteRequest,
  type ResetPasswordRequest,
  type SendOtpRequest,
  type SendOtpResponse,
  type UserRole,
  type VerifyOtpRequest,
  type VerifyOtpResponse,
} from '../types/auth.types'
import {
  mockChangePasswordApi,
  mockCompleteActivateApi,
  mockCompleteRegisterApi,
  mockLoginApi,
  mockLogoutApi,
  mockResetPasswordApi,
  mockSendOtpApi,
  mockVerifyOtpApi,
} from './mockAuthApi'

interface BackendAuthUserDto {
  id: number | string
  email: string
  fullName: string
  phone?: string | null
  roleCode?: string
  role?: string
  memberCode?: string | null
  mustChangePassword?: boolean
  permissions?: string[]
}

interface BackendAuthSessionDto {
  accessToken: string
  refreshToken?: string
  expiresAt: string
  mustChangePassword?: boolean
  user: BackendAuthUserDto
  permissions?: string[]
}

interface BackendSendOtpResponse {
  cooldownSeconds?: number
  resendCooldownSeconds?: number
  expiresInSeconds?: number
  maxAttempts?: number
  message?: string | null
}

interface RefreshTokenResponse {
  accessToken: string
  refreshToken: string
  expiresAt: string
}

function mapRoleCode(rawRole?: string): UserRole {
  switch ((rawRole ?? '').trim().toUpperCase()) {
    case 'COACH':
      return USER_ROLE.Coach
    case 'RECEPTIONIST':
      return USER_ROLE.Receptionist
    case 'MANAGER':
      return USER_ROLE.Manager
    default:
      return USER_ROLE.Member
  }
}

function toBackendGender(gender?: Gender): 'MALE' | 'FEMALE' | 'OTHER' | undefined {
  if (!gender) return undefined
  switch (gender) {
    case GENDER.Male:
      return 'MALE'
    case GENDER.Female:
      return 'FEMALE'
    default:
      return 'OTHER'
  }
}

function mapAuthUser(dto: BackendAuthUserDto, fallbackPermissions?: string[]): AuthUser {
  return {
    id: String(dto.id),
    email: dto.email,
    fullName: dto.fullName,
    phone: dto.phone ?? undefined,
    memberCode: dto.memberCode ?? undefined,
    role: mapRoleCode(dto.roleCode ?? dto.role),
    permissions: dto.permissions ?? fallbackPermissions ?? [],
  }
}

function mapAuthSession(dto: BackendAuthSessionDto): AuthSession {
  const permissions = dto.permissions ?? dto.user.permissions ?? []
  return {
    accessToken: dto.accessToken,
    refreshToken: dto.refreshToken,
    expiresAt: dto.expiresAt,
    mustChangePassword: Boolean(dto.mustChangePassword ?? dto.user.mustChangePassword),
    user: mapAuthUser(dto.user, permissions),
  }
}

/**
 * Auth REST API client aligned 1:1 with backend SCMS.Api.Controllers.Identity.AuthController.
 */

/** UC03 — POST /api/auth/login */
export async function loginApi(
  payload: LoginRequest,
  signal?: AbortSignal,
): Promise<LoginResponse> {
  if (env.useMockAuth) return mockLoginApi(payload)
  const dto = await httpRequest<BackendAuthSessionDto>('/api/auth/login', {
    method: 'POST',
    body: {
      email: payload.email.trim(),
      password: payload.password,
    },
    auth: false,
    signal,
  })
  return mapAuthSession(dto)
}

/** UC03 — POST /api/auth/refresh */
export function refreshTokenApi(
  refreshToken: string,
  signal?: AbortSignal,
): Promise<RefreshTokenResponse> {
  return httpRequest<RefreshTokenResponse>('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken },
    auth: false,
    signal,
  })
}

/**
 * UC04 — POST /api/auth/logout (requires Bearer accessToken + RefreshRequest body).
 * Resolves when the server has ended the session; rejects when that is not confirmed.
 */
export async function logoutApi(signal?: AbortSignal): Promise<void> {
  if (env.useMockAuth) return mockLogoutApi()
  await revokeStoredSignIn(
    (session) => httpRequest<void>('/api/auth/logout', {
      method: 'POST',
      body: { refreshToken: session.refreshToken ?? null },
      headers: { Authorization: `Bearer ${session.accessToken}` },
      auth: false,
      signal: signal ?? AbortSignal.timeout(10_000),
    }),
    refreshTokenApi,
  )
}

/** GET /api/auth/me */
export async function getCurrentUserApi(signal?: AbortSignal): Promise<AuthUser> {
  const dto = await httpRequest<BackendAuthUserDto>('/api/auth/me', {
    method: 'GET',
    auth: true,
    signal,
  })
  return mapAuthUser(dto)
}

/**
 * UC01 / UC02 / UC05 — Send Email OTP
 * - Register:       POST /api/auth/register/send-otp (requires email, fullName, dateOfBirth, gender, phone?)
 * - Activate:       POST /api/auth/activate/send-otp ({ email })
 * - ForgotPassword: POST /api/auth/forgot-password/send-otp ({ email })
 */
export async function sendOtpApi(
  payload: SendOtpRequest,
  signal?: AbortSignal,
): Promise<SendOtpResponse> {
  if (env.useMockAuth) return mockSendOtpApi(payload)

  const endpointByPurpose: Record<SendOtpRequest['purpose'], string> = {
    [OTP_PURPOSE.Register]: '/api/auth/register/send-otp',
    [OTP_PURPOSE.Activate]: '/api/auth/activate/send-otp',
    [OTP_PURPOSE.ForgotPassword]: '/api/auth/forgot-password/send-otp',
  }

  const body =
    payload.purpose === OTP_PURPOSE.Register
      ? {
          email: payload.email.trim(),
          fullName: payload.fullName?.trim(),
          dateOfBirth: payload.dateOfBirth,
          gender: toBackendGender(payload.gender),
          phone: payload.phone?.trim() || null,
        }
      : {
          email: payload.email.trim(),
        }

  const raw = await httpRequest<BackendSendOtpResponse>(endpointByPurpose[payload.purpose], {
    method: 'POST',
    body,
    auth: false,
    signal,
  })

  return {
    expiresInSeconds: raw.expiresInSeconds ?? 300,
    resendCooldownSeconds: raw.cooldownSeconds ?? raw.resendCooldownSeconds ?? 60,
    maxAttempts: raw.maxAttempts ?? 5,
    message: raw.message ?? undefined,
  }
}

/**
 * UC01 / UC02 / UC05 — Verify Email OTP (returns { verificationToken })
 * - Register:       POST /api/auth/register/verify-otp
 * - Activate:       POST /api/auth/activate/verify-otp
 * - ForgotPassword: POST /api/auth/forgot-password/verify-otp
 */
export async function verifyOtpApi(
  payload: VerifyOtpRequest,
  signal?: AbortSignal,
): Promise<VerifyOtpResponse> {
  if (env.useMockAuth) return mockVerifyOtpApi(payload)

  const endpointByPurpose: Record<VerifyOtpRequest['purpose'], string> = {
    [OTP_PURPOSE.Register]: '/api/auth/register/verify-otp',
    [OTP_PURPOSE.Activate]: '/api/auth/activate/verify-otp',
    [OTP_PURPOSE.ForgotPassword]: '/api/auth/forgot-password/verify-otp',
  }

  return httpRequest<VerifyOtpResponse>(endpointByPurpose[payload.purpose], {
    method: 'POST',
    body: {
      email: payload.email.trim(),
      otpCode: payload.otp.trim(),
    },
    auth: false,
    signal,
  })
}

/** UC01 — POST /api/auth/register/complete */
export async function completeRegisterApi(
  payload: RegisterCompleteRequest,
  signal?: AbortSignal,
): Promise<LoginResponse> {
  if (env.useMockAuth) return mockCompleteRegisterApi(payload)
  const dto = await httpRequest<BackendAuthSessionDto>('/api/auth/register/complete', {
    method: 'POST',
    body: {
      verificationToken: payload.verificationToken,
      fullName: payload.fullName.trim(),
      dateOfBirth: payload.dateOfBirth,
      gender: toBackendGender(payload.gender),
      phone: payload.phone?.trim() || null,
      password: payload.password,
      confirmPassword: payload.confirmPassword,
      aiConsent: payload.aiConsent,
      healthDeclaration: payload.healthDeclaration,
      healthNote: payload.healthNote,
    },
    auth: false,
    signal,
  })
  return mapAuthSession(dto)
}

/** UC02 — POST /api/auth/activate/complete */
export async function completeActivateApi(
  payload: ActivateCompleteRequest,
  signal?: AbortSignal,
): Promise<LoginResponse> {
  if (env.useMockAuth) return mockCompleteActivateApi(payload)
  const dto = await httpRequest<BackendAuthSessionDto>('/api/auth/activate/complete', {
    method: 'POST',
    body: {
      verificationToken: payload.verificationToken,
      password: payload.password,
      confirmPassword: payload.confirmPassword,
    },
    auth: false,
    signal,
  })
  return mapAuthSession(dto)
}

/** UC05 — POST /api/auth/forgot-password/reset */
export async function resetPasswordApi(
  payload: ResetPasswordRequest,
  signal?: AbortSignal,
): Promise<void> {
  if (env.useMockAuth) return mockResetPasswordApi(payload)
  await httpRequest<{ message?: string }>('/api/auth/forgot-password/reset', {
    method: 'POST',
    body: {
      verificationToken: payload.verificationToken,
      newPassword: payload.newPassword,
      confirmPassword: payload.confirmPassword,
    },
    auth: false,
    signal,
  })
}

/** UC06 — POST /api/auth/change-password (requires Bearer accessToken) */
export async function changePasswordApi(
  payload: ChangePasswordRequest,
  signal?: AbortSignal,
): Promise<void> {
  if (env.useMockAuth) return mockChangePasswordApi(payload)
  await httpRequest<{ message?: string }>('/api/auth/change-password', {
    method: 'POST',
    body: {
      currentPassword: payload.currentPassword,
      newPassword: payload.newPassword,
      confirmPassword: payload.confirmPassword,
    },
    auth: true,
    signal,
  })
}
