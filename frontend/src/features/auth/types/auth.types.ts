export const USER_ROLE = {
  Member: 'Member',
  Coach: 'Coach',
  Receptionist: 'Receptionist',
  Manager: 'Manager',
} as const

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE]

export const GENDER = {
  Male: 'Male',
  Female: 'Female',
  Other: 'Other',
} as const

export type Gender = (typeof GENDER)[keyof typeof GENDER]

export const OTP_PURPOSE = {
  Register: 'register',
  Activate: 'activate',
  ForgotPassword: 'forgot_password',
} as const

export type OtpPurpose = (typeof OTP_PURPOSE)[keyof typeof OTP_PURPOSE]

export interface AuthUser {
  id: string
  memberCode?: string
  fullName: string
  phone: string
  email?: string
  role: UserRole
  permissions: string[]
}

export interface AuthSession {
  accessToken: string
  expiresAt: string
  mustChangePassword: boolean
  user: AuthUser
}

export interface LoginRequest {
  phone: string
  password: string
}

export type LoginResponse = AuthSession

export interface LoginFormValues {
  phone: string
  password: string
}

export interface LoginFieldErrors {
  phone?: string
  password?: string
}

export const LOGIN_BANNER_VARIANT = {
  Error: 'error',
  Warning: 'warning',
  Info: 'info',
  Success: 'success',
} as const

export type LoginBannerVariant = (typeof LOGIN_BANNER_VARIANT)[keyof typeof LOGIN_BANNER_VARIANT]

export interface LoginBannerAction {
  label: string
  actionType: 'activate' | 'forgot-password' | 'login' | 'register'
}

export interface LoginBannerState {
  variant: LoginBannerVariant
  title: string
  description: string
  action?: LoginBannerAction
  secondaryAction?: LoginBannerAction
}

export const LOGOUT_REASON = {
  Manual: 'manual',
  SessionExpired: 'session_expired',
} as const

export type LogoutReason = (typeof LOGOUT_REASON)[keyof typeof LOGOUT_REASON]

/* --- OTP & Multi-step Auth Flows (UC01, UC02, UC05, UC06) --- */

export interface SendOtpRequest {
  phone: string
  purpose: OtpPurpose
}

export interface SendOtpResponse {
  expiresInSeconds: number
  resendCooldownSeconds: number
  maxAttempts: number
  /** Dev-only hint when mock SMS is active */
  devOtpHint?: string
}

export interface VerifyOtpRequest {
  phone: string
  purpose: OtpPurpose
  otp: string
}

export interface VerifyOtpResponse {
  verificationToken: string
}

export interface RegisterInfoValues {
  fullName: string
  phone: string
  dateOfBirth: string
  gender: Gender | ''
  email: string
}

export interface RegisterInfoErrors {
  fullName?: string
  phone?: string
  dateOfBirth?: string
  gender?: string
  email?: string
}

export interface RegisterCompleteRequest {
  verificationToken: string
  fullName: string
  phone: string
  dateOfBirth: string
  gender: Gender
  email?: string
  password: string
  aiConsent: boolean
}

export interface ActivateCompleteRequest {
  verificationToken: string
  phone: string
  password: string
}

export interface ResetPasswordRequest {
  verificationToken: string
  phone: string
  newPassword: string
}

export interface ChangePasswordValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export interface ChangePasswordErrors {
  currentPassword?: string
  newPassword?: string
  confirmPassword?: string
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface SetPasswordValues {
  password: string
  confirmPassword: string
}

export interface SetPasswordErrors {
  password?: string
  confirmPassword?: string
}
