import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { InlineBanner } from '@/components/feedback/InlineBanner'

export function ManagementDialog({ title, busy = false, onClose, children }: {
  title: string; busy?: boolean; onClose: () => void; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  return (
    <dialog ref={ref} aria-labelledby={label}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-auto rounded border border-border-strong bg-bg-surface p-5 text-text-primary backdrop:bg-black/75 sm:p-7">
      <header className="mb-5 flex items-start justify-between gap-3 border-b border-border-divider pb-3">
        <h2 id={label} className="font-display text-xl font-bold">{title}</h2>
        <Button variant="ghost" className="px-2 py-1" aria-label="Đóng hộp thoại" disabled={busy} onClick={onClose}>×</Button>
      </header>
      {children}
    </dialog>
  )
}

export function AccountActionDialog({ action, name, requireReason, onClose, onConfirm }: {
  action: string
  name: string
  requireReason?: boolean
  onClose: () => void
  onConfirm: (reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reasonError, setReasonError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const value = reason.trim()
    if (requireReason && (value.length < 5 || value.length > 500)) {
      setReasonError('Nhập lý do từ 5 đến 500 ký tự.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onConfirm(value)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thực hiện được thao tác.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ManagementDialog title={action} busy={busy} onClose={onClose}>
      <form onSubmit={(event) => { void submit(event) }} noValidate className="grid gap-4">
        <p className="text-text-secondary">Tài khoản <strong className="text-text-primary">{name}</strong></p>
        {requireReason && (
          <TextField label="Lý do" value={reason} required maxLength={500} error={reasonError}
            onChange={(event) => { setReason(event.target.value); setReasonError('') }} />
        )}
        {error && <InlineBanner variant="error" title="Thao tác chưa được lưu" description={error} />}
        <DialogActions busy={busy} onClose={onClose} label="Xác nhận" />
      </form>
    </ManagementDialog>
  )
}

export function DialogActions({ busy, label, onClose }: { busy: boolean; label: string; onClose: () => void }) {
  return (
    <div className="flex flex-wrap justify-end gap-2 border-t border-border-divider pt-4">
      <Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
      <Button type="submit" isLoading={busy}>{label}</Button>
    </div>
  )
}
