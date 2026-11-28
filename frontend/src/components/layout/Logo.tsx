import { useId } from 'react'
import { cx } from '../ui/cx'

type LogoMarkProps = { className?: string }

/** Teal tile with a mint "shared road" that turns into an arrow. Decorative: the parent link carries the name. */
export function LogoMark({ className }: LogoMarkProps) {
  const gradientId = `logo-bg-${useId().replace(/:/g, '')}`
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" className={cx('shrink-0', className)}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#217469" />
          <stop offset="1" stopColor="#103b38" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${gradientId})`} />
      <path d="M11 29c6 0 4-10.5 10-10.5S26 13 28.5 11.5" fill="none" stroke="#c9f3b5" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M22.5 11.5h6v6" fill="none" stroke="#c9f3b5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="11" cy="29" r="2.75" fill="#c9f3b5" />
    </svg>
  )
}

type WordmarkProps = { className?: string }

export function Wordmark({ className }: WordmarkProps) {
  return (
    <span className={cx('font-display text-[1.0625rem] font-bold leading-none tracking-tight text-ink', className)}>
      <span className="text-accent">İTÜ</span> ShareMaxxing
    </span>
  )
}
