import type { HTMLAttributes } from 'react'
import { cx } from './cx'

type SkeletonShape = 'block' | 'text' | 'circle'

type SkeletonProps = HTMLAttributes<HTMLDivElement> & { shape?: SkeletonShape }

const shapes: Record<SkeletonShape, string> = {
  block: 'rounded-xl',
  text: 'h-3.5 rounded-full',
  circle: 'aspect-square rounded-full',
}

/**
 * Decorative shimmer placeholder (always aria-hidden). Keep a role="status"
 * "Yükleniyor…" text alongside it — `sr-only` is fine.
 */
export function Skeleton({ shape = 'block', className = '', ...props }: SkeletonProps) {
  return <div aria-hidden="true" {...props} className={cx('skeleton', shapes[shape], className)} />
}

const lineWidths = ['w-full', 'w-11/12', 'w-4/5', 'w-5/6'] as const

export function SkeletonText({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cx('space-y-2.5', className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} shape="text" className={index === lines - 1 && lines > 1 ? 'w-3/5' : lineWidths[index % lineWidths.length]} />
      ))}
    </div>
  )
}
