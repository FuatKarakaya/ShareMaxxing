import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, CalendarDays, CreditCard, EyeOff, HandHeart, Hourglass, Inbox, LockKeyhole, RefreshCw, XCircle } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { LinkButton } from '../../components/ui/LinkButton'
import { ResourceState } from '../content/ContentControls'
import { useAction, useResource } from '../content/hooks'
import { contentRequest } from '../content/session'
import { formatDateTime, formatPriceTl } from '../trips/format'
import { TicketListSkeleton } from '../trips/TripVisuals'
import { formatRequestDay, fundingStatusLabel } from './fundingFormat'
import type { OwnFundingRequest, PoolItem } from './fundingTypes'

// Askıda bilet screens (WBS-12.2, WBS-13.2), on top of the WBS-12.1 and WBS-13.1 API (docs/FundingRequests.md).
// Privacy (FR-22, FR-24, NFR-07): the pool shows only the amount and the request day.

export const MY_REQUESTS_PATH = '/askida-bilet/taleplerim'

// "Askıda bilet iste" on the trip page, with one confirmation step.
export function FundingRequestAction({ tripId, priceMinor, onCreated }: { tripId: string; priceMinor: number; onCreated: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const action = useAction()

  return (
    <div className="space-y-3">
      {!confirm ? (
        <Button variant="secondary" className="w-full" onClick={() => setConfirm(true)}>
          <HandHeart aria-hidden="true" />
          Askıda bilet iste
        </Button>
      ) : (
        <div className="rounded-2xl border border-warning-line bg-warning-soft p-4 motion-safe:animate-fade-in">
          <p className="text-sm font-semibold text-warning-fg">Askıda bilet talebi: {formatPriceTl(priceMinor)}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink">
            <li>Talebin, adın ve yolculuk bilgisi olmadan havuzda görünür.</li>
            <li>Talep koltuk ayırmaz. Bir bağışçı ödeyene kadar başkaları bu koltuğu alabilir.</li>
            <li>Ödenmeyen talebin süresi yolculuğun kalkışında dolar.</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              loading={action.busy}
              onClick={() => {
                void action.run(async () => {
                  await contentRequest('/funding-requests', { method: 'POST', body: JSON.stringify({ tripId }) })
                  setConfirm(false)
                  onCreated()
                })
              }}
            >
              Talebi oluştur
            </Button>
            <Button variant="secondary" disabled={action.busy} onClick={() => setConfirm(false)}>Vazgeç</Button>
          </div>
        </div>
      )}
      {action.error && <Alert variant="error" title="Askıda bilet talebi oluşturulamadı">{action.error}</Alert>}
    </div>
  )
}

function CancelRequestButton({ requestId, onCancelled, className }: { requestId: string; onCancelled: () => void; className?: string }) {
  const action = useAction()
  return (
    <div className={className}>
      <Button
        variant="secondary"
        className="w-full"
        loading={action.busy}
        onClick={() => {
          void action.run(async () => {
            await contentRequest(`/funding-requests/${requestId}/cancel`, { method: 'POST' })
            onCancelled()
          })
        }}
      >
        {!action.busy && <XCircle aria-hidden="true" />}
        Talebi iptal et
      </Button>
      {action.error && <Alert variant="error" title="Talep iptal edilemedi" className="mt-3">{action.error}</Alert>}
    </div>
  )
}

// Shown on the trip page instead of the booking button while the student's request on it is live.
export function OpenRequestCard({ request, onCancelled }: { request: OwnFundingRequest; onCancelled: () => void }) {
  const funding = request.status === 'FUNDING'
  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-warning-line bg-warning-soft p-5 motion-safe:animate-fade-up">
        <div role="status" aria-atomic="true">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-400 text-warning-950">
              <HandHeart className="size-5" strokeWidth={2.25} />
            </span>
            <div>
              <p className="text-title-sm text-warning-fg">{funding ? 'Talebin için ödeme yapılıyor' : 'Askıda bilet talebin açık'}</p>
              <p className="mt-0.5 font-display text-xl font-extrabold tabular-nums text-ink">{formatPriceTl(request.amountMinor)}</p>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink">
            {funding
              ? 'Bir bağışçı şu anda ödeme yapıyor. Ödeme tamamlanınca rezervasyonun oluşur.'
              : `Talebin anonim olarak havuzda. Ödenmezse ${formatDateTime(request.expiresAt)} tarihinde süresi dolar. Talebin açıkken bu yolculuğa kendin rezervasyon yapamazsın.`}
          </p>
        </div>
      </div>
      {!funding && <CancelRequestButton requestId={request.id} onCancelled={onCancelled} />}
      <p className="text-center text-caption">
        <Link className="font-semibold text-accent underline underline-offset-2" to={MY_REQUESTS_PATH}>Taleplerim</Link>
      </p>
    </div>
  )
}

