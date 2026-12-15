import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { centerPolicySections } from '../centerPolicy'
import { useRefundCutoffHours } from '../hooks/useRefundCutoffHours'

export interface CenterPolicyModalProps {
  open: boolean
  onClose: () => void
}

/** Center rules and policies, opened from the public footer and from the places that ask for agreement. */
export function CenterPolicyModal({ open, onClose }: CenterPolicyModalProps) {
  // The live cutoff is read only for a Manager and only while the dialog is open.
  const cutoffHours = useRefundCutoffHours(open)
  if (!open) return null
  const sections = centerPolicySections(cutoffHours)
  return (
    <ManagementDialog title="Quy định và chính sách trung tâm" size="wide" onClose={onClose}>
      <div data-testid="center-policy-dialog" className="flex flex-col gap-5">
        <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">
          Năm nhóm quy định dưới đây áp dụng cho mọi học viên của Kinetra Sports Center. Các mốc thời gian và mức trần có ghi
          &quot;mặc định&quot; do trung tâm cấu hình và có thể khác giá trị mặc định.
        </p>
        {sections.map((section) => (
          <section key={section.id} aria-labelledby={`policy-${section.id}`} className="flex flex-col gap-2">
            <h3 id={`policy-${section.id}`} className="font-display text-[16px] font-bold text-text-primary">
              {section.title}
            </h3>
            <ul className="list-disc space-y-1.5 pl-5 font-sans text-[13px] leading-[1.6] text-text-secondary">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <div className="flex justify-end border-t border-white/[0.08] pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </ManagementDialog>
  )
}
