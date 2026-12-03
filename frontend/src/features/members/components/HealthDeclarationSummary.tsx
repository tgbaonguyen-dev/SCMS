import { InlineBanner } from '@/components/feedback/InlineBanner'
import {
  PAR_Q_QUESTIONS,
  type MemberHealthDeclaration,
  type ParQAnswer,
} from '../types/memberProfile.types'

/** Positions 8 and 9: their wording conflicts with FR-1.24, so answers are shown without it. */
const DISPUTED_FROM_INDEX = 7

const ANSWER_LABELS: Record<ParQAnswer, string> = {
  YES: 'Có',
  NO: 'Không',
  '': 'Chưa khai báo',
}

/**
 * Read-only PAR-Q+ summary (FR-1.24). The profile PUT replaces all nine answers at once, so
 * editing stays off until the team settles questions 8 and 9. Nothing here is ever sent back.
 */
export function HealthDeclarationSummary({
  declaration,
  hasHealthFlag,
}: {
  declaration: MemberHealthDeclaration
  hasHealthFlag: boolean
}) {
  const hasStoredAnswers = PAR_Q_QUESTIONS.some((q) => declaration.answers[q.key])

  return (
    <section
      aria-labelledby="health-declaration-title"
      className="flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px]"
    >
      <h3
        id="health-declaration-title"
        className="font-display text-[20px] font-bold uppercase text-text-primary"
      >
        KHAI BÁO SỨC KHỎE (PAR-Q+)
      </h3>

      <InlineBanner
        variant="info"
        title="Tạm thời chưa chỉnh sửa được khai báo sức khỏe"
        description="Bộ câu hỏi đang được rà soát. Lưu hồ sơ cá nhân không làm thay đổi khai báo đã lưu. Nếu tình trạng sức khỏe của bạn thay đổi, hãy báo trực tiếp cho Huấn luyện viên phụ trách."
      />

      {hasHealthFlag ? (
        <InlineBanner
          variant="warning"
          title="Khuyến nghị tham khảo ý kiến bác sĩ (FR-1.24)"
          description="Khai báo đã lưu có ít nhất một câu trả lời 'Có'. Bạn vẫn đăng ký lớp bình thường, nhưng nên hỏi ý kiến bác sĩ trước khi tập nặng."
        />
      ) : null}

      {hasStoredAnswers ? (
        <>
          <p className="font-sans text-[12px] text-text-muted">
            Dữ liệu đã lưu trước đây có thể ghi "Không" cho cả câu bạn từng bỏ trống.
          </p>
          <dl className="flex flex-col divide-y divide-border-divider">
            {PAR_Q_QUESTIONS.map((item, index) => (
              <div
                key={item.key}
                className="flex items-start justify-between gap-4 py-3 font-sans text-[13px] leading-[1.55]"
              >
                <dt className="text-text-secondary">
                  {index < DISPUTED_FROM_INDEX
                    ? item.question
                    : `${index + 1}. Nội dung câu hỏi đang chờ thống nhất`}
                </dt>
                <dd className="shrink-0 font-semibold text-text-primary">
                  {ANSWER_LABELS[declaration.answers[item.key] ?? '']}
                </dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="font-sans text-[13px] text-text-secondary">Chưa có khai báo nào được lưu.</p>
      )}

      {declaration.healthNotes ? (
        <p className="font-sans text-[13px] leading-[1.55] text-text-secondary">
          Ghi chú sức khỏe đã lưu:{' '}
          <span className="whitespace-pre-wrap text-text-primary">{declaration.healthNotes}</span>
        </p>
      ) : null}
    </section>
  )
}
