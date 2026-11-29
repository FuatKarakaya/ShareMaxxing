import type { ReactNode } from 'react'
import { cx } from './cx'

type StatTileProps = {
  label: string
  value: ReactNode
  hint?: ReactNode
  /** Decorative icon (aria-hidden). */
  icon?: ReactNode
  tone?: 'default' | 'brand'
  className?: string
}

export function StatTile({ label, value, hint, icon, tone = 'default', className = '' }: StatTileProps) {
  const brand = tone === 'brand'
  return (
    <dl
      className={cx(
        'relative isolate min-w-0 overflow-hidden rounded-card border p-5',
        brand ? 'border-brand-900 bg-brand-hero text-white shadow-elev-2' : 'border-line bg-card text-ink shadow-elev-1',
        className,
      )}
    >
      <dt className={cx('flex items-start justify-between gap-3 text-sm font-medium leading-5', brand ? 'text-mint-100' : 'text-muted')}>
        <span className="min-w-0">{label}</span>
        {icon && (
          <span aria-hidden="true" className={cx('grid size-9 shrink-0 place-items-center rounded-xl [&>svg]:size-[1.125rem]', brand ? 'bg-white/10 text-mint' : 'bg-brand-soft text-brand-fg')}>
            {icon}
          </span>
        )}
      </dt>
      <dd className={cx('mt-2 text-[2rem] font-bold leading-none tracking-tight tabular-nums', brand ? 'text-mint' : 'text-ink')}>{value}</dd>
      {hint && <dd className={cx('mt-2 text-sm leading-5', brand ? 'text-white/80' : 'text-muted')}>{hint}</dd>}
    </dl>
  )
}
