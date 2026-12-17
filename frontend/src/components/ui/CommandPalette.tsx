import { useEffect, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { normalizeSearch } from '@/utils/normalizeSearch'
import { Command } from 'cmdk'
import { ArrowRight, KeyRound, LogOut, Search } from 'lucide-react'

export interface CommandPaletteItem {
  id: string
  label: string
  group: string
  active?: boolean
  onSelect: () => void
}

export interface CommandPaletteProps {
  portalLabel: string
  items: CommandPaletteItem[]
  onChangePassword?: () => void
  onLogout: () => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/**
 * Portal-wide Command Palette (⌘K / Ctrl+K) powered by `cmdk` + `@base-ui/react/dialog`.
 * Automatically lists every route & quick action permitted for the signed-in user.
 */
export function CommandPalette({
  portalLabel,
  items,
  onChangePassword,
  onLogout,
  open: controlledOpen,
  onOpenChange,
}: CommandPaletteProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = (next: boolean) => {
    setInternalOpen(next)
    onOpenChange?.(next)
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(!open)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  const grouped = new Map<string, CommandPaletteItem[]>()
  for (const item of items) {
    const list = grouped.get(item.group) ?? []
    list.push(item)
    grouped.set(item.group, list)
  }

  const runAndClose = (fn: () => void) => {
    setOpen(false)
    fn()
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="kinetra-dialog-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-[4px]" />
        <Dialog.Popup
          aria-label="Điều hướng nhanh"
          className="kinetra-dialog-popup fixed left-1/2 top-[18%] z-50 w-[calc(100%-2rem)] max-w-[560px] -translate-x-1/2 overflow-hidden rounded-[8px] border border-border-strong bg-[#111111] text-text-primary shadow-2xl outline-none"
        >
          <Dialog.Title className="sr-only">Tìm nhanh trong {portalLabel}</Dialog.Title>
          <Command filter={(value, query) => normalizeSearch(value).includes(normalizeSearch(query)) ? 1 : 0} label="Điều hướng nhanh" className="flex flex-col">
            <div className="flex items-center gap-3 border-b border-border-default px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-brand-orange" aria-hidden="true" />
              <Command.Input
                autoFocus
                placeholder={`Tìm nhanh chức năng trong ${portalLabel}...`}
                className="w-full bg-transparent font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:outline-none"
              />
              <kbd className="hidden shrink-0 rounded-[3px] border border-border-strong bg-bg-elevated px-1.5 py-0.5 font-sans text-[10px] font-semibold text-text-muted sm:inline-block">
                ESC
              </kbd>
            </div>

            <Command.List className="max-h-[340px] overflow-y-auto p-2">
              <Command.Empty className="py-8 text-center font-sans text-[13px] text-text-muted">
                Không tìm thấy mục phù hợp.
              </Command.Empty>

              {[...grouped.entries()].map(([groupName, groupItems]) => (
                <Command.Group
                  key={groupName}
                  heading={groupName}
                  className="mb-2 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:font-sans [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.48px] [&_[cmdk-group-heading]]:text-text-muted"
                >
                  {groupItems.map((item) => (
                    <Command.Item
                      key={item.id}
                      value={`${item.group} ${item.label} ${/lịch/i.test(item.label) ? 'thời khóa biểu lịch tập' : ''}`}
                      onSelect={() => runAndClose(item.onSelect)}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-[4px] px-3 py-2.5 font-sans text-[13px] font-medium text-text-secondary transition-colors data-[selected=true]:bg-bg-elevated data-[selected=true]:text-text-primary"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.active ? 'bg-brand-orange' : 'bg-border-strong'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-text-muted">
                        {item.active && (
                          <span className="rounded-[3px] bg-brand-orange/15 px-1.5 py-0.5 font-semibold text-brand-orange">
                            Đang mở
                          </span>
                        )}
                        <ArrowRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}

              <Command.Separator className="my-1.5 h-px bg-border-default" />

              <Command.Group
                heading="Tài khoản"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:font-sans [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.48px] [&_[cmdk-group-heading]]:text-text-muted"
              >
                {onChangePassword && (
                  <Command.Item
                    value="Đổi mật khẩu tài khoản"
                    onSelect={() => runAndClose(onChangePassword)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[4px] px-3 py-2.5 font-sans text-[13px] font-medium text-text-secondary transition-colors data-[selected=true]:bg-bg-elevated data-[selected=true]:text-text-primary"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                    <span>Đổi mật khẩu</span>
                  </Command.Item>
                )}
                <Command.Item
                  value="Đăng xuất thoát tài khoản"
                  onSelect={() => runAndClose(onLogout)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-[4px] px-3 py-2.5 font-sans text-[13px] font-medium text-status-danger transition-colors data-[selected=true]:bg-status-danger/10"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Đăng xuất</span>
                </Command.Item>
              </Command.Group>
            </Command.List>

            <div className="flex items-center justify-between border-t border-border-default bg-bg-sidebar px-4 py-2 font-sans text-[11px] text-text-muted">
              <span>↑↓ di chuyển · Enter để mở</span>
              <span className="font-semibold text-brand-orange">{portalLabel}</span>
            </div>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
