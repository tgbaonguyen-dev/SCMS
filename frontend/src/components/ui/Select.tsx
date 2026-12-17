import {
  Children,
  Fragment,
  isValidElement,
  useMemo,
  type AriaAttributes,
  type ReactElement,
  type ReactNode,
} from 'react'
import { Select as BaseSelect } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/utils/cn'

const EMPTY_VALUE_SENTINEL = '__KINETRA_EMPTY__'

export interface SelectOption {
  value: string | number
  label: string
  disabled?: boolean
}

interface ParsedOption {
  rawValue: string
  internalValue: string
  label: string
  disabled?: boolean
}

interface ParsedGroup {
  label: string | null
  options: ParsedOption[]
}

export interface SelectChangeEvent {
  target: { value: string; name?: string }
  currentTarget: { value: string; name?: string }
}

export interface SelectProps extends AriaAttributes {
  id?: string
  name?: string
  value?: string | number
  defaultValue?: string | number
  onValueChange?: (value: string) => void
  onChange?: (event: SelectChangeEvent) => void
  options?: readonly SelectOption[]
  children?: ReactNode
  placeholder?: string
  disabled?: boolean
  required?: boolean
  className?: string
  popupClassName?: string
  'data-testid'?: string
}

function encodeValue(val: string | number | undefined): string | undefined {
  if (val === undefined) return undefined
  const str = String(val)
  return str === '' ? EMPTY_VALUE_SENTINEL : str
}

function decodeValue(val: string | null): string {
  if (val === null || val === EMPTY_VALUE_SENTINEL) return ''
  return val
}

function extractText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children)
  }
  return ''
}

function parseChildren(children: ReactNode): ParsedGroup[] {
  const groups: ParsedGroup[] = []
  let currentUngrouped: ParsedOption[] = []

  const flushUngrouped = () => {
    if (currentUngrouped.length > 0) {
      groups.push({ label: null, options: currentUngrouped })
      currentUngrouped = []
    }
  }

  const visitOption = (
    el: ReactElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>,
    bucket: ParsedOption[],
  ) => {
    const label = extractText(el.props.children)
    const rawValue = el.props.value !== undefined ? String(el.props.value) : label
    bucket.push({
      rawValue,
      internalValue: rawValue === '' ? EMPTY_VALUE_SENTINEL : rawValue,
      label,
      disabled: el.props.disabled,
    })
  }

  const walk = (nodes: ReactNode) => {
    Children.forEach(nodes, (child) => {
      if (!isValidElement(child)) return

      if (child.type === Fragment) {
        walk((child.props as { children?: ReactNode }).children)
        return
      }

      if (child.type === 'option') {
        visitOption(
          child as ReactElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>,
          currentUngrouped,
        )
        return
      }

      if (child.type === 'optgroup') {
        flushUngrouped()
        const props = child.props as { label?: string; children?: ReactNode }
        const groupOptions: ParsedOption[] = []
        Children.forEach(props.children, (opt) => {
          if (isValidElement(opt) && opt.type === 'option') {
            visitOption(
              opt as ReactElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>,
              groupOptions,
            )
          }
        })
        if (groupOptions.length > 0) {
          groups.push({ label: props.label ?? '', options: groupOptions })
        }
      }
    })
  }

  walk(children)
  flushUngrouped()
  return groups
}

