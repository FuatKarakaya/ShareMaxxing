import { Armchair, Check, Timer, X } from 'lucide-react'
import { Skeleton } from '../../components/ui/Skeleton'
import { cx } from '../../components/ui/cx'
import type { BookingStatus, PaymentStatus } from './bookingTypes'
import { useCountdown } from './useCountdown'

type StepState = 'done' | 'current' | 'upcoming' | 'stopped'

const STEPS = ['Rezervasyon', 'Ödeme', 'Yolculuk', 'Tamamlandı'] as const

function stepStates(status: BookingStatus, payment: PaymentStatus | null): StepState[] {
  switch (status) {
    case 'PENDING_PAYMENT':
      return ['done', payment === 'FAILED' ? 'stopped' : 'current', 'upcoming', 'upcoming']
    case 'CONFIRMED':
      return ['done', 'done', 'current', 'upcoming']
    case 'COMPLETED':
      return ['done', 'done', 'done', 'done']
    case 'EXPIRED':
      return ['done', 'stopped', 'upcoming', 'upcoming']
    case 'CANCELLED': {
      const paid = payment === 'HELD' || payment === 'RELEASED' || payment === 'REFUNDED'
      return paid ? ['done', 'done', 'stopped', 'upcoming'] : ['done', 'stopped', 'upcoming', 'upcoming']
    }
  }
}

const nodeClasses: Record<StepState, string> = {
  done: 'bg-brand-solid text-white dark:text-brand-950',
  current: 'bg-card text-brand-solid ring-2 ring-inset ring-brand-solid',
  upcoming: 'bg-subtle text-muted ring-1 ring-inset ring-line',
  stopped: 'bg-danger-soft text-danger-solid ring-2 ring-inset ring-danger-line',
}

const stoppedExpired = 'bg-warning-soft text-warning-solid ring-2 ring-inset ring-warning-line'

const labelClasses: Record<StepState, string> = {
  done: 'text-ink',
  current: 'text-brand-fg',
  upcoming: 'text-muted',
  stopped: 'text-danger-fg',
}

/**
 * Rezervasyon → Ödeme → Yolculuk → Tamamlandı, derived only from status + paymentStatus.
 * Fully aria-hidden (the status badge carries the meaning). Labels are CSS `content` so
 * they don't create duplicate text nodes for getByText (e.g. "Tamamlandı").
 */
export function BookingStepper({ status, paymentStatus, className }: { status: BookingStatus; paymentStatus: PaymentStatus | null; className?: string }) {
  const states = stepStates(status, paymentStatus)
  const expired = status === 'EXPIRED'
  return (
    <ol aria-hidden="true" className={cx('grid grid-cols-4', className)}>
      {STEPS.map((step, index) => {
        const state = states[index] ?? 'upcoming'
        const reached = state === 'done' || state === 'current' || state === 'stopped'
        return (
          <li key={step} className="relative flex flex-col items-center gap-1.5 text-center">
            {index > 0 && (
              <span
                className={cx(
                  'absolute right-[calc(50%+1rem)] top-3.5 h-0.5 w-[calc(100%-2rem)] -translate-y-1/2 rounded-full',
                  reached ? (state === 'stopped' ? (expired ? 'bg-warning-line' : 'bg-danger-line') : 'bg-brand-solid') : 'bg-line',
                )}
              />
            )}
            <span className={cx('relative grid size-7 place-items-center rounded-full', state === 'stopped' && expired ? stoppedExpired : nodeClasses[state])}>
              {state === 'done' && <Check className="size-4" strokeWidth={3} />}
              {state === 'stopped' && <X className="size-4" strokeWidth={3} />}
              {state === 'current' && (
                <>
                  <span className="absolute inset-0 rounded-full bg-brand-solid/30 motion-safe:animate-beacon" />
                  <span className="size-2 rounded-full bg-brand-solid" />
                </>
              )}
            </span>
            <span
              data-label={step}
              className={cx(
                'text-[0.6875rem] font-semibold leading-4 before:content-[attr(data-label)]',
                state === 'stopped' && expired ? 'text-warning-fg' : labelClasses[state],
              )}
            />
          </li>
        )
      })}
    </ol>
  )
}

