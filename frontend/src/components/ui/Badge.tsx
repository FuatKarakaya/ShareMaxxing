import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info'

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone
  variant?: 'soft' | 'solid'
  /** Small status dot before the label. */
  dot?: boolean
  /** Decorative icon (rendered aria-hidden). */
  icon?: ReactNode
}

const soft: Record<BadgeTone, string> = {
  neutral: 'bg-subtle text-ink ring-line',
  brand: 'bg-brand-soft text-brand-fg ring-brand-line',
  success: 'bg-success-soft text-success-fg ring-success-line',
  warning: 'bg-warning-soft text-warning-fg ring-warning-line',
  danger: 'bg-danger-soft text-danger-fg ring-danger-line',
  info: 'bg-info-soft text-info-fg ring-info-line',
}

const solid: Record<BadgeTone, string> = {
  neutral: 'bg-ink text-card ring-ink',
  brand: 'bg-brand-800 text-mint ring-brand-800 dark:bg-mint dark:text-brand-900 dark:ring-mint',
  success: 'bg-success-700 text-white ring-success-700',
  warning: 'bg-warning-400 text-warning-950 ring-warning-400',
  danger: 'bg-danger-600 text-white ring-danger-600',
  info: 'bg-info-600 text-white ring-info-600',
}

const dots: Record<BadgeTone, string> = {
  neutral: 'bg-muted',
  brand: 'bg-brand-solid',
  success: 'bg-success-solid',
  warning: 'bg-warning-solid',
  danger: 'bg-danger-solid',
  info: 'bg-info-solid',
}

export function Badge({ tone = 'neutral', variant = 'soft', dot = false, icon, className = '', children, ...props }: BadgeProps) {
  const isSolid = variant === 'solid'
  return (
    <span
      {...props}
      className={cx(
        'inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5 ring-1 ring-inset',
        isSolid ? solid[tone] : soft[tone],
        className,
      )}
    >
      {dot && <span aria-hidden="true" className={cx('size-1.5 shrink-0 rounded-full', isSolid ? 'bg-current' : dots[tone])} />}
      {icon && <span aria-hidden="true" className="-ml-0.5 inline-flex shrink-0 [&>svg]:size-3.5">{icon}</span>}
      {children}
    </span>
  )
}
