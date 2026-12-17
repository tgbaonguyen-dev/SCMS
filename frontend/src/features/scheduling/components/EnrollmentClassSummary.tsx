import { StatusDot } from '@/components/domain/StatusDot'
import type { BackendPublicClassDto } from '@/features/scheduling/api/schedulingApi'
import { formatWeekdays, shortTime } from '@/features/scheduling/utils/classSchedule'
import { formatVnd } from '@/utils/currency'
import { formatDateVn, formatDateTimeVn } from '@/utils/date'

export type EnrollmentClassOption = Pick<BackendPublicClassDto, 'id' | 'name' | 'price'> & Partial<BackendPublicClassDto>

/**
 * The class the receptionist is about to enroll into. Same-sport and timetable rules are only
 * known to the server, so `rejection` carries its answer; this card never predicts eligibility.
 */
export function EnrollmentClassSummary({ option, rejection }: { option: EnrollmentClassOption; rejection?: string }) {
  const full = option.seatsLeft !== undefined && option.seatsLeft <= 0
  const schedule = [
    option.daysOfWeek && option.startTime && option.endTime
      ? `${formatWeekdays(option.daysOfWeek)} · ${shortTime(option.startTime)}–${shortTime(option.endTime)}` : undefined,
    option.roomName,
    option.coachName && `HLV ${option.coachName}`,
    option.startDate && `Khai giảng ${formatDateVn(option.startDate)}`,
  ].filter(Boolean).join(' · ')

  return (
    <section aria-label="Lớp đã chọn"
      className="flex flex-wrap items-start justify-between gap-3 rounded border border-border-default bg-bg-elevated p-4">
      <div className="flex min-w-0 flex-col gap-1">
        {option.price > 0 && option.refundDeadline && <p className="text-sm">Hủy chậm nhất {formatDateTimeVn(option.refundDeadline)} được hoàn 100%. Sau mốc này không hoàn.</p>}
        {option.sportName && <p className="text-xs text-text-muted">{option.sportName} · {option.courseName}</p>}
        {schedule && <p className="text-sm text-text-secondary">{schedule}</p>}
        {rejection ? (
          <div role="alert"><StatusDot tone="danger" label={`Không thể đăng ký · ${rejection}`} /></div>
        ) : full ? (
          <StatusDot tone="danger" label="Lớp đã hết chỗ" />
        ) : option.seatsLeft !== undefined && (
          <StatusDot tone="success" label={`Còn ${option.seatsLeft}/${option.maxStudents} chỗ`} />
        )}
      </div>
      <p className="font-display text-2xl font-bold text-text-primary">
        {option.price === 0 ? 'Miễn phí' : formatVnd(option.price)}
      </p>
    </section>
  )
}
