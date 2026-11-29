import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import { cx } from './cx'

type AlertVariant = 'error' | 'success' | 'info' | 'warning'

type AlertProps = {
  variant: AlertVariant
  title: string
  children?: ReactNode
  id?: string
  className?: string
}

const variants: Record<AlertVariant, { box: string; icon: string; title: string; Icon: LucideIcon }> = {
  error: { box: 'border-danger-line bg-danger-soft', icon: 'text-danger-solid', title: 'text-danger-fg', Icon: CircleAlert },
  success: { box: 'border-success-line bg-success-soft', icon: 'text-success-solid', title: 'text-success-fg', Icon: CircleCheck },
  info: { box: 'border-info-line bg-info-soft', icon: 'text-info-solid', title: 'text-info-fg', Icon: Info },
  warning: { box: 'border-warning-line bg-warning-soft', icon: 'text-warning-solid', title: 'text-warning-fg', Icon: TriangleAlert },
}

export function Alert({ variant, title, children, id, className = '' }: AlertProps) {
  const { box, icon, title: titleColor, Icon } = variants[variant]
  return (
    <div
      id={id}
      role={variant === 'error' ? 'alert' : 'status'}
      aria-atomic="true"
      className={cx('flex gap-3 rounded-2xl border p-4 text-sm motion-safe:animate-fade-in', box, className)}
    >
      <Icon aria-hidden="true" strokeWidth={2.25} className={cx('mt-0.5 size-5 shrink-0', icon)} />
      <div className="min-w-0 flex-1">
        <p className={cx('font-semibold leading-6', titleColor)}>{title}</p>
        {children && <div className="mt-0.5 leading-relaxed text-ink/80">{children}</div>}
      </div>
    </div>
  )
}
