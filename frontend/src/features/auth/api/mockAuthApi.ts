import { ApiError } from '@/lib/http/httpClient'
import { readStoredSession } from '@/lib/http/sessionStorage'
import {
  OTP_PURPOSE,
  USER_ROLE,
  type ActivateCompleteRequest,
  type ChangePasswordRequest,
  type LoginRequest,
  type LoginResponse,
  type OtpPurpose,
  type RegisterCompleteRequest,
  type ResetPasswordRequest,
  type SendOtpRequest,
  type SendOtpResponse,
  type VerifyOtpRequest,
  type VerifyOtpResponse,
} from '../types/auth.types'

interface MockAccountRecord {
  id: string
  memberCode?: string
  fullName: string
  phone: string
  email?: string
  password: string
  role: LoginResponse['user']['role']
  status: 'Active' | 'Locked' | 'Unactivated'
  mustChangePassword?: boolean
}

interface MockOtpRecord {
  code: string
  expiresAt: number
  attemptsLeft: number
  canSend: boolean
}

const MOCK_OTP_CODE = '482913'
const OTP_EXPIRY_SECONDS = 5 * 60
const OTP_RESEND_COOLDOWN_SECONDS = 60
const OTP_MAX_ATTEMPTS = 5

const MAX_FAILED_LOGIN_ATTEMPTS = 5
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000

const MOCK_ACCOUNTS: MockAccountRecord[] = [
  {
    id: 'mock-member-001',
    memberCode: 'M000123',
    fullName: 'Nguyễn Minh Khôi',
    phone: '0912345678',
    email: 'khoi.nguyen@example.com',
    password: 'Matkhau2026',
    role: USER_ROLE.Member,
    status: 'Active',
  },
  {
    id: 'mock-coach-001',
    fullName: 'Trần Đức Anh',
    phone: '0988888888',
    email: 'anh.tran@kinetra.vn',
    password: 'Tamthoi2026',
    role: USER_ROLE.Coach,
    status: 'Active',
    mustChangePassword: true,
  },
  {
    id: 'mock-member-locked',
    memberCode: 'M000199',
    fullName: 'Trần Quốc Bảo',
    phone: '0976112940',
    password: 'Matkhau2026',
    role: USER_ROLE.Member,
    status: 'Locked',
  },
  {
    id: 'mock-member-unactivated',
    memberCode: 'M000245',
    fullName: 'Lê Thảo Vy',
    phone: '0901234567',
    password: '',
    role: USER_ROLE.Member,
    status: 'Unactivated',
  },
]

const failedLoginAttempts = new Map<string, number>()
const tempLockedUntil = new Map<string, number>()
const otpStore = new Map<string, MockOtpRecord>()
const verifiedTokens = new Map<string, { phone: string; purpose: OtpPurpose }>()
let nextMemberSequence = 246

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function otpKey(phone: string, purpose: OtpPurpose): string {
  return `${purpose}:${phone}`
}

function toSession(account: MockAccountRecord): LoginResponse {
  return {
    accessToken: `mock-jwt-${account.id}-${Date.now()}`,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    mustChangePassword: Boolean(account.mustChangePassword),
    user: {
      id: account.id,
      memberCode: account.memberCode,
      fullName: account.fullName,
      phone: account.phone,
      email: account.email,
      role: account.role,
      permissions: [],
    },
  }
}

/* --- UC03: Login --- */
export async function mockLoginApi(payload: LoginRequest): Promise<LoginResponse> {
  await wait(320)

  const lockedUntil = tempLockedUntil.get(payload.phone)
  if (lockedUntil && lockedUntil > Date.now()) {
    const remainingMinutes = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000))
    throw new ApiError({
      status: 429,
      code: 'TEMP_LOCKED',
      message: `Tài khoản tạm khóa đăng nhập, vui lòng thử lại sau ${remainingMinutes} phút.`,
      retryAfterMinutes: remainingMinutes,
    })
  }

  const account = MOCK_ACCOUNTS.find((item) => item.phone === payload.phone)

  if (account?.status === 'Unactivated') {
    throw new ApiError({
      status: 403,
      code: 'ACCOUNT_UNACTIVATED',
      message: 'Tài khoản chưa được kích hoạt.',
    })
  }

  if (!account || account.password !== payload.password) {
    const nextCount = (failedLoginAttempts.get(payload.phone) ?? 0) + 1
    if (nextCount >= MAX_FAILED_LOGIN_ATTEMPTS) {
      failedLoginAttempts.delete(payload.phone)
      tempLockedUntil.set(payload.phone, Date.now() + LOGIN_LOCKOUT_MS)
      throw new ApiError({
        status: 429,
        code: 'TEMP_LOCKED',
        message: 'Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau 15 phút.',
        retryAfterMinutes: 15,
      })
    }

    failedLoginAttempts.set(payload.phone, nextCount)
    throw new ApiError({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Số điện thoại hoặc mật khẩu không đúng.',
    })
  }

  if (account.status === 'Locked') {
    throw new ApiError({
      status: 403,
      code: 'ACCOUNT_LOCKED',
      message: 'Tài khoản đã bị khóa, vui lòng liên hệ trung tâm.',
    })
  }

  failedLoginAttempts.delete(payload.phone)
  tempLockedUntil.delete(payload.phone)

  return toSession(account)
}

