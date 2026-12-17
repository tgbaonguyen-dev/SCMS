import { Dialog } from '@base-ui/react/dialog'
import { AlertTriangle } from 'lucide-react'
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
  /** A request is in flight: the dialog cannot be closed or confirmed again until it ends. */
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Shared State Pattern: 06 · DESTRUCTIVE MODAL (NFR-11) powered by @base-ui/react/dialog.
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
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDestructiveModalProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) onCancel()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="kinetra-dialog-backdrop fixed inset-0 z-50 bg-[#05060a]/72 backdrop-blur-[10px]" />
        <Dialog.Popup className="kinetra-dialog-popup fixed left-1/2 top-1/2 z-50 flex w-[calc(100%-2rem)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[12px] border border-white/[0.13] bg-[#14161d] shadow-[0_32px_90px_-16px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.1)] outline-none">
          <div className="flex flex-col gap-[16px] bg-gradient-to-b from-[#1a1d27] to-[#12141b] p-[28px]">
            <div className="flex flex-col gap-[6px]">
              <p
                className={`inline-flex items-center gap-1.5 font-sans text-[12px] font-semibold tracking-[0.48px] uppercase ${
                  tone === 'primary' ? 'text-brand-orange' : 'text-status-danger'
                }`}
              >
                {tone !== 'primary' && (
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{eyebrow}</span>
              </p>
              <Dialog.Title className="font-display text-[22px] font-bold uppercase leading-[1.25] text-text-primary">
                {title}
              </Dialog.Title>
            </div>

            <Dialog.Description className="font-sans text-[14px] leading-[1.6] text-text-secondary">
              {description}
            </Dialog.Description>

            {warningNote ? (
              <div className="rounded-[6px] border border-[rgba(240,71,71,0.35)] bg-[rgba(240,71,71,0.1)] p-[14px]">
                <p className="font-sans text-[13px] font-medium leading-[1.5] text-[#fca5a5]">
                  {warningNote}
                </p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-[10px] border-t border-white/[0.08] pt-[16px]">
              <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
                {cancelLabel}
              </Button>
              {tone === 'primary' ? (
                <Button type="button" variant="primary" disabled={busy} onClick={onConfirm}>
                  {confirmLabel}
                </Button>
              ) : (
                <button
                  type="button"
                  data-testid="confirm-destructive"
                  onClick={onConfirm}
                  disabled={busy}
                  aria-busy={busy}
                  className="inline-flex h-[44px] cursor-pointer items-center justify-center rounded-[3px] bg-status-danger px-[20px] font-sans text-[12px] font-semibold tracking-[0.36px] text-white uppercase transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {confirmLabel}
                </button>
              )}
            </div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
