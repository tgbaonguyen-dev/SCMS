import { Button } from '@/components/ui/Button'
import type { TrainingLink } from '@/features/scheduling/hooks/useTrainingLinks'

/**
 * Entry points to the Coach training screens for one class. Those screens keep their own
 * permission guard and show the Manager Coach plans, notes and messages read-only.
 */
export function ClassTrainingLinks({ classId, links, onNavigate }: {
  classId: number
  links: TrainingLink[]
  onNavigate: (path: string) => void
}) {
  return (
    <section aria-label="Đào tạo của lớp" className="flex flex-col gap-4 rounded border border-border-default bg-bg-surface p-5">
      <p className="text-sm text-text-secondary">
        Xem kế hoạch tập, nhận xét và tin nhắn của Huấn luyện viên cho lớp này. Quản lý chỉ xem, không sửa các nội dung đó.
      </p>
      <ul className="flex flex-col divide-y divide-border-default">
        {links.map((link) => (
          <li key={link.path} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary">{link.title}</p>
              <p className="text-xs text-text-muted">{link.description}</p>
            </div>
            <Button variant="secondary" aria-label={`Xem ${link.title.toLowerCase()}`}
              onClick={() => onNavigate(`${link.path}?classId=${classId}`)}>
              Xem
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
