import type { ReactNode } from 'react'

type PageLayoutProps = {
  eyebrow?: string
  title: string
  description?: string
  children: ReactNode
}

function PageBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 overflow-hidden sm:h-96">
      <div className="page-backdrop absolute inset-0" />
      <div className="page-grid absolute inset-0" />
      <svg viewBox="0 0 360 150" fill="none" className="absolute right-[3%] top-12 hidden h-[9.5rem] w-[22rem] text-brand-200 xl:block dark:text-brand-800">
        <path d="M8 138C96 138 92 58 176 58S286 16 352 12" stroke="currentColor" strokeWidth="2" strokeDasharray="10 9" strokeLinecap="round" />
        <circle cx="8" cy="138" r="5.5" strokeWidth="2.5" className="fill-surface stroke-brand-300 dark:stroke-brand-700" />
        <circle cx="352" cy="12" r="5.5" className="fill-brand-solid" />
      </svg>
    </div>
  )
}

export function PageLayout({ eyebrow, title, description, children }: PageLayoutProps) {
  return (
    <div className="relative">
      <PageBackdrop />
      <div className="mx-auto w-full max-w-6xl px-5 pb-12 pt-8 sm:px-8 sm:pb-16 sm:pt-12 lg:pt-14">
        <div className="mb-8 max-w-3xl sm:mb-12">
          {eyebrow && (
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-line bg-card/80 py-1 pl-2.5 pr-3 text-eyebrow uppercase text-accent shadow-elev-1 backdrop-blur-sm">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-solid ring-4 ring-brand-soft" />
              {eyebrow}
            </p>
          )}
          <h1 className="font-display text-display text-ink">{title}</h1>
          {description && <p className="mt-4 max-w-2xl text-body text-muted sm:mt-5 sm:text-lead">{description}</p>}
        </div>
        {children}
      </div>
    </div>
  )
}