/** Live "12:34 kaldı" pill. Decorative: the exact deadline is always written in a sentence next to it. */
export function CountdownChip({ target, className }: { target: string | null; className?: string }) {
  const countdown = useCountdown(target)
  if (!target) return null
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold ring-1 ring-inset',
        countdown.expired
          ? 'bg-subtle text-muted ring-line'
          : countdown.urgent
            ? 'bg-danger-soft text-danger-fg ring-danger-line'
            : 'bg-warning-soft text-warning-fg ring-warning-line',
        className,
      )}
    >
      <Timer className={cx('size-3.5', !countdown.expired && countdown.urgent && 'motion-safe:animate-route-pulse')} strokeWidth={2.5} />
      {countdown.expired ? 'Süre doldu' : <><span className="font-mono tabular-nums">{countdown.label}</span>kaldı</>}
    </span>
  )
}

/** Big countdown for the offered seat, on the teal hero card. */
export function OfferCountdown({ target }: { target: string | null }) {
  const countdown = useCountdown(target)
  return (
    <div aria-hidden="true" className="mt-4">
      <div className="flex items-baseline gap-2">
        <span className={cx('font-mono text-4xl font-bold tabular-nums tracking-tight', countdown.urgent ? 'text-warning-300' : 'text-mint')}>
          {countdown.expired ? '00:00' : countdown.label}
        </span>
        <span className="text-sm font-medium text-white/75">{countdown.expired ? 'süre doldu' : 'kaldı'}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
        <div
          className={cx('h-full origin-left rounded-full transition-transform duration-1000 ease-linear', countdown.urgent ? 'bg-warning-300' : 'bg-mint')}
          style={{ transform: `scaleX(${countdown.fraction})` }}
        />
      </div>
    </div>
  )
}

/** People ahead in the queue (max 4 shown) and "you" pulsing at the end. */
export function QueueDots({ position }: { position: number | null }) {
  const ahead = Math.max(0, (position ?? 1) - 1)
  const shown = Math.min(ahead, 4)
  const extra = ahead - shown
  return (
    <div aria-hidden="true" className="flex items-center gap-1.5">
      <span className="grid size-8 place-items-center rounded-lg bg-brand-800 text-mint"><Armchair className="size-4" strokeWidth={2.25} /></span>
      <span className="h-0 w-3 border-t-2 border-dashed border-brand-line" />
      {extra > 0 && <span className="text-xs font-bold tabular-nums text-brand-fg">+{extra}</span>}
      {Array.from({ length: shown }, (_, index) => <span key={index} className="size-3 rounded-full bg-brand-line" />)}
      <span className="relative ml-0.5 size-4 rounded-full bg-brand-solid ring-4 ring-brand-line">
        <span className="absolute inset-0 rounded-full bg-brand-solid motion-safe:animate-beacon" />
      </span>
    </div>
  )
}

/** Ghost boarding pass for the empty bookings state. */
export function EmptyTicketArt() {
  return (
    <div aria-hidden="true" className="rotate-[-5deg]">
      <div className="motion-safe:animate-float">
        <div className="flex w-60 overflow-hidden rounded-2xl bg-card shadow-elev-3 ring-1 ring-line">
          <div className="flex-1 space-y-3 p-4 text-left">
            <span className="block h-2.5 w-16 rounded-full bg-brand-soft ring-1 ring-inset ring-brand-line" />
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-brand-fg">
              <span className="rounded-md bg-brand-soft px-1.5 py-0.5 ring-1 ring-inset ring-brand-line">34</span>
              <span className="h-0 flex-1 border-t-2 border-dashed border-line-strong/60" />
              <span className="rounded-md bg-subtle px-1.5 py-0.5 text-muted ring-1 ring-inset ring-line">··</span>
            </div>
            <span className="block h-2 w-24 rounded-full bg-subtle" />
          </div>
          <div className="relative w-16 border-l-2 border-dashed border-line bg-brand-800">
            <span className="absolute -left-2.5 -top-2.5 size-5 rounded-full bg-card" />
            <span className="absolute -bottom-2.5 -left-2.5 size-5 rounded-full bg-card" />
            <span className="absolute inset-0 grid place-items-center text-mint"><Armchair className="size-6" strokeWidth={2} /></span>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Compact loading state for the booking side panel. */
export function SeatPanelSkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">Yükleniyor…</p>
      <div aria-hidden="true" className="space-y-3 motion-safe:animate-fade-in">
        <Skeleton className="h-[3.25rem] w-full rounded-control" />
        <Skeleton shape="text" className="mx-auto w-2/3" />
      </div>
    </div>
  )
}

/** Animated check (stroke draws in once). */
export function DrawnCheck({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} className="[stroke-dasharray:1] motion-safe:animate-draw" />
    </svg>
  )
}