/* --- UC04: Logout --- */
export async function mockLogoutApi(): Promise<void> {
  await wait(200)
}

/* --- UC01 / UC02 / UC05: Send OTP --- */
export async function mockSendOtpApi(payload: SendOtpRequest): Promise<SendOtpResponse> {
  await wait(320)

  const account = MOCK_ACCOUNTS.find((item) => item.phone === payload.phone)

  if (payload.purpose === OTP_PURPOSE.Register) {
    if (account?.status === 'Unactivated') {
      throw new ApiError({
        status: 409,
        code: 'PHONE_UNACTIVATED',
        message: 'Số điện thoại đã được trung tâm đăng ký. Vui lòng kích hoạt tài khoản.',
      })
    }
    if (account) {
      throw new ApiError({
        status: 409,
        code: 'PHONE_ALREADY_REGISTERED',
        message: 'Số điện thoại đã được đăng ký.',
      })
    }
  }

  if (payload.purpose === OTP_PURPOSE.Activate) {
    if (!account) {
      throw new ApiError({
        status: 404,
        code: 'PHONE_NOT_REGISTERED',
        message: 'Số điện thoại chưa được đăng ký.',
      })
    }
    if (account.status === 'Active') {
      throw new ApiError({
        status: 409,
        code: 'ACCOUNT_ALREADY_ACTIVE',
        message: 'Tài khoản đã được kích hoạt.',
      })
    }
    if (account.status === 'Locked') {
      throw new ApiError({
        status: 403,
        code: 'ACCOUNT_LOCKED',
        message: 'Tài khoản đã bị khóa, vui lòng liên hệ trung tâm.',
      })
    }
  }

  // UC05 R1: Forgot password never discloses whether the phone exists or is active
  const canActuallySend =
    payload.purpose === OTP_PURPOSE.ForgotPassword ? account?.status === 'Active' : true

  otpStore.set(otpKey(payload.phone, payload.purpose), {
    code: MOCK_OTP_CODE,
    expiresAt: Date.now() + OTP_EXPIRY_SECONDS * 1000,
    attemptsLeft: OTP_MAX_ATTEMPTS,
    canSend: canActuallySend,
  })

  return {
    expiresInSeconds: OTP_EXPIRY_SECONDS,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    maxAttempts: OTP_MAX_ATTEMPTS,
    devOtpHint: canActuallySend ? MOCK_OTP_CODE : undefined,
  }
}

