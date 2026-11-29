import { cx } from './cx'

type SpinnerSize = 'sm' | 'md' | 'lg'

type SpinnerProps = {
  size?: SpinnerSize
  /** When set, renders a role="status" wrapper with this text for screen readers. Omit when the context already announces loading. */
  label?: string
  className?: string
}

const sizes: Record<SpinnerSize, string> = {
  sm: 'size-4 border-2',
  md: 'size-5 border-2',
  lg: 'size-8 border-[3px]',
}

export function Spinner({ size = 'md', label, className = '' }: SpinnerProps) {
  const ring = (
    <span
      aria-hidden="true"
      className={cx('inline-block shrink-0 animate-spinner rounded-full border-solid border-current border-t-transparent', sizes[size], className)}
    />
  )
  if (!label) return ring
  return (
    <span role="status" className="inline-flex items-center gap-2">
      {ring}
      <span className="sr-only">{label}</span>
    </span>
  )
}
