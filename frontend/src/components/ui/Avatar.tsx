import { cx } from './cx'
import { getInitials, hashString } from './avatarUtils'

type AvatarSize = 'sm' | 'md' | 'lg' | 'xl'

type AvatarProps = {
  name: string
  size?: AvatarSize
  /** Default true: hidden from assistive tech because the name is shown next to it. Set false to expose it as an image labelled with the name. */
  decorative?: boolean
  className?: string
}

const palette = [
  'bg-brand-800 text-mint',
  'bg-mint text-brand-900',
  'bg-brand-100 text-brand-900',
  'bg-warning-100 text-warning-800',
  'bg-info-100 text-info-800',
  'bg-ink-800 text-ink-50',
] as const

const sizes: Record<AvatarSize, string> = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-12 text-base',
  xl: 'size-16 text-xl',
}

export function Avatar({ name, size = 'md', decorative = true, className = '' }: AvatarProps) {
  const color = palette[hashString(name.trim().toLocaleLowerCase('tr-TR')) % palette.length]
  return (
    <span
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      className={cx('inline-grid shrink-0 select-none place-items-center rounded-full font-semibold leading-none tracking-wide ring-2 ring-card', sizes[size], color, className)}
    >
      {getInitials(name)}
    </span>
  )
}