/* --- UC01 / UC02 / UC05: Verify OTP --- */
export async function mockVerifyOtpApi(payload: VerifyOtpRequest): Promise<VerifyOtpResponse> {
  await wait(280)

  const key = otpKey(payload.phone, payload.purpose)
  const record = otpStore.get(key)

  if (!record || Date.now() > record.expiresAt) {
    throw new ApiError({
      status: 400,
      code: 'OTP_EXPIRED',
      message: 'Mã xác thực đã hết hạn. Vui lòng chọn gửi lại mã mới.',
    })
  }

  if (record.attemptsLeft <= 0) {
    throw new ApiError({
      status: 400,
      code: 'OTP_MAX_ATTEMPTS',
      message: 'Đã vượt quá 5 lần nhập sai OTP. Vui lòng yêu cầu gửi mã OTP mới.',
    })
  }

  if (!record.canSend || record.code !== payload.otp) {
    record.attemptsLeft -= 1
    if (record.attemptsLeft <= 0) {
      throw new ApiError({
        status: 400,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Đã vượt quá 5 lần nhập sai OTP. Vui lòng yêu cầu gửi mã OTP mới.',
      })
    }
    throw new ApiError({
      status: 400,
      code: 'OTP_INVALID',
      message: `Mã xác thực không đúng. Còn ${record.attemptsLeft} lần thử.`,
      retryAfterMinutes: record.attemptsLeft,
    })
  }

  otpStore.delete(key)
  const verificationToken = `mock-verify-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  verifiedTokens.set(verificationToken, { phone: payload.phone, purpose: payload.purpose })

  return { verificationToken }
}

/* --- UC01 Step 6: Complete Registration --- */
export async function mockCompleteRegisterApi(
  payload: RegisterCompleteRequest,
): Promise<LoginResponse> {
  await wait(350)

  const verified = verifiedTokens.get(payload.verificationToken)
  if (!verified || verified.phone !== payload.phone || verified.purpose !== OTP_PURPOSE.Register) {
    throw new ApiError({
      status: 400,
      code: 'INVALID_VERIFICATION_TOKEN',
      message: 'Phiên xác minh OTP không hợp lệ hoặc đã hết hạn. Vui lòng xác minh lại.',
    })
  }

  if (MOCK_ACCOUNTS.some((item) => item.phone === payload.phone)) {
    throw new ApiError({
      status: 409,
      code: 'PHONE_ALREADY_REGISTERED',
      message: 'Số điện thoại đã được đăng ký.',
    })
  }

  verifiedTokens.delete(payload.verificationToken)
  const memberCode = `M${String(nextMemberSequence++).padStart(6, '0')}`
  const newAccount: MockAccountRecord = {
    id: `mock-member-${Date.now()}`,
    memberCode,
    fullName: payload.fullName.trim(),
    phone: payload.phone,
    email: payload.email?.trim() || undefined,
    password: payload.password,
    role: USER_ROLE.Member,
    status: 'Active',
  }
  MOCK_ACCOUNTS.push(newAccount)

  return toSession(newAccount)
}

/* --- UC02 Step 6: Complete Activation --- */
export async function mockCompleteActivateApi(
  payload: ActivateCompleteRequest,
): Promise<LoginResponse> {
  await wait(350)

  const verified = verifiedTokens.get(payload.verificationToken)
  if (!verified || verified.phone !== payload.phone || verified.purpose !== OTP_PURPOSE.Activate) {
    throw new ApiError({
      status: 400,
      code: 'INVALID_VERIFICATION_TOKEN',
      message: 'Phiên xác minh OTP không hợp lệ hoặc đã hết hạn.',
    })
  }

  const account = MOCK_ACCOUNTS.find((item) => item.phone === payload.phone)
  if (!account || account.status !== 'Unactivated') {
    throw new ApiError({
      status: 400,
      code: 'ACCOUNT_ALREADY_ACTIVE',
      message: 'Tài khoản không ở trạng thái Chưa kích hoạt.',
    })
  }

  verifiedTokens.delete(payload.verificationToken)
  account.password = payload.password
  account.status = 'Active'

  return toSession(account)
}

/* --- UC05 Step 6: Reset Password --- */
export async function mockResetPasswordApi(payload: ResetPasswordRequest): Promise<void> {
  await wait(350)

  const verified = verifiedTokens.get(payload.verificationToken)
  if (
    !verified ||
    verified.phone !== payload.phone ||
    verified.purpose !== OTP_PURPOSE.ForgotPassword
  ) {
    throw new ApiError({
      status: 400,
      code: 'INVALID_VERIFICATION_TOKEN',
      message: 'Phiên xác minh OTP không hợp lệ hoặc đã hết hạn.',
    })
  }

  const account = MOCK_ACCOUNTS.find((item) => item.phone === payload.phone)
  if (!account || account.status !== 'Active') {
    throw new ApiError({
      status: 400,
      code: 'RESET_FAILED',
      message: 'Không thể đặt lại mật khẩu cho tài khoản này.',
    })
  }

  verifiedTokens.delete(payload.verificationToken)
  account.password = payload.newPassword
  account.mustChangePassword = false
}

/* --- UC06: Change Password --- */
export async function mockChangePasswordApi(payload: ChangePasswordRequest): Promise<void> {
  await wait(320)

  const currentSession = readStoredSession()
  if (!currentSession) {
    throw new ApiError({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    })
  }

  const account = MOCK_ACCOUNTS.find((item) => item.phone === currentSession.user.phone)
  if (!account) {
    throw new ApiError({
      status: 404,
      code: 'ACCOUNT_NOT_FOUND',
      message: 'Không tìm thấy tài khoản hiện tại.',
    })
  }

  if (account.password !== payload.currentPassword) {
    throw new ApiError({
      status: 400,
      code: 'INVALID_CURRENT_PASSWORD',
      message: 'Mật khẩu hiện tại không đúng.',
    })
  }

  if (payload.currentPassword === payload.newPassword) {
    throw new ApiError({
      status: 400,
      code: 'PASSWORD_UNCHANGED',
      message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
    })
  }

  account.password = payload.newPassword
  account.mustChangePassword = false
}
