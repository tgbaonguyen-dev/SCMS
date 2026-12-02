import { useState } from 'react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'

export function TemporaryPasswordDialog({ password, onClose }: { password: string; onClose: () => void }) {
  const [copyMessage, setCopyMessage] = useState('')

  async function copy() {
    try {
      await navigator.clipboard.writeText(password)
      setCopyMessage('Đã sao chép.')
    } catch {
      setCopyMessage('Không sao chép tự động được. Hãy chọn và sao chép mật khẩu.')
    }
  }

  return (
    <ManagementDialog title="Mật khẩu tạm" onClose={onClose}>
      <div className="grid gap-4">
        <p className="text-text-secondary">Mật khẩu này sẽ không hiển thị lại. Nhân sự phải đổi mật khẩu khi đăng nhập lần đầu.</p>
        <output aria-label="Mật khẩu tạm" className="select-all break-all rounded border border-border-strong bg-bg-canvas p-3 font-mono">{password}</output>
        {copyMessage && <p role="status" className="text-sm">{copyMessage}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Xong</Button>
          <Button onClick={() => { void copy() }}>Sao chép</Button>
        </div>
      </div>
    </ManagementDialog>
  )
}
