import type { ReactNode } from 'react'
import { DoorOpen, KeyRound, Search, SearchCheck } from 'lucide-react'
import { hashString } from '../../components/ui/avatarUtils'
import { cx } from '../../components/ui/cx'
import { Skeleton, SkeletonText } from '../../components/ui/Skeleton'
import { label } from './housingFormat'

/** Cover gradients, picked deterministically from the district id. */
const COVERS = [
  'from-brand-500 via-brand-800 to-brand-950',
  'from-mint-300 via-brand-500 to-brand-900',
  'from-info-400 via-brand-700 to-brand-950',
  'from-warning-300 via-brand-600 to-brand-900',
  'from-brand-300 via-brand-700 to-ink-900',
  'from-mint-400 via-mint-700 to-brand-950',
] as const

const TYPE_PILL = {
  HAVE_ROOM: 'bg-mint text-brand-900',
  NEED_ROOM: 'bg-warning-300 text-warning-950',
} as const

export function TypePill({ listingType, className = '' }: { listingType: string; className?: string }) {
  const have = listingType === 'HAVE_ROOM'
  const Icon = have ? KeyRound : Search
  return (
    <span
      aria-hidden="true"
      data-label={label(listingType)}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold leading-4 shadow-elev-1 before:order-2 before:content-[attr(data-label)]',
        have ? TYPE_PILL.HAVE_ROOM : TYPE_PILL.NEED_ROOM,
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" strokeWidth={2.5} />
    </span>
  )
}

type CoverProps = {
  districtId: string
  /** Shown as large decorative text (hero only). Rendered via CSS so it adds no text node. */
  districtName?: string
  listingType: string
  /** Decorative corner chip, e.g. "3 gün önce". */
  stamp?: string
  size?: 'card' | 'hero'
  dimmed?: boolean
  /** Status chips (closed / hidden). These stay in the accessibility tree. */
  children?: ReactNode
}

export function ListingCover({ districtId, districtName, listingType, stamp, size = 'card', dimmed = false, children }: CoverProps) {
  const have = listingType === 'HAVE_ROOM'
  const Motif = have ? DoorOpen : SearchCheck
  const gradient = COVERS[hashString(districtId || 'none') % COVERS.length]
  const hero = size === 'hero'
  return (
    <div className={cx('relative isolate overflow-hidden bg-gradient-to-br text-white', gradient, hero ? 'h-44 sm:h-60' : 'h-32 sm:h-36')}>
      <div aria-hidden="true" className={cx('absolute inset-0 -z-10', have ? 'cover-rooms' : 'cover-seek')} />
      <div aria-hidden="true" className="cover-gloss absolute inset-0 -z-10" />
      <Motif
        aria-hidden="true"
        strokeWidth={1.25}
        className={cx(
          'absolute -z-10 rotate-[-8deg] text-white/20 transition-transform duration-500 ease-out-expo motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:rotate-[-4deg]',
          hero ? '-bottom-8 right-2 size-52 sm:size-64' : '-bottom-6 -right-3 size-32',
        )}
      />
      {dimmed && <div aria-hidden="true" className="absolute inset-0 -z-10 bg-ink-950/55 backdrop-grayscale" />}
      <div aria-hidden="true" className="absolute inset-x-4 top-4 flex items-start justify-between gap-2 sm:inset-x-5">
        <TypePill listingType={listingType} />
        {stamp && (
          <span data-label={stamp} className="rounded-full bg-ink-950/45 px-2.5 py-1 text-xs font-semibold leading-4 text-white ring-1 ring-inset ring-white/15 before:content-[attr(data-label)]" />
        )}
      </div>
      {hero && districtName && (
        <span
          aria-hidden="true"
          data-label={districtName}
          className="absolute bottom-4 left-5 font-display text-[2.5rem] font-extrabold leading-none tracking-tight text-white/95 drop-shadow-sm before:content-[attr(data-label)] sm:bottom-6 sm:left-8 sm:text-6xl"
        />
      )}
      {children && <div className={cx('absolute inset-x-4 flex flex-wrap gap-2 sm:inset-x-5', hero ? 'top-14' : 'bottom-3.5')}>{children}</div>}
    </div>
  )
}

/** Translucent chip for status text shown over a cover. */
export const coverChip = 'inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-semibold leading-4 text-ink shadow-elev-2'

const delays = ['[animation-delay:0ms]', '[animation-delay:80ms]', '[animation-delay:160ms]', '[animation-delay:240ms]'] as const

export function ListingGridSkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">Yükleniyor…</p>
      <div aria-hidden="true" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {delays.map(delay => (
          <div key={delay} className={cx('overflow-hidden rounded-card border border-line bg-card shadow-elev-1 motion-safe:animate-fade-in', delay)}>
            <Skeleton className="h-32 rounded-none sm:h-36" />
            <div className="p-5 sm:p-6">
              <Skeleton shape="text" className="w-1/3" />
              <Skeleton className="mt-4 h-5 w-4/5 rounded-full" />
              <SkeletonText lines={3} className="mt-4" />
              <div className="mt-6 flex items-center gap-3 border-t border-line pt-4">
                <Skeleton shape="circle" className="size-8" />
                <Skeleton shape="text" className="w-2/5" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ListingDetailSkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">Yükleniyor…</p>
      <div aria-hidden="true" className="grid gap-6 motion-safe:animate-fade-in lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        <div className="overflow-hidden rounded-card border border-line bg-card shadow-elev-1">
          <Skeleton className="h-44 rounded-none sm:h-60" />
          <div className="p-6 sm:p-8">
            <Skeleton shape="text" className="w-1/4" />
            <Skeleton className="mt-4 h-8 w-3/4 rounded-full" />
            <SkeletonText lines={5} className="mt-8" />
          </div>
        </div>
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-card" />
          <Skeleton className="h-32 rounded-card" />
        </div>
      </div>
    </div>
  )
}
