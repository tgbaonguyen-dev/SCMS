import NumberFlow, { NumberFlowGroup } from '@number-flow/react'
import { cn } from '@/utils/cn'

export interface AnimatedNumberProps {
  value: number
  suffix?: string
  prefix?: string
  decimals?: number
  className?: string
}

/**
 * Smooth rolling numeric transition powered by `@number-flow/react` (tabular-nums, vi-VN grouping).
 */
export function AnimatedNumber({
  value,
  suffix,
  prefix,
  decimals = 0,
  className,
}: AnimatedNumberProps) {
  return (
    <NumberFlow
      value={value}
      locales="vi-VN"
      prefix={prefix}
      suffix={suffix}
      format={{
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }}
      className={cn('tabular-nums', className)}
    />
  )
}

export function AnimatedVnd({
  value,
  className,
}: {
  value: number
  className?: string
}) {
  return (
    <NumberFlow
      value={value}
      locales="vi-VN"
      suffix=" ₫"
      format={{ maximumFractionDigits: 0 }}
      className={cn('tabular-nums', className)}
    />
  )
}

/**
 * Silky vertical digit-rolling MM:SS countdown clock for VietQR 15-minute payment window.
 */
export function CountdownFlow({
  secondsLeft,
  className,
}: {
  secondsLeft: number
  className?: string
}) {
  const safe = Math.max(0, Math.floor(secondsLeft))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60

  return (
    <NumberFlowGroup>
      <span className={cn('inline-flex items-baseline tabular-nums', className)}>
        <NumberFlow
          value={minutes}
          trend={-1}
          format={{ minimumIntegerDigits: 2 }}
        />
        <NumberFlow
          prefix=":"
          value={seconds}
          trend={-1}
          digits={{ 1: { max: 5 } }}
          format={{ minimumIntegerDigits: 2 }}
        />
      </span>
    </NumberFlowGroup>
  )
}
