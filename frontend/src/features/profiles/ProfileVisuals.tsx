import type { ReactNode } from 'react'
import { BadgeCheck, Star } from 'lucide-react'
import { Skeleton, SkeletonText } from '../../components/ui/Skeleton'
import { getInitials, hashString } from '../../components/ui/avatarUtils'
import { cx } from '../../components/ui/cx'

/** Deterministic avatar gradients. Static strings so Tailwind keeps them. Initials pass AA (large text) on every stop. */
const avatarGradients = [
  'from-brand-500 via-brand-700 to-brand-950 text-mint',
  'from-mint-200 via-mint-300 to-brand-400 text-brand-950',
  'from-brand-400 via-brand-600 to-brand-900 text-white',
  'from-info-400 via-brand-600 to-brand-900 text-white',
  'from-warning-200 via-mint-300 to-brand-500 text-brand-950',
  'from-ink-700 via-brand-800 to-brand-950 text-mint',
] as const

/** Large squircle avatar with initials. Colour is picked from the profile id, so it survives a rename. */
export function ProfileAvatar({ seed, name, className = '' }: { seed: string; name: string; className?: string }) {
  const gradient = avatarGradients[hashString(seed) % avatarGradients.length]
  return (
    <span aria-hidden="true" className={cx('relative inline-block shrink-0', className)}>
      <span className={cx('relative grid size-28 select-none place-items-center overflow-hidden rounded-[2rem] bg-gradient-to-br font-display text-[2.5rem] font-bold leading-none tracking-tight shadow-elev-3 ring-4 ring-card sm:size-32 sm:text-5xl', gradient)}>
        <span className="absolute inset-0 bg-[radial-gradient(80%_70%_at_25%_15%,rgb(255_255_255/0.35),transparent_60%)]" />
        <span className="relative">{getInitials(name)}</span>
      </span>
      <span className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full bg-card shadow-elev-2">
        <BadgeCheck className="size-6 fill-success-600 text-white" strokeWidth={2} />
      </span>
    </span>
  )
}

type StarSize = 'sm' | 'md' | 'lg'
const starSizes: Record<StarSize, string> = { sm: 'size-4', md: 'size-5', lg: 'size-7' }

function StarRow({ size, className }: { size: StarSize; className: string }) {
  return (
    <>
      {[1, 2, 3, 4, 5].map(value => (
        <Star key={value} className={cx('shrink-0 fill-current', starSizes[size], className)} strokeWidth={1.5} />
      ))}
    </>
  )
}

/** Five stars filled to `value` (0–5), including fractions. Decorative: always pair it with the score as text. */
export function StarMeter({ value, size = 'md', className = '' }: { value: number; size?: StarSize; className?: string }) {
  const percent = Math.max(0, Math.min(100, (value / 5) * 100))
  return (
    <span aria-hidden="true" className={cx('relative inline-flex shrink-0', className)}>
      <span className="flex gap-0.5"><StarRow size={size} className="text-ink-200 dark:text-ink-700" /></span>
      <span className="absolute inset-y-0 left-0 flex gap-0.5 overflow-hidden" style={{ width: `${percent}%` }}>
        <StarRow size={size} className="text-warning-400" />
      </span>
    </span>
  )
}

export function IconTile({ children, tone = 'brand' }: { children: ReactNode; tone?: 'brand' | 'warning' }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid size-10 shrink-0 place-items-center rounded-xl [&>svg]:size-5',
        tone === 'brand' ? 'bg-brand-800 text-mint shadow-button dark:bg-mint dark:text-brand-900' : 'bg-warning-soft text-warning-solid ring-1 ring-inset ring-warning-line',
      )}
    >
      {children}
    </span>
  )
}

type RideTileProps = {
  label: string
  value: number
  icon: ReactNode
  tone?: 'brand' | 'default'
  /** Accessible sentence, e.g. "Sürücü olarak: 3". The visual tile is aria-hidden. */
  children: ReactNode
}

export function RideTile({ label, value, icon, tone = 'default', children }: RideTileProps) {
  const brand = tone === 'brand'
  return (
    <div className={cx('relative isolate min-w-0 overflow-hidden rounded-2xl border p-5', brand ? 'border-brand-900 bg-brand-hero text-white shadow-elev-2' : 'border-line bg-subtle/50 text-ink')}>
      <p className="sr-only">{children}</p>
      <div aria-hidden="true">
        <div className="flex items-center justify-between gap-3">
          <span className={cx('text-sm font-semibold', brand ? 'text-mint-100' : 'text-muted')}>{label}</span>
          <span className={cx('grid size-9 place-items-center rounded-xl [&>svg]:size-[1.125rem]', brand ? 'bg-white/10 text-mint' : 'bg-card text-accent ring-1 ring-line')}>{icon}</span>
        </div>
        <p className={cx('mt-4 font-display text-5xl font-extrabold leading-none tracking-tight tabular-nums', brand ? 'text-mint' : 'text-ink')}>{value.toLocaleString('tr-TR')}</p>
        <p className={cx('mt-1.5 text-caption', brand ? 'text-white/80' : 'text-muted')}>yolculuk</p>
      </div>
    </div>
  )
}

/** Driver / passenger share as one bar. Hidden when there are no rides. */
export function RideSplit({ driver, passenger }: { driver: number; passenger: number }) {
  const total = driver + passenger
  if (total === 0) return null
  const driverShare = Math.round((driver / total) * 100)
  return (
    <div aria-hidden="true" className="mt-5">
      <div className="flex h-2.5 gap-1 overflow-hidden rounded-full">
        {driver > 0 && <span className="rounded-full bg-brand-solid" style={{ width: `${driverShare}%` }} />}
        {passenger > 0 && <span className="flex-1 rounded-full bg-mint-300 dark:bg-mint-600" />}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-caption text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand-solid" />Sürücü %{driverShare}</span>
        <span className="font-semibold text-ink">Toplam {total.toLocaleString('tr-TR')} yolculuk</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-mint-300 dark:bg-mint-600" />Yolcu %{100 - driverShare}</span>
      </div>
    </div>
  )
}

export function ProfileSkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">Yükleniyor…</p>
      <div aria-hidden="true" className="grid gap-6 motion-safe:animate-fade-in lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-8">
        <div className="overflow-hidden rounded-card border border-line bg-card shadow-elev-1 lg:col-span-2">
          <Skeleton className="h-28 rounded-none sm:h-36" />
          <div className="px-6 pb-6 sm:px-8 sm:pb-8">
            <Skeleton className="-mt-14 size-28 rounded-[2rem] ring-4 ring-card sm:-mt-16 sm:size-32" />
            <Skeleton shape="text" className="mt-6 h-7 w-56 max-w-full" />
            <SkeletonText lines={2} className="mt-4 max-w-xl" />
          </div>
        </div>
        <div className="rounded-card border border-line bg-card p-6 shadow-elev-1 sm:p-7">
          <Skeleton shape="text" className="h-5 w-48" />
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        </div>
        <div className="rounded-card border border-line bg-card p-6 shadow-elev-1 sm:p-7">
          <Skeleton shape="text" className="h-5 w-40" />
          <Skeleton className="mt-6 h-24 rounded-2xl" />
          <SkeletonText lines={3} className="mt-6" />
        </div>
      </div>
    </div>
  )
}
