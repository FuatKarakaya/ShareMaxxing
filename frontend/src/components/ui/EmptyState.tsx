import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

type EmptyStateProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  /** Decorative icon, e.g. a lucide-react icon. Rendered aria-hidden. */
  icon?: ReactNode
  title: string
  description?: ReactNode
  /** Buttons or links shown under the description. */
  action?: ReactNode
  /** Element for the title. Default `p` so the page heading outline is untouched. */
  titleAs?: 'p' | 'h2' | 'h3'
}

export function EmptyState({ icon, title, description, action, titleAs = 'p', role = 'status', className = '', ...props }: EmptyStateProps) {
  const Title = titleAs
  return (
    <div
      role={role}
      {...props}
      className={cx(
        'relative isolate flex flex-col items-center overflow-hidden rounded-card border border-dashed border-line-strong/50 bg-card px-6 py-12 text-center sm:px-10',
        className,
      )}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 bg-mint-glow opacity-70 dark:opacity-20" />
      {icon && (
        <span aria-hidden="true" className="mb-5 grid size-14 place-items-center rounded-2xl bg-brand-800 text-mint shadow-elev-2 ring-4 ring-brand-soft [&>svg]:size-6">
          {icon}
        </span>
      )}
      <Title className="text-title-sm text-ink">{title}</Title>
      {description && <div className="mt-2 max-w-md text-sm leading-relaxed text-muted">{description}</div>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  )
}
