import { Link } from 'react-router-dom'
import { CalendarClock, Hourglass, ListPlus, LogOut, Sparkles, Users } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/Skeleton'
import { cx } from '../../components/ui/cx'
import { BookSeatAction } from '../bookings/BookingScreens'
import { CountdownChip, OfferCountdown, QueueDots, SeatPanelSkeleton } from '../bookings/BookingVisuals'
import { ResourceState } from '../content/ContentControls'
import { useAction, useResource } from '../content/hooks'
import { contentRequest } from '../content/session'
import { formatDateTime } from '../trips/format'
import { FundingRequestAction, OpenRequestCard, OtherLiveRequestNote } from '../funding/FundingScreens'
import { LIVE_STATUSES, type OwnFundingRequest } from '../funding/fundingTypes'

// Waitlist screens (WBS-8.2), on top of the WBS-8.1 API (docs/Waitlist.md).

type City = { code: number; name: string }
export type WaitlistEntry = {
  id: string
  status: 'WAITING' | 'OFFERED'
  position: number | null
  offerExpiresAt: string | null
  trip: { id: string; departureAt: string; originCity: City; destinationCity: City }
}

function LeaveAction({ tripId, onLeft }: { tripId: string; onLeft: () => void }) {
  const action = useAction()
  return <div className="space-y-3">
    <Button variant="secondary" className="w-full" loading={action.busy} onClick={() => { void action.run(async () => {
      await contentRequest(`/waitlist/${tripId}`, { method: 'DELETE' })
      onLeft()
    }) }}>
      {!action.busy && <LogOut aria-hidden="true" />}
      Bekleme listesinden çık
    </Button>
    {action.error && <Alert variant="error" title="Listeden çıkılamadı">{action.error}</Alert>}
  </div>
}

// Booking, waitlist and askıda bilet actions of a passenger on the trip detail page.
export function SeatActions({ tripId, isFull, priceMinor }: { tripId: string; isFull: boolean; priceMinor: number }) {
  const list = useResource<{ entries: WaitlistEntry[] }>('/waitlist')
  // Askıda bilet requests (WBS-12.2). If they cannot be loaded, the panel still offers booking.
  const funding = useResource<{ requests: OwnFundingRequest[] }>('/funding-requests/mine')
  const join = useAction()
  if (!list.data || funding.loading) return <div>
    {(list.loading || funding.loading) && <SeatPanelSkeleton />}
    <ResourceState {...list} loading={false} />
  </div>
  const entry = list.data.entries.find(item => item.trip.id === tripId)
  const requests = funding.data?.requests ?? null
  const liveRequest = requests?.find(item => LIVE_STATUSES.includes(item.status))

  // While the request is live the student cannot book this trip (FUNDING_REQUEST_OPEN), so it comes first.
  if (liveRequest?.trip.id === tripId) return <OpenRequestCard request={liveRequest} onCancelled={funding.reload} />

  if (entry?.status === 'OFFERED') {
    return <div className="space-y-3">
      <div className="relative isolate overflow-hidden rounded-2xl bg-brand-hero p-5 text-white shadow-elev-2 motion-safe:animate-pop">
        <div aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 -z-10 size-28 rounded-full border-2 border-dashed border-mint/25 motion-safe:animate-spin-slow" />
        <span aria-hidden="true" className="absolute right-6 top-5 size-1.5 rounded-full bg-mint motion-safe:animate-route-pulse" />
        <div role="status" aria-atomic="true">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-mint text-brand-900 shadow-button">
              <span className="absolute inset-0 rounded-xl bg-mint motion-safe:animate-beacon" />
              <Sparkles className="relative size-5" strokeWidth={2.25} />
            </span>
            <p className="self-center text-title-sm text-white">Sizin için bir koltuk ayrıldı</p>
          </div>
          <OfferCountdown target={entry.offerExpiresAt} />
          <div className="mt-3 text-sm leading-relaxed text-white/85">
            {formatDateTime(entry.offerExpiresAt!)} saatine kadar rezervasyon yapabilirsiniz. Bu süre geçerse koltuk sıradaki kişiye verilir.
          </div>
        </div>
      </div>
      <BookSeatAction tripId={tripId} />
      <LeaveAction tripId={tripId} onLeft={list.reload} />
    </div>
  }
  if (entry) {
    return <div className="space-y-3">
      <div className="rounded-2xl border border-brand-line bg-brand-soft p-5 motion-safe:animate-fade-up">
        <div aria-hidden="true" className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="block text-eyebrow uppercase text-brand-fg">Sıranız</span>
            <span className="mt-1 block font-display text-6xl font-extrabold leading-none tabular-nums tracking-tight text-brand-fg">
              {entry.position ?? '–'}<span className="text-3xl">.</span>
            </span>
          </div>
          <QueueDots position={entry.position} />
        </div>
        <p role="status" className="mt-4 border-t border-brand-line pt-4 text-sm leading-relaxed text-ink">Bekleme listesinde {entry.position}. sıradasınız. Bir koltuk boşalırsa size bildirim gelir.</p>
      </div>
      <LeaveAction tripId={tripId} onLeft={list.reload} />
    </div>
  }
  if (!isFull) {
    const funded = requests?.some(item => item.trip.id === tripId && item.status === 'FUNDED')
    return <div className="space-y-3">
      <BookSeatAction tripId={tripId} />
      {requests && !funded && (liveRequest
        ? <OtherLiveRequestNote />
        : <FundingRequestAction tripId={tripId} priceMinor={priceMinor} onCreated={funding.reload} />)}
    </div>
  }
  return <div className="space-y-3">
    <div className="flex gap-3 rounded-2xl border border-warning-line bg-warning-soft p-4">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning-400 text-warning-950"><Users className="size-[1.125rem]" strokeWidth={2.25} /></span>
      <p role="status" className="text-sm leading-relaxed text-warning-fg">Bu yolculuk dolu. Bekleme listesine katılırsanız, boşalan koltuk sırayla size de sunulur.</p>
    </div>
    <Button size="lg" className="w-full" loading={join.busy} onClick={() => { void join.run(async () => {
      await contentRequest('/waitlist', { method: 'POST', body: JSON.stringify({ tripId }) })
      list.reload()
    }) }}>
      {!join.busy && <ListPlus aria-hidden="true" />}
      Bekleme listesine katıl
    </Button>
    {join.error && <Alert variant="error" title="Bekleme listesine katılınamadı">{join.error}</Alert>}
  </div>
}

