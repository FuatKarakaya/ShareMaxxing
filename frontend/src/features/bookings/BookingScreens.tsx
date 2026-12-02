import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Ban, CalendarClock, CircleCheck, CreditCard, Hourglass, LockKeyhole, Search, ShieldCheck, Ticket, TriangleAlert } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { LinkButton } from '../../components/ui/LinkButton'
import { cx } from '../../components/ui/cx'
import { ResourceState } from '../content/ContentControls'
import { useAction, useResource } from '../content/hooks'
import { contentRequest } from '../content/session'
import { formatDateTime, formatPriceTl } from '../trips/format'
import { Perforation, RouteLine, TicketListSkeleton } from '../trips/TripVisuals'
import { MyWaitlist } from '../waitlist/WaitlistScreens'
import { BookingStepper, CountdownChip, DrawnCheck, EmptyTicketArt } from './BookingVisuals'
import { BOOKING_TONES } from './bookingTones'
import type { Booking, BookingStatus, PaymentStatus } from './bookingTypes'

const MY_BOOKINGS_PATH = '/yolculuklar/rezervasyonlarim'

const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING_PAYMENT: 'Ödeme bekleniyor',
  CONFIRMED: 'Onaylandı',
  COMPLETED: 'Tamamlandı',
  CANCELLED: 'İptal edildi',
  EXPIRED: 'Süresi doldu',
}

const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  CREATED: 'Ödeme işleniyor',
  PENDING: 'Ödeme işleniyor',
  HELD: 'Ödeme alındı, yolculuk bitene kadar tutuluyor',
  RELEASED: 'Ödeme sürücüye aktarıldı',
  REFUNDED: 'Ödeme iade edildi',
  FAILED: 'Ödeme başarısız',
}

const cardDelays = ['', '[animation-delay:70ms]', '[animation-delay:140ms]', '[animation-delay:210ms]'] as const

// Shown on the trip detail page (WBS-6.2) to passengers when the trip has a free seat.
export function BookSeatAction({ tripId }: { tripId: string }) {
  const action = useAction()
  const navigate = useNavigate()

  return (
    <div className="space-y-3">
      <Button
        size="lg"
        className="group w-full"
        loading={action.busy}
        onClick={() => {
          void action.run(async () => {
            const result = await contentRequest<{ booking: { id: string } }>('/bookings', { method: 'POST', body: JSON.stringify({ tripId }) })
            navigate(MY_BOOKINGS_PATH, { state: { justBookedId: result.booking.id } })
          })
        }}
      >
        Rezervasyon yap
        {!action.busy && <ArrowRight aria-hidden="true" className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:translate-x-0.5" />}
      </Button>
      {action.error && (
        <Alert variant="error" title="Rezervasyon yapılamadı">
          <p>{action.error}</p>
          <p className="mt-2"><Link className="font-semibold text-accent underline underline-offset-2" to={MY_BOOKINGS_PATH}>Rezervasyonlarım</Link></p>
        </Alert>
      )}
    </div>
  )
}

// Starts the payment and sends the browser to the payment page (iyzico, or the local test page).
function PayBookingAction({ bookingId }: { bookingId: string }) {
  const action = useAction()

  return (
    <div className="space-y-3">
      <Button
        className="w-full"
        loading={action.busy}
        onClick={() => {
          void action.run(async () => {
            const { paymentPageUrl } = await contentRequest<{ paymentId: string; paymentPageUrl: string }>('/payments/checkout', {
              method: 'POST',
              body: JSON.stringify({ bookingId }),
            })
            if (!/^https?:\/\//.test(paymentPageUrl)) throw new Error('Invalid payment page URL')
            window.location.assign(paymentPageUrl)
          })
        }}
      >
        <CreditCard aria-hidden="true" />
        Öde
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-caption text-muted">
        <LockKeyhole aria-hidden="true" className="size-3.5" />
        Güvenli ödeme sayfasına yönlendirilirsiniz
      </p>
      {action.error && <Alert variant="error" title="Ödeme başlatılamadı">{action.error}</Alert>}
    </div>
  )
}

function CancelBookingAction({ onCancel }: { onCancel: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false)
  const action = useAction()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const opened = useRef(false)

  useEffect(() => {
    if (confirm) { opened.current = true; cancelRef.current?.focus() }
    else if (opened.current) { opened.current = false; triggerRef.current?.focus() }
  }, [confirm])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !action.busy) { event.stopPropagation(); setConfirm(false) }
  }

  return (
    <div className="space-y-3">
      {!confirm ? (
        <Button ref={triggerRef} variant="danger" className="w-full" onClick={() => setConfirm(true)}>
          <Ban aria-hidden="true" />
          Rezervasyonu iptal et
        </Button>
      ) : (
        <div onKeyDown={onKeyDown} className="rounded-2xl border border-danger-line bg-danger-soft p-4 shadow-elev-1 motion-safe:animate-pop">
          <div className="flex gap-3">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-danger-600 text-white shadow-button">
              <TriangleAlert className="size-[1.125rem]" strokeWidth={2.25} />
            </span>
            <p className="text-sm font-medium leading-relaxed text-danger-fg">Bu rezervasyon iptal edilecek ve koltuğunuz başkasına açılacak. Devam edilsin mi?</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="danger" className="flex-1" loading={action.busy} onClick={() => { void action.run(onCancel) }}>İptali onayla</Button>
            <Button ref={cancelRef} variant="secondary" className="flex-1" disabled={action.busy} onClick={() => setConfirm(false)}>Vazgeç</Button>
          </div>
        </div>
      )}
      {action.error && <Alert variant="error" title="Rezervasyon iptal edilemedi">{action.error}</Alert>}
    </div>
  )
}

