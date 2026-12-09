import type { AriaAttributes } from 'react'
import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { cn } from '@/utils/cn'

export interface SwitchProps extends AriaAttributes {
  id?: string
  name?: string
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  required?: boolean
  className?: string
  'data-testid'?: string
}

export function Switch({
  id,
  name,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled = false,
  required = false,
  className,
  'data-testid': dataTestId,
  ...ariaProps
}: SwitchProps) {
  return (
    <BaseSwitch.Root
      id={id}
      name={name}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      required={required}
      data-testid={dataTestId}
      {...ariaProps}
      className={cn(
        'group relative inline-flex h-[22px] w-[40px] shrink-0 cursor-pointer items-center rounded-full p-[2px]',
        'bg-white/[0.09] ring-1 ring-inset ring-white/[0.12] transition-all duration-200',
        'hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/50',
        'data-[checked]:bg-brand-orange data-[checked]:ring-brand-orange/40 data-[checked]:shadow-[0_0_16px_rgba(255,122,0,0.35)]',
        'disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
    >
      <BaseSwitch.Thumb
        className={cn(
          'pointer-events-none block size-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.5)]',
          'transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
          'data-[checked]:translate-x-[18px]',
        )}
      />
    </BaseSwitch.Root>
  )
}
