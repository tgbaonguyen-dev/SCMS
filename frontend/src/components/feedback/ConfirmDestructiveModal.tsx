import { Button } from '@/components/ui/Button'

export interface ConfirmDestructiveModalProps {
  open: boolean
  eyebrow?: string
  title: string
  description: string
  warningNote?: string
  confirmLabel: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Shared State Pattern: 06 · DESTRUCTIVE MODAL (NFR-11) | Figma: 78:4
 */
export function ConfirmDestructiveModal({
  open,
  eyebrow = 'XÁC NHẬN HÀNH ĐỘNG KHÔNG THỂ HOÀN TÁC',
  title,
  description,
  warningNote,
  confirmLabel,
  cancelLabel = 'QUAY LẠI',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDestructiveModalProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="destructive-modal-title"
    >
      <div className="flex w-full max-w-[480px] flex-col gap-[16px] rounded-[4px] border border-border-strong bg-[#121212] p-[28px] shadow-2xl">
        <div className="flex flex-col gap-[6px]">
          <p
            className={`font-sans text-[12px] font-semibold tracking-[0.48px] uppercase ${
              tone === 'primary' ? 'text-brand-orange' : 'text-status-danger'
            }`}
          >
            {eyebrow}
          </p>
          <h2
            id="destructive-modal-title"
            className="font-display text-[22px] font-bold uppercase leading-[1.25] text-text-primary"
          >
            {title}
          </h2>
        </div>

        <p className="font-sans text-[14px] leading-[1.6] text-text-secondary">{description}</p>

        {warningNote ? (
          <div className="rounded-[4px] border border-[rgba(240,71,71,0.35)] bg-[rgba(240,71,71,0.1)] p-[14px]">
            <p className="font-sans text-[13px] font-medium leading-[1.5] text-[#fca5a5]">
              {warningNote}
            </p>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-[10px] pt-[6px]">
          <Button type="button" variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          {tone === 'primary' ? (
            <Button type="button" variant="primary" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          ) : (
            <button
              type="button"
              onClick={onConfirm}
              className="inline-flex h-[44px] items-center justify-center rounded-[3px] bg-status-danger px-[20px] font-sans text-[12px] font-semibold tracking-[0.36px] text-white uppercase transition-opacity hover:opacity-90"
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
