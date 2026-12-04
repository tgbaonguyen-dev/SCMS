import { GENDER, type Gender } from '@/features/auth/types/auth.types'
import {
  PAR_Q_QUESTIONS,
  PREGNANCY_QUESTION_INDEX,
  type MemberHealthDeclaration,
  type ParQQuestionDef,
} from '../types/memberProfile.types'

const pregnancyKey = PAR_Q_QUESTIONS[PREGNANCY_QUESTION_INDEX].key

export function visibleParQQuestions(gender: Gender): readonly ParQQuestionDef[] {
  return gender === GENDER.Female
    ? PAR_Q_QUESTIONS
    : PAR_Q_QUESTIONS.filter((question) => question.key !== pregnancyKey)
}

/** The nine API values by position: true = yes, false = no, null = unanswered or not applicable. */
export function toHealthAnswers(
  declaration: MemberHealthDeclaration,
  gender: Gender,
): (boolean | null)[] {
  return PAR_Q_QUESTIONS.map((question) => {
    if (question.key === pregnancyKey && gender !== GENDER.Female) return null
    const answer = declaration.answers[question.key]
    return answer === 'YES' ? true : answer === 'NO' ? false : null
  })
}

/**
 * True only when the member edited a visible answer or the note. The draft starts as the stored
 * declaration, so a gender change alone, or an edit that was reverted, is not a change.
 */
export function isHealthDeclarationChanged(
  draft: MemberHealthDeclaration,
  stored: MemberHealthDeclaration,
  gender: Gender,
): boolean {
  return (
    draft.healthNotes.trim() !== stored.healthNotes.trim() ||
    visibleParQQuestions(gender).some(
      (question) => (draft.answers[question.key] ?? '') !== (stored.answers[question.key] ?? ''),
    )
  )
}
