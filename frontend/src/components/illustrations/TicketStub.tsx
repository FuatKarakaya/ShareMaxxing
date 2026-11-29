import type { ReactNode } from 'react'
import { cx } from '../ui/cx'

type TicketStubProps = {
  eyebrow: string
  /** Small mono text top-right, e.g. a city code. */
  meta?: string
  /** Hazard stripe across the top ("under construction"). */
  striped?: boolean
  className?: string
  children: ReactNode
}

/**
 * Decorative mint boarding pass that floats gently. Always aria-hidden.
 * The perforation notches are clipped circles in brand-800, so place it on the teal hero.
 */
export function TicketStub({ eyebrow, meta, striped = false, className, children }: TicketStubProps) {
  return (
    <div aria-hidden="true" className={cx('rotate-[-8deg]', className)}>
      <div className="motion-safe:animate-float">
        <div className="w-52 overflow-hidden rounded-2xl bg-mint text-brand-900 shadow-elev-3">
          {striped && <div className="h-3 bg-[repeating-linear-gradient(-45deg,#103b38_0_7px,transparent_7px_14px)] opacity-80" />}
          <div className="px-5 pb-4 pt-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[0.6875rem] font-bold tracking-[0.2em]">{eyebrow}</p>
              {meta && <span className="font-mono text-[0.6875rem] font-semibold text-brand-700">{meta}</span>}
            </div>
            <p className="mt-1.5 font-display text-4xl font-extrabold tracking-tight">İTÜ ↗</p>
            <div className="relative -mx-5 my-3.5 border-t-2 border-dashed border-brand-900/25">
              <span className="absolute -left-2.5 -top-[0.6875rem] size-5 rounded-full bg-brand-800" />
              <span className="absolute -right-2.5 -top-[0.6875rem] size-5 rounded-full bg-brand-800" />
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
