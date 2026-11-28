import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { useCountUp } from './use-count-up'

type CountUpProps = Omit<ComponentProps<'span'>, 'children'> & {
  value: number
  /** The page's own formatter (formatVnd, formatNumber, …). */
  format?: (value: number) => string
  /** Count up from this on mount (e.g. 0 for a just-paid amount); otherwise the first value shows as is. */
  from?: number
}

export function CountUp({ value, format = String, from, className, ...props }: CountUpProps) {
  const shown = useCountUp(value, from)

  return (
    <span className={cn('tabular-nums', className)} {...props}>
      {format(shown)}
    </span>
  )
}