function WaitlistSkeleton() {
  return <div>
    <p role="status" className="sr-only">Yükleniyor…</p>
    <div aria-hidden="true" className="grid gap-3">
      {['', '[animation-delay:120ms]'].map(delay => (
        <div key={delay || 'first'} className={cx('flex items-center gap-4 rounded-card border border-line bg-card p-4 shadow-elev-1 motion-safe:animate-fade-in', delay)}>
          <Skeleton className="size-12 shrink-0 rounded-2xl" />
          <div className="flex-1 space-y-2"><Skeleton shape="text" className="w-2/5" /><Skeleton shape="text" className="h-3 w-1/3" /></div>
        </div>
      ))}
    </div>
  </div>
}

// Shown on "Rezervasyonlarım" under the bookings.
export function MyWaitlist() {
  const list = useResource<{ entries: WaitlistEntry[] }>('/waitlist')
  return <section className="space-y-4" aria-labelledby="waitlist-heading">
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-brand-soft text-brand-fg ring-1 ring-inset ring-brand-line"><Hourglass className="size-[1.125rem]" /></span>
      <h2 id="waitlist-heading" className="text-title text-ink">Bekleme listelerim</h2>
    </div>
    {list.loading && <WaitlistSkeleton />}
    <ResourceState {...list} loading={false} />
    {list.data && !list.data.entries.length && (
      <div className="flex items-center gap-3 rounded-card border border-dashed border-line-strong/50 bg-card/60 px-5 py-4">
        <Hourglass aria-hidden="true" className="size-5 shrink-0 text-muted" />
        <p role="status" className="text-sm text-muted">Hiçbir bekleme listesinde değilsiniz.</p>
      </div>
    )}
    {list.data && list.data.entries.length > 0 && <div className="grid gap-3">
      {list.data.entries.map(entry => {
        const offered = entry.status === 'OFFERED'
        return <Card
          key={entry.id}
          flush
          className={cx('relative isolate flex flex-wrap items-center gap-4 overflow-hidden p-4 motion-safe:animate-fade-up sm:flex-nowrap sm:p-5', offered && 'border-mint-400 ring-2 ring-mint/60 dark:border-mint-700')}
        >
          {offered && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-2/3 bg-[radial-gradient(70%_120%_at_100%_50%,rgb(201_243_181/0.45),transparent_70%)] dark:opacity-30" />}
          {offered ? (
            <span aria-hidden="true" className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-mint text-brand-900 shadow-button">
              <span className="absolute inset-0 rounded-2xl bg-mint motion-safe:animate-beacon" />
              <Sparkles className="relative size-5" strokeWidth={2.25} />
            </span>
          ) : (
            <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft font-display text-xl font-extrabold tabular-nums text-brand-fg ring-1 ring-inset ring-brand-line">
              {entry.position ?? '–'}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="text-title-sm">
              <Link className="text-ink underline decoration-line-strong/50 decoration-2 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent" to={`/yolculuklar/${entry.trip.id}`}>{entry.trip.originCity.name} → {entry.trip.destinationCity.name}</Link>
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-caption text-muted"><CalendarClock aria-hidden="true" className="size-3.5 shrink-0" />Kalkış: {formatDateTime(entry.trip.departureAt)}</p>
            <p className={cx('mt-2 text-sm', offered ? 'font-semibold text-brand-fg' : 'text-ink')}>{offered
              ? `Sizin için bir koltuk ayrıldı: ${formatDateTime(entry.offerExpiresAt!)} saatine kadar rezervasyon yapın.`
              : `${entry.position}. sıradasınız.`}</p>
          </div>
          {offered && <CountdownChip target={entry.offerExpiresAt} className="sm:self-start" />}
        </Card>
      })}
    </div>}
  </section>
}
