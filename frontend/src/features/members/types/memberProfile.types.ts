import type { Gender } from '@/features/auth/types/auth.types'

export type ParQAnswer = 'YES' | 'NO' | ''

export interface ParQQuestionDef {
  key: string
  question: string
}

/**
 * 9 PAR-Q+ Health Declaration questions (UC07), stored by position.
 * Questions 8 and 9 differ from FR-1.24 (pregnancy/postpartum, surgery in the last 6 months).
 * Do not reword or reorder them until the team decides how existing answers are treated.
 * Until then the declaration is read-only and is never part of an update.
 */
export const PAR_Q_QUESTIONS: readonly ParQQuestionDef[] = [
  {
    key: 'q1_heart_bp',
    question: '1. Bác sĩ từng cho biết bạn có bệnh tim mạch hoặc huyết áp cao chưa?',
  },
  {
    key: 'q2_chest_pain',
    question:
      '2. Bạn có cảm thấy đau tức ngực khi nghỉ ngơi, sinh hoạt hàng ngày hoặc khi vận động thể lực không?',
  },
  {
    key: 'q3_dizziness',
    question:
      '3. Bạn có từng mất thăng bằng do chóng mặt hoặc ngất xỉu trong vòng 12 tháng qua không?',
  },
  {
    key: 'q4_chronic',
    question:
      '4. Bạn có được chẩn đoán mắc bệnh lý mạn tính nào khác ngoài bệnh tim và huyết áp cao (VD: hen suyễn, tiểu đường) không?',
  },
  {
    key: 'q5_medication',
    question: '5. Bạn hiện có đang dùng thuốc kê đơn để điều trị bệnh lý mạn tính không?',
  },
  {
    key: 'q6_bone_joint',
    question:
      '6. Bạn có vấn đề về xương, khớp hoặc mô mềm (gối, lưng, vai, cổ chân) có thể nặng hơn khi tập luyện không?',
  },
  {
    key: 'q7_supervised_only',
    question:
      '7. Bác sĩ có từng khuyên bạn chỉ nên vận động thể lực khi có sự giám sát y tế không?',
  },
  {
    key: 'q8_recent_surgery',
    question: '8. Bạn có phẫu thuật hoặc chấn thương cấp tính trong vòng 6 tháng gần đây không?',
  },
  {
    key: 'q9_other_concern',
    question:
      '9. Bạn có bất kỳ lý do sức khỏe nào khác cần lưu ý trước khi tham gia tập luyện cường độ vừa đến cao không?',
  },
] as const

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
