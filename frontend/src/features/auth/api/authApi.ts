import { env } from '@/config/env'
import { httpRequest } from '@/lib/http/httpClient'
import type {
  ActivateCompleteRequest,
  ChangePasswordRequest,
  LoginRequest,
  LoginResponse,
  RegisterCompleteRequest,
  ResetPasswordRequest,
  SendOtpRequest,
  SendOtpResponse,
  VerifyOtpRequest,
  VerifyOtpResponse,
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

/** UC03 — Login */
export function loginApi(payload: LoginRequest, signal?: AbortSignal): Promise<LoginResponse> {
  if (env.useMockAuth) return mockLoginApi(payload)
  return httpRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: payload,
    auth: false,
    signal,
  })
}

/** UC04 — Logout */
export function logoutApi(signal?: AbortSignal): Promise<void> {
  if (env.useMockAuth) return mockLogoutApi()
  return httpRequest<void>('/api/auth/logout', {
    method: 'POST',
    signal,
  })
}

/** UC01 / UC02 / UC05 — Send OTP */
export function sendOtpApi(payload: SendOtpRequest, signal?: AbortSignal): Promise<SendOtpResponse> {
  if (env.useMockAuth) return mockSendOtpApi(payload)
  return httpRequest<SendOtpResponse>('/api/auth/otp/send', {
    method: 'POST',
    body: payload,
    auth: false,
    signal,
  })
}

/** UC01 / UC02 / UC05 — Verify OTP */
export function verifyOtpApi(
  payload: VerifyOtpRequest,
  signal?: AbortSignal,
): Promise<VerifyOtpResponse> {
  if (env.useMockAuth) return mockVerifyOtpApi(payload)
  return httpRequest<VerifyOtpResponse>('/api/auth/otp/verify', {
    method: 'POST',
    body: payload,
    auth: false,
    signal,
  })
}

/** UC01 — Complete member self-registration */
export function completeRegisterApi(
  payload: RegisterCompleteRequest,
  signal?: AbortSignal,
): Promise<LoginResponse> {
  if (env.useMockAuth) return mockCompleteRegisterApi(payload)
  return httpRequest<LoginResponse>('/api/auth/register', {
    method: 'POST',
    body: payload,
    auth: false,
    signal,
  })
}

/** UC02 — Complete receptionist-created account activation */
export function completeActivateApi(
  payload: ActivateCompleteRequest,
  signal?: AbortSignal,
): Promise<LoginResponse> {
  if (env.useMockAuth) return mockCompleteActivateApi(payload)
  return httpRequest<LoginResponse>('/api/auth/activate', {
    method: 'POST',
    body: payload,
    auth: false,
    signal,
  })
}

/** UC05 — Reset forgotten password */
export function resetPasswordApi(
  payload: ResetPasswordRequest,
  signal?: AbortSignal,
): Promise<void> {
  if (env.useMockAuth) return mockResetPasswordApi(payload)
  return httpRequest<void>('/api/auth/forgot-password/reset', {
    method: 'POST',
    body: payload,
    auth: false,
    signal,
  })
}

/** UC06 — Change password (normal & forced first-time staff login) */
export function changePasswordApi(
  payload: ChangePasswordRequest,
  signal?: AbortSignal,
): Promise<void> {
  if (env.useMockAuth) return mockChangePasswordApi(payload)
  return httpRequest<void>('/api/auth/change-password', {
    method: 'POST',
    body: payload,
    signal,
  })
}