// Shown on the trip page when the student's one live request is on another trip (FUNDING_REQUEST_LIMIT).
export function OtherLiveRequestNote() {
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-subtle/60 p-3 text-caption leading-relaxed text-muted">
      <HandHeart aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>
        Başka bir yolculuk için açık bir askıda bilet talebin var. Aynı anda yalnızca bir talebin olabilir.{' '}
        <Link className="font-semibold text-accent underline underline-offset-2" to={MY_REQUESTS_PATH}>Taleplerim</Link>
      </span>
    </p>
  )
}

// The anonymous pool (FR-22). Each card shows only the amount and the request day.
export function FundingPool() {
  const pool = useResource<{ requests: PoolItem[] }>('/funding-requests/pool')
  return (
    <section aria-labelledby="pool-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="pool-heading" className="text-title-lg text-ink">Açık talepler</h2>
        <p className="flex items-center gap-1.5 text-caption text-muted">
          <EyeOff aria-hidden="true" className="size-3.5" />
          Talep sahibinin adı ve yolculuk bilgisi gösterilmez.
        </p>
      </div>
      {pool.loading && <TicketListSkeleton />}
      <ResourceState {...pool} loading={false} />
      {pool.data && !pool.data.requests.length && (
        <EmptyState
          icon={<Inbox />}
          title="Şu anda açık askıda bilet talebi yok."
          description="Yeni talepler burada listelenir."
        />
      )}
      {pool.data && pool.data.requests.length > 0 && (
        <ul aria-label="Askıda bilet talepleri" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pool.data.requests.map(item => <PoolCard key={item.id} item={item} onPoolChanged={pool.reload} />)}
        </ul>
      )}
    </section>
  )
}

// Built from the two allowed fields only, so extra fields in a response can never reach the page.
function PoolCard({ item, onPoolChanged }: { item: PoolItem; onPoolChanged: () => void }) {
  return (
    <li>
      <Card flush className="relative isolate overflow-hidden motion-safe:animate-fade-up">
        <div aria-hidden="true" className="h-1.5 bg-warning-400" />
        <div className="p-5">
          <p className="text-caption font-semibold text-muted">Tutar</p>
          <p className="mt-0.5 font-display text-[2rem] font-extrabold leading-tight tabular-nums text-ink">{formatPriceTl(item.amountMinor)}</p>
          <p className="mt-4 flex items-center gap-1.5 border-t border-dashed border-line pt-4 text-sm text-ink">
            <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-accent" />
            Talep tarihi: {formatRequestDay(item.requestedOn)}
          </p>
          <DonateAction item={item} onPoolChanged={onPoolChanged} />
        </div>
      </Card>
    </li>
  )
}

