import type { AriaAttributes } from 'react'
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { Check } from 'lucide-react'
import { cn } from '@/utils/cn'

export interface CheckboxChangeEvent {
  target: { checked: boolean; name?: string }
  currentTarget: { checked: boolean; name?: string }
}

export interface CheckboxProps extends AriaAttributes {
  id?: string
  name?: string
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  onChange?: (event: CheckboxChangeEvent) => void
  disabled?: boolean
  required?: boolean
  className?: string
  'data-testid'?: string
}

export function Checkbox({
  id,
  name,
  checked,
  defaultChecked,
  onCheckedChange,
  onChange,
  disabled = false,
  required = false,
  className,
  'data-testid': dataTestId,
  ...ariaProps
}: CheckboxProps) {
  const handleCheckedChange = (next: boolean) => {
    onCheckedChange?.(next)
    if (onChange) {
      const target = { checked: next, name }
      onChange({ target, currentTarget: target })
    }
  }

  return (
    <BaseCheckbox.Root
      id={id}
      name={name}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={handleCheckedChange}
      disabled={disabled}
      required={required}
      data-testid={dataTestId}
      {...ariaProps}
      className={cn(
        'inline-flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[5px]',
        'border border-white/[0.18] bg-[#111113] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]',
        'transition-all duration-150 hover:border-white/[0.32] hover:bg-[#18181c]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40',
        'data-[checked]:border-brand-orange data-[checked]:bg-brand-orange data-[checked]:text-black data-[checked]:shadow-[0_0_12px_rgba(255,122,0,0.35)]',
        'disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
    >
      <BaseCheckbox.Indicator className="flex items-center justify-center text-black transition-transform duration-150 data-[starting-style]:scale-75 data-[starting-style]:opacity-0">
        <Check className="size-3 stroke-[3]" aria-hidden="true" />
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  )
}
