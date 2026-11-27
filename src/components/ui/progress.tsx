import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Progress as ProgressPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

/**
 * Progress/Bar: 6 px (4 px `sm` for table rows) on the hairline colour, cyan fill — never the primary green, so it
 * does not read as a button. `error` stops the bar in place in red; `indeterminate` loops a streak ("Đang hoàn tất…").
 */
const progressVariants = cva('relative w-full overflow-hidden rounded-full bg-border', {
  variants: {
    size: {
      default: 'h-1.5',
      sm: 'h-1',
    },
  },
  defaultVariants: { size: 'default' },
})

type ProgressProps = Omit<React.ComponentProps<typeof ProgressPrimitive.Root>, 'value' | 'max'> &
  VariantProps<typeof progressVariants> & {
    /** 0–100; ignored when `indeterminate`. */
    value: number
    tone?: 'default' | 'error'
    indeterminate?: boolean
  }

function Progress({ className, size, value, tone = 'default', indeterminate = false, ...props }: ProgressProps) {
  const pct = Math.min(100, Math.max(0, value))

  return (
    <ProgressPrimitive.Root data-slot="progress" value={indeterminate ? null : pct} max={100} className={cn(progressVariants({ size }), className)} {...props}>
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          'h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none',
          tone === 'error' ? 'bg-destructive' : 'bg-cyan',
          indeterminate && 'w-2/5 animate-progress-indeterminate motion-reduce:animate-none',
        )}
        style={indeterminate ? undefined : { width: `${pct}%` }}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
