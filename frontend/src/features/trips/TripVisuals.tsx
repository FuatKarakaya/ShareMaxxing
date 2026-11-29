import { Car, Star } from 'lucide-react'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Skeleton, SkeletonText } from '../../components/ui/Skeleton'
import { cx } from '../../components/ui/cx'
import { formatCityCode } from './format'
import type { TripStatus } from './tripTypes'

const STATUS_LABELS: Record<TripStatus, string> = {
  PUBLISHED: 'Yayında',
  CANCELLED: 'İptal edildi',
  COMPLETED: 'Tamamlandı',
}

const STATUS_TONES: Record<TripStatus, BadgeTone> = {
  PUBLISHED: 'success',
  CANCELLED: 'danger',
  COMPLETED: 'info',
}

export function StatusBadge({ status }: { status: TripStatus }) {
  return <Badge tone={STATUS_TONES[status]} dot>{STATUS_LABELS[status]}</Badge>
}

export function FullBadge() {
  return <Badge tone="warning" variant="solid">Dolu</Badge>
}

/** Decorative "34 ─ ─ 🚗 ─ ─ 06" route line. City names are rendered elsewhere as real text. */
export function RouteLine({ originCode, destinationCode, inverted = false, className }: { originCode?: number; destinationCode?: number; inverted?: boolean; className?: string }) {
  return (
    <div aria-hidden="true" className={cx('flex items-center gap-3 font-mono text-sm font-bold', className)}>
      <span className={cx('grid h-7 min-w-9 place-items-center rounded-md px-1.5 ring-1 ring-inset', inverted ? 'bg-white/10 text-mint ring-white/25' : 'bg-brand-soft text-brand-fg ring-brand-line')}>
        {originCode ? formatCityCode(originCode) : '··'}
      </span>
      <span className="relative flex min-w-12 flex-1 items-center">
        <span className={cx('size-2 shrink-0 rounded-full', inverted ? 'bg-mint' : 'bg-brand-solid')} />
        <span className={cx('h-0 flex-1 border-t-2 border-dashed', inverted ? 'border-white/35' : 'border-line-strong')} />
        <span className={cx('absolute left-1/2 grid size-8 -translate-x-1/2 place-items-center rounded-full motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out-expo motion-safe:group-hover:translate-x-[-10%]', inverted ? 'bg-mint text-brand-900' : 'bg-brand-800 text-mint')}>
          <Car className="size-4" strokeWidth={2.25} />
        </span>
        <span className={cx('h-0 flex-1 border-t-2 border-dashed', inverted ? 'border-white/35' : 'border-line-strong')} />
        <span className={cx('size-2 shrink-0 rounded-full ring-2', inverted ? 'bg-transparent ring-mint' : 'bg-card ring-brand-solid')} />
      </span>
      <span className={cx('grid h-7 min-w-9 place-items-center rounded-md px-1.5 ring-1 ring-inset', inverted ? 'bg-white/10 text-mint ring-white/25' : 'bg-brand-soft text-brand-fg ring-brand-line')}>
        {destinationCode ? formatCityCode(destinationCode) : '··'}
      </span>
    </div>
  )
}

/** Seat dots (≤ 12 seats) or a progress bar. Purely visual; pair with the "X / Y boş koltuk" text. */
export function SeatMeter({ capacity, occupied, className }: { capacity: number; occupied: number; className?: string }) {
  if (capacity <= 12) {
    return (
      <span aria-hidden="true" className={cx('inline-flex flex-wrap gap-1', className)}>
        {Array.from({ length: capacity }, (_, index) => (
          <span key={index} className={cx('h-3 w-3.5 rounded-[3px] rounded-t-[5px]', index < occupied ? 'bg-ink-200 dark:bg-ink-700' : 'bg-brand-solid')} />
        ))}
      </span>
    )
  }
  const freePercent = Math.max(0, Math.min(100, ((capacity - occupied) / capacity) * 100))
  return (
    <span aria-hidden="true" className={cx('block h-2 w-28 overflow-hidden rounded-full bg-ink-200 dark:bg-ink-700', className)}>
      <span className="block h-full rounded-full bg-brand-solid" style={{ width: `${freePercent}%` }} />
    </span>
  )
}