// "Bu talebi destekle" on a pool card (WBS-13.2), with one confirmation step.
// Starts the donor payment (WBS-13.1) and sends the browser to the payment page.
// The request ID is used only in the API path; it is never shown.
function DonateAction({ item, onPoolChanged }: { item: PoolItem; onPoolChanged: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const action = useAction()
  const amount = formatPriceTl(item.amountMinor)

  return (
    <div className="mt-4 space-y-3">
      {!confirm ? (
        <Button className="w-full" aria-label={`Bu talebi destekle (${amount})`} onClick={() => setConfirm(true)}>
          <HandHeart aria-hidden="true" />
          Bu talebi destekle
        </Button>
      ) : (
        <div className="rounded-2xl border border-warning-line bg-warning-soft p-4 motion-safe:animate-fade-in">
          <p className="text-sm font-semibold text-warning-fg">Destek tutarı: {amount}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink">
            <li>Kimliğin talep sahibine ve sürücüye gösterilmez. Sen de onları ve yolculuk bilgisini görmezsin.</li>
            <li>Ödeme tamamlanmazsa kartından ücret alınmaz ve talep havuza geri döner.</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              loading={action.busy}
              onClick={() => {
                void action.run(async () => {
                  const { paymentPageUrl } = await contentRequest<{ paymentId: string; paymentPageUrl: string }>(
                    `/funding-requests/${encodeURIComponent(item.id)}/fund`,
                    { method: 'POST' },
                  )
                  if (!/^https?:\/\//.test(paymentPageUrl)) throw new Error('Invalid payment page URL')
                  window.location.assign(paymentPageUrl)
                })
              }}
            >
              {!action.busy && <CreditCard aria-hidden="true" />}
              Ödemeye geç
            </Button>
            <Button variant="secondary" disabled={action.busy} onClick={() => setConfirm(false)}>Vazgeç</Button>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-caption text-muted">
            <LockKeyhole aria-hidden="true" className="size-3.5 shrink-0" />
            Güvenli ödeme sayfasına yönlendirilirsin
          </p>
        </div>
      )}
      {action.error && (
        <>
          <Alert variant="error" title="Ödeme başlatılamadı">{action.error}</Alert>
          <Button variant="ghost" className="w-full" onClick={onPoolChanged}>
            <RefreshCw aria-hidden="true" />
            Havuzu yenile
          </Button>
        </>
      )}
    </div>
  )
}

// The student's own requests, newest first, with their trip. Only an OPEN request can be cancelled.
export function MyFundingRequests() {
  const list = useResource<{ requests: OwnFundingRequest[] }>('/funding-requests/mine')
  return (
    <section aria-labelledby="my-requests-heading" className="space-y-5">
      <h2 id="my-requests-heading" className="text-title-lg text-ink">Taleplerim</h2>
      {list.loading && <TicketListSkeleton />}
      <ResourceState {...list} loading={false} />
      {list.data && !list.data.requests.length && (
        <EmptyState
          icon={<HandHeart />}
          title="Henüz askıda bilet talebin yok."
          description="Bir yolculuğun sayfasından “Askıda bilet iste” ile talep oluşturabilirsin."
          action={<LinkButton to="/yolculuklar" variant="secondary">Yolculuk ara</LinkButton>}
        />
      )}
      {list.data && list.data.requests.length > 0 && (
        <div className="grid gap-3">
          {list.data.requests.map(request => {
            const status = fundingStatusLabel[request.status]
            return (
              <Card key={request.id} flush className="flex flex-wrap items-center gap-4 p-4 motion-safe:animate-fade-up sm:flex-nowrap sm:p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-title-sm">
                      <Link className="text-ink underline decoration-line-strong/50 decoration-2 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent" to={`/yolculuklar/${request.trip.id}`}>
                        {request.trip.originCity.name} → {request.trip.destinationCity.name}
                      </Link>
                    </h3>
                    <Badge tone={status.tone} dot>{status.label}</Badge>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-caption text-muted"><CalendarClock aria-hidden="true" className="size-3.5 shrink-0" />Kalkış: {formatDateTime(request.trip.departureAt)}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-caption text-muted"><Hourglass aria-hidden="true" className="size-3.5 shrink-0" />Talep: {formatDateTime(request.createdAt)}</p>
                </div>
                <p className="font-display text-xl font-extrabold tabular-nums text-ink">{formatPriceTl(request.amountMinor)}</p>
                {request.status === 'OPEN' && <CancelRequestButton requestId={request.id} onCancelled={list.reload} className="w-full sm:w-auto" />}
              </Card>
            )
          })}
        </div>
      )}
    </section>
  )
}