function CompleteBookingAction({ onComplete }: { onComplete: () => Promise<void> }) {
  const action = useAction()

  return (
    <div className="space-y-3">
      <Button className="w-full" loading={action.busy} onClick={() => { void action.run(onComplete) }}>
        {!action.busy && <CircleCheck aria-hidden="true" />}
        Yolculuk tamamlandı
      </Button>
      {action.error && <Alert variant="error" title="Yolculuk tamamlanamadı">{action.error}</Alert>}
    </div>
  )
}

function JustBookedBanner() {
  return (
    <div role="status" aria-atomic="true" className="relative isolate overflow-hidden rounded-card bg-brand-hero p-5 text-white shadow-elev-2 motion-safe:animate-fade-up sm:p-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <span className="absolute right-[12%] top-4 size-2 rounded-full bg-mint motion-safe:animate-pop motion-safe:[animation-delay:300ms]" />
        <span className="absolute right-[22%] top-10 size-1.5 rounded-full bg-mint/70 motion-safe:animate-pop motion-safe:[animation-delay:420ms]" />
        <span className="absolute right-[7%] top-14 size-3 rounded-sm bg-mint/40 rotate-12 motion-safe:animate-pop motion-safe:[animation-delay:520ms]" />
        <span className="absolute inset-x-0 bottom-0 h-0.5 bg-route-dash text-mint/30" />
      </div>
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="relative grid size-12 shrink-0 place-items-center rounded-full bg-mint text-brand-900 shadow-elev-2 motion-safe:animate-pop">
          <span className="absolute inset-0 rounded-full bg-mint motion-safe:animate-[beacon_1.4s_cubic-bezier(0,0,0.2,1)_2]" />
          <DrawnCheck className="relative size-6" />
        </span>
        <div className="min-w-0">
          <p className="text-title-sm text-white">Koltuğunuz ayrıldı</p>
          <div className="mt-0.5 text-sm text-white/85">Rezervasyonunuz aşağıdaki listede. Koltuğu kesinleştirmek için 15 dakika içinde ödeme yapın.</div>
        </div>
      </div>
    </div>
  )
}