export function RatingStars({ score, className }: { score: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cx('inline-flex gap-0.5', className)}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} className={cx('size-4', value <= Math.round(score) ? 'fill-warning-400 text-warning-400' : 'fill-transparent text-ink-300 dark:text-ink-600')} strokeWidth={2} />
      ))}
    </span>
  )
}

/** Perforation between ticket body and stub. Notches use the page surface colour. */
export function Perforation() {
  return (
    <div aria-hidden="true" className="relative h-0 border-t-2 border-dashed border-line sm:h-auto sm:w-0 sm:border-l-2 sm:border-t-0">
      <span className="absolute -left-3 -top-3 size-6 rounded-full bg-surface ring-1 ring-inset ring-line sm:-left-3 sm:-top-3" />
      <span className="absolute -right-3 -top-3 size-6 rounded-full bg-surface ring-1 ring-inset ring-line sm:-bottom-3 sm:-left-3 sm:right-auto sm:top-auto" />
    </div>
  )
}

const delays = ['', '[animation-delay:90ms]', '[animation-delay:180ms]'] as const

export function TicketListSkeleton() {
  return (
    <div className="space-y-4">
      <p role="status" className="sr-only">Yükleniyor…</p>
      <div aria-hidden="true" className="grid gap-4">
        {delays.map((delay) => (
          <div key={delay || 'first'} className={cx('flex flex-col overflow-hidden rounded-card border border-line bg-card shadow-elev-1 motion-safe:animate-fade-in sm:flex-row', delay)}>
            <div className="flex-1 space-y-5 p-5 sm:p-6">
              <div className="flex gap-2"><Skeleton className="h-6 w-24 rounded-full" /><Skeleton className="h-6 w-14 rounded-full" /></div>
              <Skeleton shape="text" className="h-6 w-1/2" />
              <div className="flex items-center gap-3"><Skeleton className="h-9 w-20" /><Skeleton shape="text" className="h-1.5 flex-1" /><Skeleton className="h-7 w-9" /></div>
              <div className="flex items-center gap-3"><Skeleton shape="circle" className="size-8" /><Skeleton shape="text" className="w-1/3" /></div>
            </div>
            <div className="space-y-3 border-t-2 border-dashed border-line bg-subtle/60 p-5 sm:w-52 sm:border-l-2 sm:border-t-0 sm:p-6">
              <Skeleton shape="text" className="w-1/2" />
              <Skeleton className="h-8 w-3/4" />
              <Skeleton shape="text" className="w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function TripDetailSkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">Yükleniyor…</p>
      <div aria-hidden="true" className="grid gap-6 motion-safe:animate-fade-in lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <div className="overflow-hidden rounded-card border border-line bg-card shadow-elev-1">
            <div className="space-y-5 bg-brand-800 p-6 sm:p-8">
              <div className="h-6 w-28 rounded-full bg-white/15" />
              <div className="h-9 w-2/3 rounded-xl bg-white/15" />
              <div className="h-8 w-full rounded-xl bg-white/10" />
            </div>
            <div className="space-y-6 p-6 sm:p-8">
              <div className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
              <SkeletonText lines={4} />
            </div>
          </div>
          <div className="rounded-card border border-line bg-card p-6 shadow-elev-1 sm:p-8">
            <div className="flex items-center gap-4"><Skeleton shape="circle" className="size-16" /><div className="flex-1 space-y-2"><Skeleton shape="text" className="w-1/3" /><Skeleton shape="text" className="w-1/4" /></div></div>
            <SkeletonText lines={3} className="mt-6" />
          </div>
        </div>
        <div className="h-72 rounded-card border border-line bg-card p-6 shadow-elev-1">
          <Skeleton shape="text" className="w-1/3" />
          <Skeleton className="mt-3 h-10 w-1/2" />
          <Skeleton className="mt-6 h-4 w-3/4" />
          <Skeleton className="mt-8 h-12 w-full" />
        </div>
      </div>
    </div>
  )
}
