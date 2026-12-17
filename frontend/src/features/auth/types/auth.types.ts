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
  email: string
  phone?: string
  role: UserRole
  permissions: string[]
}

export interface AuthSession {
  accessToken: string
  refreshToken?: string
  expiresAt: string
  mustChangePassword: boolean
  user: AuthUser
  /** Client-side id of one sign-in. Token rotation and profile updates keep it. */
  signInId?: string
}

export interface LoginRequest {
  email: string
  password: string
}

export type LoginResponse = AuthSession

export interface LoginFormValues {
  email: string
  password: string
}

export interface LoginFieldErrors {
  email?: string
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
  /** Manual logout where the server did not confirm that the session ended. */
  ManualUnconfirmed: 'manual_unconfirmed',
  SessionExpired: 'session_expired',
  EmailChanged: 'email_changed',
} as const

export type LogoutReason = (typeof LOGOUT_REASON)[keyof typeof LOGOUT_REASON]

/* --- OTP & Multi-step Auth Flows (UC01, UC02, UC05, UC06) --- */

export interface SendOtpRequest {
  email: string
  purpose: OtpPurpose
  /** Required by BE RegisterSendOtpRequest (POST /api/auth/register/send-otp) */
  fullName?: string
  dateOfBirth?: string
  gender?: Gender
  phone?: string
}

export interface SendOtpResponse {
  expiresInSeconds: number
  resendCooldownSeconds: number
  maxAttempts: number
  message?: string
  /** Dev-only hint when mock Email OTP is active */
  devOtpHint?: string
}

export interface VerifyOtpRequest {
  email: string
  purpose: OtpPurpose
  otp: string
}

export interface VerifyOtpResponse {
  verificationToken: string
}

export interface RegisterInfoValues {
  fullName: string
  email: string
  dateOfBirth: string
  gender: Gender | ''
  phone: string
}

export interface RegisterInfoErrors {
  fullName?: string
  email?: string
  dateOfBirth?: string
  gender?: string
  phone?: string
}

export interface RegisterCompleteRequest {
  verificationToken: string
  fullName: string
  email: string
  dateOfBirth: string
  gender: Gender
  phone?: string
  password: string
  confirmPassword: string
  aiConsent: boolean
  healthDeclaration?: (boolean | null)[]
  healthNote?: string | null
}

export interface ActivateCompleteRequest {
  verificationToken: string
  email: string
  password: string
  confirmPassword: string
}

export interface ResetPasswordRequest {
  verificationToken: string
  email: string
  newPassword: string
  confirmPassword: string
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
  confirmPassword: string
}

export interface SetPasswordValues {
  password: string
  confirmPassword: string
}

export interface SetPasswordErrors {
  password?: string
  confirmPassword?: string
}