function BookingTicket({
  booking,
  index,
  onCancel,
  onComplete,
}: {
  booking: Booking
  index: number
  onCancel: () => Promise<void>
  onComplete: () => Promise<void>
}) {
  const { trip } = booking
  const hasDeparted = new Date(trip.departureAt).getTime() <= Date.now()
  const pending = booking.status === 'PENDING_PAYMENT'
  const cancellable = pending || (booking.status === 'CONFIRMED' && !hasDeparted)
  const awaitingCompletion = booking.status === 'CONFIRMED' && hasDeparted
  const completed = booking.status === 'COMPLETED'
  const inactive = booking.status === 'CANCELLED' || booking.status === 'EXPIRED'
  const secured = booking.paymentStatus === 'HELD' || booking.paymentStatus === 'RELEASED'
  const PaymentIcon = secured ? ShieldCheck : CreditCard

  return (
    <Card flush className={cx('flex flex-col overflow-hidden motion-safe:animate-fade-up sm:flex-row', cardDelays[index % cardDelays.length])}>
      <div className="min-w-0 flex-1 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <h3 className="text-title">
            <Link
              className={cx('underline decoration-line-strong/50 decoration-2 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent', inactive ? 'text-muted' : 'text-ink')}
              to={`/yolculuklar/${trip.id}`}
            >
              {trip.originCity.name} → {trip.destinationCity.name}
            </Link>
          </h3>
          <Badge tone={BOOKING_TONES[booking.status]} dot>{STATUS_LABELS[booking.status]}</Badge>
        </div>

        <RouteLine originCode={trip.originCity.code} destinationCode={trip.destinationCity.code} className={cx('mt-4', inactive && 'opacity-50 grayscale')} />

        <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <p className="flex items-center gap-2.5 text-muted">
            <Avatar name={trip.driver.displayName} size="sm" />
            <span className="min-w-0">Sürücü: <Link className="font-semibold text-accent underline-offset-2 hover:underline" to={`/profil/${trip.driver.id}`}>{trip.driver.displayName}</Link></span>
          </p>
          <p className="flex items-center gap-2.5 text-muted">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-subtle text-accent"><CalendarClock className="size-4" /></span>
            Kalkış: {formatDateTime(trip.departureAt)}
          </p>
        </div>

        <p className="mt-3 flex items-start gap-2 text-sm text-muted">
          <PaymentIcon aria-hidden="true" className={cx('mt-0.5 size-4 shrink-0', secured ? 'text-success-solid' : booking.paymentStatus === 'FAILED' ? 'text-danger-solid' : 'text-muted')} />
          Ödeme: {booking.paymentStatus ? PAYMENT_LABELS[booking.paymentStatus] : 'Ödeme yapılmadı'}
        </p>

        {pending && booking.paymentStatus === 'PENDING' && (
          <p className="mt-3 flex items-start gap-2 rounded-control bg-warning-soft px-3 py-2.5 text-sm text-warning-fg ring-1 ring-inset ring-warning-line">
            <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>Önceki ödeme denemesinin sonucu bekleniyor. Az önce ödeme yaptıysanız tekrar ödemeden önce birkaç dakika bekleyip sayfayı yenileyin.</span>
          </p>
        )}

        {awaitingCompletion && !booking.passengerCompletedAt && trip.driverCompletedAt && (
          <p className="mt-3 flex items-start gap-2 rounded-control bg-brand-soft px-3 py-2.5 text-sm text-brand-fg ring-1 ring-inset ring-brand-line">
            <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-solid" />
            <span>Sürücü yolculuğu tamamladı. Onayladığınızda yolculuk tamamlanır.</span>
          </p>
        )}

        {awaitingCompletion && booking.passengerCompletedAt && (
          <p className="mt-3 flex items-start gap-2 rounded-control bg-info-soft px-3 py-2.5 text-sm text-info-fg ring-1 ring-inset ring-info-line">
            <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-info-solid" />
            <span>Yolculuk bitiş onayınız alındı. Sürücü onayı bekleniyor (kalkıştan 48 saat sonra otomatik tamamlanır).</span>
          </p>
        )}

        {completed && (
          <p className="mt-3 flex items-start gap-2 rounded-control bg-success-soft px-3 py-2.5 text-sm font-medium text-success-fg ring-1 ring-inset ring-success-line">
            <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-solid" />
            <span>{booking.completedAt ? `Yolculuk tamamlandı (${formatDateTime(booking.completedAt)}).` : 'Yolculuk tamamlandı.'}</span>
          </p>
        )}

        <BookingStepper status={booking.status} paymentStatus={booking.paymentStatus} className="mt-6" />
      </div>

      <Perforation />

      <div className="flex flex-col gap-4 bg-subtle/60 p-5 sm:w-64 sm:shrink-0 sm:p-6">
        <p>
          <span className="block text-caption font-semibold text-muted">Ücret: </span>
          <span className={cx('mt-0.5 block font-display text-[1.75rem] font-extrabold leading-tight tabular-nums', inactive ? 'text-muted line-through decoration-2' : 'text-ink')}>
            {formatPriceTl(booking.priceMinor)}
          </span>
        </p>
        {pending && (
          <div className="space-y-2">
            <CountdownChip target={booking.reservationExpiresAt} />
            <p className="text-sm leading-relaxed text-ink">
              Koltuğunuz {formatDateTime(booking.reservationExpiresAt)} saatine kadar ayrıldı. Bu süre içinde ödeme tamamlanmazsa rezervasyon düşer.
            </p>
          </div>
        )}
        {cancellable && (
          <div className="mt-auto space-y-3">
            {pending && <PayBookingAction bookingId={booking.id} />}
            <CancelBookingAction onCancel={onCancel} />
          </div>
        )}
        {awaitingCompletion && !booking.passengerCompletedAt && (
          <div className="mt-auto space-y-3">
            <CompleteBookingAction onComplete={onComplete} />
          </div>
        )}
      </div>
    </Card>
  )
}

