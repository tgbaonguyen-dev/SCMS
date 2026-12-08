import type { Gender } from '@/features/auth/types/auth.types'

export type ParQAnswer = 'YES' | 'NO' | ''

export interface ParQQuestionDef {
  key: string
  question: string
}

/**
 * The nine fixed PAR-Q+ questions of FR-1.24 (UC07). The API stores answers by position,
 * so the order must not change.
 */
export const PAR_Q_QUESTIONS: readonly ParQQuestionDef[] = [
  {
    key: 'q1_heart_bp',
    question: 'Bạn có bệnh tim hoặc huyết áp cao không?',
  },
  {
    key: 'q2_chest_pain',
    question:
      'Bạn có cảm thấy đau tức ngực khi nghỉ ngơi, sinh hoạt hàng ngày hoặc khi vận động thể lực không?',
  },
  {
    key: 'q3_dizziness',
    question:
      'Bạn có từng mất thăng bằng do chóng mặt hoặc ngất xỉu trong vòng 12 tháng qua không?',
  },
  {
    key: 'q4_chronic',
    question: 'Bạn có bệnh mạn tính nào khác (hen suyễn, tiểu đường…) không?',
  },
  {
    key: 'q5_medication',
    question: 'Bạn có đang dùng thuốc điều trị bệnh mạn tính không?',
  },
  {
    key: 'q6_bone_joint',
    question: 'Bạn có vấn đề về xương, khớp, cột sống không?',
  },
  {
    key: 'q7_supervised_only',
    question:
      'Bác sĩ có từng khuyên bạn chỉ nên vận động thể lực khi có sự giám sát y tế không?',
  },
  {
    key: 'q8_pregnancy',
    question: 'Bạn có đang mang thai hoặc mới sinh không?',
  },
  {
    key: 'q9_surgery',
    question: 'Bạn có phẫu thuật trong 6 tháng gần đây không?',
  },
] as const

/** FR-1.24 question 8 applies to female members only; others send null at this position. */
export const PREGNANCY_QUESTION_INDEX = 7

export interface MemberHealthDeclaration {
  answers: Record<string, ParQAnswer>
  healthNotes: string
}

export interface MemberProfile {
  memberCode: string
  email: string
  fullName: string
  dateOfBirth: string
  gender: Gender
  phone: string
  avatarUrl?: string
  trainingGoal: string
  injuryNotes: string
  emergencyContactName: string
  emergencyContactPhone: string
  aiConsent: boolean
  healthDeclaration: MemberHealthDeclaration
  hasHealthFlag: boolean
  healthDeclaredAt?: string
}

export interface UpdateMemberProfilePayload {
  fullName: string
  dateOfBirth: string
  gender: Gender
  phone?: string
  avatarUrl?: string
  trainingGoal?: string
  injuryNotes?: string
  emergencyContactName?: string
  emergencyContactPhone?: string
  aiConsent: boolean
  /** Only set when the member changed the declaration; the server keeps the stored one otherwise. */
  healthDeclaration?: MemberHealthDeclaration
}

export interface ChangeEmailSendOtpPayload {
  currentPassword: string
  newEmail: string
}

export interface ChangeEmailSendOtpResponse {
  expiresInSeconds: number
  resendCooldownSeconds: number
  maxAttempts: number
  devOtpHint?: string
}

export interface ChangeEmailConfirmPayload {
  newEmail: string
  otpCode: string
}
