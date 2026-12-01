export const USER_ROLE = {
  Member: 'Member',
  Coach: 'Coach',
  Receptionist: 'Receptionist',
  Manager: 'Manager',
} as const

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE]

export interface LoginRequest {
  phone: string
  password: string
}

export interface LoginResponse {
  accessToken: string
  expiresAt: string
  mustChangePassword: boolean
  user: {
    id: string
    fullName: string
    phone: string
    role: UserRole
    permissions: string[]
  }
}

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
  actionType: 'activate' | 'forgot-password'
}

export interface LoginBannerState {
  variant: LoginBannerVariant
  title: string
  description: string
  action?: LoginBannerAction
}