function EmptyBookings() {
  return (
    <div className="relative isolate flex flex-col items-center overflow-hidden rounded-card border border-dashed border-line-strong/50 bg-card px-6 py-12 text-center motion-safe:animate-fade-in sm:px-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48 bg-mint-glow opacity-80 dark:opacity-20" />
      <EmptyTicketArt />
      <p role="status" className="mt-9 text-title-sm text-ink">Henüz bir rezervasyonunuz yok.</p>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">Gideceğin yöne giden bir yolculuk bul ve koltuğunu ayır.</p>
      <LinkButton to="/yolculuklar" className="mt-6">
        <Search aria-hidden="true" />
        Yolculuk ara
      </LinkButton>
    </div>
  )
}

export function MyBookingsList() {
  const list = useResource<{ bookings: Booking[] }>('/bookings')
  const location = useLocation()
  const justBookedId = (location.state as { justBookedId?: string } | null)?.justBookedId
  // The banner asks for payment, so it is shown only while the new booking still waits for it.
  const justBooked = Boolean(justBookedId && list.data?.bookings.some(booking => booking.id === justBookedId && booking.status === 'PENDING_PAYMENT'))

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-brand-800 text-mint shadow-button"><Ticket className="size-5" /></span>
        <h2 className="text-title-lg text-ink">Rezervasyonlarım</h2>
      </div>
      {justBooked && <JustBookedBanner />}
      {list.loading && <TicketListSkeleton />}
      <ResourceState {...list} loading={false} />
      {list.data && (
        <>
          {!list.data.bookings.length && <EmptyBookings />}
          <div className="grid gap-4">
            {list.data.bookings.map((booking, index) => (
              <BookingTicket
                key={booking.id}
                booking={booking}
                index={index}
                onCancel={async () => {
                  await contentRequest(`/bookings/${booking.id}/cancel`, { method: 'POST' })
                  list.reload()
                }}
                onComplete={async () => {
                  await contentRequest(`/bookings/${booking.id}/complete`, { method: 'POST' })
                  list.reload()
                }}
              />
            ))}
          </div>
        </>
      )}
      <div className="pt-4">
        <MyWaitlist />
      </div>
    </div>
  )
}