export function Select({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  onChange,
  options,
  children,
  placeholder,
  disabled = false,
  required = false,
  className,
  popupClassName,
  'data-testid': dataTestId,
  ...ariaProps
}: SelectProps) {
  const groups = useMemo<ParsedGroup[]>(() => {
    if (options) {
      return [
        {
          label: null,
          options: options.map((opt) => {
            const rawValue = String(opt.value)
            return {
              rawValue,
              internalValue: rawValue === '' ? EMPTY_VALUE_SENTINEL : rawValue,
              label: opt.label,
              disabled: opt.disabled,
            }
          }),
        },
      ]
    }
    return parseChildren(children)
  }, [options, children])

  const allOptions = useMemo(
    () => groups.flatMap((group) => group.options),
    [groups],
  )

  const itemsMap = useMemo(
    () =>
      allOptions.map((opt) => ({
        value: opt.internalValue,
        label: opt.label,
      })),
    [allOptions],
  )

  const internalValue = value !== undefined ? encodeValue(value) : undefined
  const internalDefaultValue =
    value === undefined && defaultValue !== undefined ? encodeValue(defaultValue) : undefined

  const selectedOption = useMemo(() => {
    if (internalValue === undefined) return undefined
    return allOptions.find((opt) => opt.internalValue === internalValue)
  }, [allOptions, internalValue])

  const handleValueChange = (nextInternal: string | null) => {
    const decoded = decodeValue(nextInternal)
    onValueChange?.(decoded)
    if (onChange) {
      const target = { value: decoded, name }
      onChange({ target, currentTarget: target })
    }
  }

  return (
    <BaseSelect.Root
      value={internalValue}
      defaultValue={internalDefaultValue}
      onValueChange={handleValueChange}
      items={itemsMap}
      disabled={disabled}
      required={required}
      name={name}
      modal={false}
    >
      <BaseSelect.Trigger
        id={id}
        data-testid={dataTestId}
        {...ariaProps}
        className={cn(
          'min-h-10 min-w-0 max-w-full px-3 py-2 text-sm',
          className,
          'group inline-flex cursor-pointer items-center justify-between gap-2.5 rounded-[7px] border border-white/[0.1] bg-[#111113] text-left font-sans text-text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-white/[0.2] hover:bg-[#161619] focus:border-brand-orange/80 focus:outline-none focus-visible:border-brand-orange/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/20 data-[popup-open]:border-brand-orange/75 data-[popup-open]:bg-[#161619] data-[popup-open]:ring-2 data-[popup-open]:ring-brand-orange/15 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-status-danger',
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          {selectedOption ? (
            selectedOption.label
          ) : (
            <BaseSelect.Value
              className="block truncate data-[placeholder]:text-text-muted"
              placeholder={placeholder ?? allOptions[0]?.label ?? ''}
            />
          )}
        </span>
        <BaseSelect.Icon className="flex shrink-0 items-center text-text-muted transition-transform duration-200 group-hover:text-text-secondary group-data-[popup-open]:rotate-180 group-data-[popup-open]:text-brand-orange">
          <ChevronDown className="size-4" aria-hidden="true" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>

      <BaseSelect.Portal>
        <BaseSelect.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          alignItemWithTrigger={false}
          collisionPadding={12}
          className="z-[95] outline-none"
        >
          <BaseSelect.Popup
            className={cn(
              'min-w-[var(--anchor-width)] max-w-[min(420px,calc(100vw-24px))] origin-[var(--transform-origin)] overflow-hidden rounded-[10px] border border-white/[0.12] bg-[#121215]/95 p-1.5 text-text-primary shadow-[0_20px_50px_-12px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl outline-none transition-[opacity,transform] duration-150 ease-out data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0',
              popupClassName,
            )}
          >
            <BaseSelect.List className="flex max-h-[280px] flex-col gap-0.5 overflow-y-auto">
              {groups.map((group, groupIndex) =>
                group.label !== null ? (
                  <BaseSelect.Group key={`${group.label}-${groupIndex}`} className="flex flex-col gap-0.5">
                    <BaseSelect.GroupLabel className="select-none px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-text-muted">
                      {group.label}
                    </BaseSelect.GroupLabel>
                    {group.options.map((opt) => (
                      <SelectOptionRow key={opt.internalValue} option={opt} />
                    ))}
                  </BaseSelect.Group>
                ) : (
                  <Fragment key={`ungrouped-${groupIndex}`}>
                    {group.options.map((opt) => (
                      <SelectOptionRow key={opt.internalValue} option={opt} />
                    ))}
                  </Fragment>
                ),
              )}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  )
}

function SelectOptionRow({ option }: { option: ParsedOption }) {
  return (
    <BaseSelect.Item
      value={option.internalValue}
      disabled={option.disabled}
      className="group/item flex cursor-pointer select-none items-center justify-between gap-3 rounded-[6px] px-2.5 py-2 text-[13px] leading-snug text-text-secondary outline-none transition-colors duration-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-text-primary data-[selected]:bg-brand-orange/[0.12] data-[selected]:font-medium data-[selected]:text-brand-orange data-[disabled]:pointer-events-none data-[disabled]:opacity-40"
    >
      <BaseSelect.ItemText className="min-w-0 truncate">{option.label}</BaseSelect.ItemText>
      <BaseSelect.ItemIndicator className="flex shrink-0 items-center text-brand-orange">
        <Check className="size-3.5 stroke-[2.5]" aria-hidden="true" />
      </BaseSelect.ItemIndicator>
    </BaseSelect.Item>
  )
}
