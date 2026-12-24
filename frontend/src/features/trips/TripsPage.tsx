import { ReportButton } from '../content/ReportButton'
import { useId, useState, type ReactNode } from 'react'
import { Link, NavLink, Route, Routes, useMatch, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  Armchair,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Clock,
  Compass,
  History,
  Hourglass,
  LogOut,
  MapPin,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  Route as RouteIcon,
  Search,
  ShieldCheck,
  Ticket,
  Wallet,
  XCircle,
} from 'lucide-react'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { buttonClasses } from '../../components/ui/buttonStyles'
import { Card } from '../../components/ui/Card'
import { cx } from '../../components/ui/cx'
import { EmptyState } from '../../components/ui/EmptyState'
import { Form } from '../../components/ui/Form'
import { Input, Select, Textarea } from '../../components/ui/FormControls'
import { LinkButton } from '../../components/ui/LinkButton'
import { ResourceState } from '../content/ContentControls'
import { StudentSignIn } from '../content/StudentSignIn'
import { useAction, useResource } from '../content/hooks'
import { clearStudentSession, contentRequest, useStudentSession } from '../content/session'
import { MyBookingsList } from '../bookings/BookingScreens'
import { PaymentResultPage } from '../payments/PaymentResultPage'
import { RideHistoryScreen } from '../rides/RideHistoryScreen'
import { SeatActions } from '../waitlist/WaitlistScreens'
import { formatDate, formatDateParts, formatDateTime, formatPriceTl, formatTime, relativeDay } from './format'
import type { City, TripDetailItem, TripItem } from './tripTypes'
import { FullBadge, Perforation, RatingStars, RouteLine, SeatMeter, StatusBadge, TicketListSkeleton, TripDetailSkeleton } from './TripVisuals'

const ISTANBUL_CITY_CODE = 34

/** Quick-pick chips: they only fill the local search form. */
const POPULAR_ROUTES: { origin: City; destination: City }[] = [
  { origin: { code: 34, name: 'İstanbul' }, destination: { code: 6, name: 'Ankara' } },
  { origin: { code: 35, name: 'İzmir' }, destination: { code: 34, name: 'İstanbul' } },
  { origin: { code: 34, name: 'İstanbul' }, destination: { code: 16, name: 'Bursa' } },
  { origin: { code: 41, name: 'Kocaeli' }, destination: { code: 34, name: 'İstanbul' } },
  { origin: { code: 34, name: 'İstanbul' }, destination: { code: 26, name: 'Eskişehir' } },
]

function validateRoutePair(originCode: number, destinationCode: number): string {
  if (!originCode || !destinationCode) {
    return 'Başlangıç ve varış şehri seçilmelidir.'
  }
  if (originCode === destinationCode) {
    return 'Başlangıç ve varış şehri aynı olamaz.'
  }
  if (originCode !== ISTANBUL_CITY_CODE && destinationCode !== ISTANBUL_CITY_CODE) {
    return 'Yolculuğun başlangıç veya varış şehirlerinden biri İstanbul (34) olmalıdır.'
  }
  return ''
}

const tabClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[0.625rem] px-3.5 text-sm font-semibold transition-[background-color,color,box-shadow] duration-150 sm:px-4 [&>svg]:size-4',
    isActive ? 'bg-card text-ink shadow-elev-1 ring-1 ring-line' : 'text-muted hover:bg-card/60 hover:text-ink',
  )

function TripsNav() {
  return (
    <nav aria-label="Yol arkadaşlığı menüsü" className="mb-8 flex flex-wrap items-center gap-3 sm:mb-10">
      <div className="flex max-w-full gap-1 overflow-x-auto rounded-control bg-subtle p-1 ring-1 ring-inset ring-line">
        <NavLink to="/yolculuklar" end className={tabClass}><Search aria-hidden="true" />Yolculuk ara</NavLink>
        <NavLink to="/yolculuklar/benim" className={tabClass}><RouteIcon aria-hidden="true" />Yolculuklarım</NavLink>
        <NavLink to="/yolculuklar/rezervasyonlarim" className={tabClass}><Ticket aria-hidden="true" />Rezervasyonlarım</NavLink>
        <NavLink to="/yolculuklar/gecmis" className={tabClass}><History aria-hidden="true" />Geçmişim</NavLink>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        <NavLink
          to="/yolculuklar/yeni"
          className={({ isActive }) => buttonClasses('primary', isActive ? 'ring-4 ring-mint' : '')}
        >
          <Plus aria-hidden="true" />Yolculuk yayınla
        </NavLink>
        <Button variant="ghost" onClick={clearStudentSession}><LogOut aria-hidden="true" />Çıkış yap</Button>
      </div>
    </nav>
  )
}

export function TripsPage() {
  const session = useStudentSession()
  // The payment result page also opens without login: coming back from the payment page reloads the app.
  const paymentResult = useMatch('/yolculuklar/odeme/sonuc')
  return (
    <PageLayout title="Yol arkadaşlığı" description="İstanbul’a giden ya da İstanbul’dan yola çıkan İTÜ’lülerle yolunu paylaş.">
      {!session ? (
        paymentResult ? <PaymentResultPage /> : <StudentSignIn />
      ) : (
        <>
          <TripsNav />
          <Routes>
            <Route index element={<TripSearch />} />
            <Route path="benim" element={<MyTripsList />} />
            <Route path="rezervasyonlarim" element={<MyBookingsList />} />
            <Route path="gecmis" element={<RideHistoryScreen />} />
            <Route path="odeme/sonuc" element={<PaymentResultPage />} />
            <Route path="yeni" element={<TripEditor />} />
            <Route path=":tripId/duzenle" element={<EditTrip />} />
            <Route path=":tripId" element={<TripDetail />} />
            <Route path="*" element={<Alert variant="error" title="Sayfa bulunamadı" />} />
          </Routes>
        </>
      )}
    </PageLayout>
  )
}

function CancelTripAction({ onCancel }: { onCancel: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false)
  const action = useAction()

  return (
    <div className="space-y-3">
      {!confirm ? (
        <Button variant="danger" onClick={() => setConfirm(true)}><XCircle aria-hidden="true" />Yolculuğu iptal et</Button>
      ) : (
        <div className="rounded-2xl border border-danger-line bg-danger-soft p-4 motion-safe:animate-fade-in">
          <p className="flex gap-2.5 text-sm leading-relaxed text-ink">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-danger-solid" />
            Bu yolculuk iptal edilecek ve aktif rezervasyonlar sonlandırılacak. Devam edilsin mi?
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="danger" loading={action.busy} onClick={() => { void action.run(onCancel) }}>İptali onayla</Button>
            <Button variant="secondary" disabled={action.busy} onClick={() => setConfirm(false)}>Vazgeç</Button>
          </div>
        </div>
      )}
      {action.error && <Alert variant="error" title="Yolculuk iptal edilemedi">{action.error}</Alert>}
    </div>
  )
}

function CompleteRideAction({ onComplete }: { onComplete: () => Promise<void> }) {
  const action = useAction()

  return (
    <div className="space-y-3">
      <Button loading={action.busy} onClick={() => { void action.run(onComplete) }}>
        {!action.busy && <CircleCheck aria-hidden="true" />}
        Yolculuk tamamlandı
      </Button>
      {action.error && <Alert variant="error" title="Yolculuk tamamlanamadı">{action.error}</Alert>}
    </div>
  )
}

function DriverTripControls({
  trip,
  onCompleted,
  onCancelled,
  className = 'mt-5 pt-5',
}: {
  trip: TripItem
  onCompleted: () => void
  onCancelled: () => void
  className?: string
}) {
  const hasDeparted = new Date(trip.departureAt).getTime() <= Date.now()

  if (trip.status === 'PUBLISHED' && !hasDeparted) {
    return (
      <div className={cx('flex flex-wrap items-start gap-3 border-t border-line', className)}>
        <LinkButton to={`/yolculuklar/${trip.id}/duzenle`} variant="secondary">
          <Pencil aria-hidden="true" />Yolculuğu düzenle
        </LinkButton>
        <CancelTripAction onCancel={async () => {
          await contentRequest(`/trips/${trip.id}/cancel`, { method: 'POST' })
          onCancelled()
        }} />
      </div>
    )
  }

  if (trip.status === 'PUBLISHED' && hasDeparted) {
    if (!trip.driverCompletedAt) {
      return (
        <div className={cx('flex flex-wrap items-center justify-between gap-3 border-t border-line', className)}>
          <p className="text-sm text-muted">
            Yolculuk kalkış saati geçti. Bitişi onayladığınızda yolcuların onayıyla yolculuk kapanır.
          </p>
          <CompleteRideAction onComplete={async () => {
            await contentRequest(`/trips/${trip.id}/complete`, { method: 'POST' })
            onCompleted()
          }} />
        </div>
      )
    }
    return (
      <div className={cx('border-t border-line', className)}>
        <p className="flex items-start gap-2 rounded-control bg-info-soft px-3.5 py-2.5 text-sm text-info-fg ring-1 ring-inset ring-info-line">
          <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-info-solid" />
          <span>Sürücü onayı verildi. Yolcu onayları tamamlandığında (veya kalkıştan 48 saat sonra otomatik) yolculuk kapanır.</span>
        </p>
      </div>
    )
  }

  if (trip.status === 'COMPLETED') {
    return (
      <div className={cx('border-t border-line', className)}>
        <p className="flex items-start gap-2 rounded-control bg-success-soft px-3.5 py-2.5 text-sm font-medium text-success-fg ring-1 ring-inset ring-success-line">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-solid" />
          <span>{trip.driverCompletedAt ? `Yolculuk tamamlandı (${formatDateTime(trip.driverCompletedAt)}).` : 'Yolculuk tamamlandı.'}</span>
        </p>
      </div>
    )
  }

  return null
}

function CityOptions({ cities }: { cities: City[] | undefined }) {
  return (
    <>
      <option value="">Şehir seçin</option>
      {cities?.map((city) => (
        <option key={city.code} value={city.code}>{city.name}</option>
      ))}
    </>
  )
}

function TripSearch() {
  const cities = useResource<{ cities: City[] }>('/cities')
  const [params, setParams] = useSearchParams()

  const paramOrigin = params.get('originCityCode') ?? ''
  const paramDestination = params.get('destinationCityCode') ?? ''
  const paramDate = params.get('date') ?? ''

  const [originCityCode, setOriginCityCode] = useState(paramOrigin || String(ISTANBUL_CITY_CODE))
  const [destinationCityCode, setDestinationCityCode] = useState(paramDestination)
  const [dateFilter, setDateFilter] = useState(paramDate)
  const [searchError, setSearchError] = useState('')

  const activeRouteValid =
    Boolean(paramOrigin && paramDestination) && !validateRoutePair(Number(paramOrigin), Number(paramDestination))

  const searchQuery = activeRouteValid
    ? `/trips?${new URLSearchParams({
        originCityCode: paramOrigin,
        destinationCityCode: paramDestination,
        ...(paramDate ? { date: paramDate } : {}),
      })}`
    : ''

  return (
    <div className="space-y-8">
      <Card flush className="overflow-hidden">
        <div className="relative isolate overflow-hidden bg-brand-hero px-5 pb-6 pt-6 text-white sm:px-7 sm:pt-7">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full border-[18px] border-white/5" />
          <h2 className="font-display text-title-lg text-white">Yolculuk ara</h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-white/80">Her yolculuk İstanbul’dan başlar ya da İstanbul’da biter.</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-eyebrow uppercase text-mint">Popüler</span>
            {POPULAR_ROUTES.map(({ origin, destination }) => (
              <button
                key={`${origin.code}-${destination.code}`}
                type="button"
                aria-label={`Hızlı seçim: ${origin.name} – ${destination.name}`}
                onClick={() => {
                  const nextOrigin = String(origin.code)
                  const nextDestination = String(destination.code)
                  setOriginCityCode(nextOrigin)
                  setDestinationCityCode(nextDestination)
                  setSearchError('')
                  setParams({
                    originCityCode: nextOrigin,
                    destinationCityCode: nextDestination,
                    ...(dateFilter ? { date: dateFilter } : {}),
                  })
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-mint hover:text-brand-900 hover:ring-mint"
              >
                <span>{origin.name}</span>
                <ArrowRight aria-hidden="true" className="size-3.5 opacity-70" />
                <span>{destination.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 sm:p-7">
          {cities.loading && <p role="status" className="sr-only">Yükleniyor…</p>}
          <ResourceState loading={false} error={cities.error} reload={cities.reload} />
          <Form
            aria-label="Yolculuk arama"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              const routeError = validateRoutePair(Number(originCityCode), Number(destinationCityCode))
              if (routeError) {
                setSearchError(routeError)
                return
              }
              setSearchError('')
              setParams({
                originCityCode,
                destinationCityCode,
                ...(dateFilter ? { date: dateFilter } : {}),
              })
            }}
          >
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,0.8fr)_auto] lg:items-end lg:gap-3">
              <Select label="Başlangıç şehri" value={originCityCode} onChange={(e) => setOriginCityCode(e.target.value)} required>
                <CityOptions cities={cities.data?.cities} />
              </Select>
              <div className="-my-1 flex justify-end lg:my-0">
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Başlangıç ve varış şehirlerini yer değiştir"
                  className="rounded-full"
                  onClick={() => {
                    setOriginCityCode(destinationCityCode)
                    setDestinationCityCode(originCityCode)
                  }}
                >
                  <ArrowLeftRight aria-hidden="true" className="rotate-90 motion-safe:transition-transform lg:rotate-0" />
                </Button>
              </div>
              <Select label="Varış şehri" value={destinationCityCode} onChange={(e) => setDestinationCityCode(e.target.value)} required>
                <CityOptions cities={cities.data?.cities} />
              </Select>
              <Input label="Tarih (isteğe bağlı)" type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
              <Button type="submit" disabled={!cities.data} className="mt-2 w-full lg:mt-0 lg:w-auto">
                <Search aria-hidden="true" />Yolculuk ara
              </Button>
            </div>
            {searchError && <Alert variant="error" title="Arama yapılamadı">{searchError}</Alert>}
          </Form>
        </div>
      </Card>

      {searchQuery ? (
        <TripSearchResults path={searchQuery} />
      ) : (
        <EmptyState
          icon={<Compass />}
          title="Aramak için başlangıç ve varış şehrini seçin."
          description="Tarih seçmezsen o güzergâhtaki tüm yaklaşan yolculuklar listelenir."
        />
      )}
    </div>
  )
}

function PriceStub({ label, priceMinor, children }: { label: string; priceMinor: number; children?: ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-4 bg-subtle/60 p-5 sm:w-52 sm:p-6">
      <p>
        <span className="block text-caption font-semibold text-muted">{label}</span>
        <span className="mt-0.5 block font-display text-title-lg tabular-nums text-ink">{formatPriceTl(priceMinor)}</span>
      </p>
      {children}
    </div>
  )
}

function TripTicket({ trip }: { trip: TripItem }) {
  const dayLabel = relativeDay(trip.departureAt)
  return (
    <Card flush interactive className="group relative flex flex-col overflow-hidden sm:flex-row">
      <div className="min-w-0 flex-1 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand" icon={<CalendarDays />}>{dayLabel ? `${dayLabel} · ` : ''}{formatDate(trip.departureAt)}</Badge>
          {trip.isFull && <FullBadge />}
        </div>
        <h3 className="mt-3 text-title text-ink">
          <Link
            className="rounded-sm after:absolute after:inset-0 after:content-[''] hover:text-accent"
            to={`/yolculuklar/${trip.id}`}
          >
            {trip.originCity.name} → {trip.destinationCity.name}
          </Link>
        </h3>
        <div className="mt-4 flex items-center gap-4">
          <span aria-hidden="true" className="font-display text-[2rem] font-extrabold leading-none tracking-tight tabular-nums text-ink">{formatTime(trip.departureAt)}</span>
          <RouteLine originCode={trip.originCity.code} destinationCode={trip.destinationCity.code} className="flex-1" />
        </div>
        <p className="mt-3 text-caption text-muted">Kalkış: {formatDateTime(trip.departureAt)}</p>
        {trip.description && <p className="mt-3 line-clamp-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/85">{trip.description}</p>}
        <div className="mt-4 flex items-center gap-2.5">
          <Avatar name={trip.driver.displayName} size="sm" />
          <p className="text-sm text-muted">
            Sürücü: <Link className="relative z-10 font-semibold text-accent underline-offset-4 hover:underline" to={`/profil/${trip.driver.id}`}>{trip.driver.displayName}</Link>
          </p>
        </div>
      </div>
      <Perforation />
      <PriceStub label="Ücret" priceMinor={trip.priceMinor}>
        <div className="space-y-2">
          <SeatMeter capacity={trip.seatCapacity} occupied={trip.occupiedSeats} />
          <p className="text-sm font-semibold text-ink">{trip.freeSeats} / {trip.seatCapacity} boş koltuk</p>
          <span aria-hidden="true" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">
            Detaylar <ArrowRight className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
          </span>
        </div>
      </PriceStub>
    </Card>
  )
}

function TripSearchResults({ path }: { path: string }) {
  const results = useResource<{ trips: TripItem[] }>(path)

  return (
    <div className="space-y-4">
      {results.loading && <TicketListSkeleton />}
      <ResourceState loading={false} error={results.error} reload={results.reload} />
      {results.data && (
        <>
          {!results.data.trips.length ? (
            <EmptyState
              icon={<MapPin />}
              title="Seçilen kriterlere uygun yolculuk bulunamadı."
              description="Tarihi boş bırakmayı ya da yakın bir şehirden aramayı deneyebilirsin."
            />
          ) : (
            <p className="text-sm font-semibold text-muted">{results.data.trips.length} yolculuk bulundu</p>
          )}
          <div className="grid gap-4">
            {results.data.trips.map((trip) => (
              <TripTicket key={trip.id} trip={trip} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function InfoTile({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-subtle/50 p-4">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-accent ring-1 ring-line [&>svg]:size-4">{icon}</span>
      <div className="min-w-0 text-sm text-ink">{children}</div>
    </div>
  )
}

function TripDetail() {
  const { tripId } = useParams()
  const detail = useResource<{ trip: TripDetailItem }>(`/trips/${tripId}`)
  const session = useStudentSession()
  const navigate = useNavigate()

  if (!detail.data) return detail.loading ? <TripDetailSkeleton /> : <ResourceState {...detail} />

  const trip = detail.data.trip
  const isDriver = trip.driver.id === session?.user.id
  const summary = trip.driver.ratingSummary

  return (
    <div className="grid gap-6 motion-safe:animate-fade-up lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <Card flush className="overflow-hidden lg:col-start-1 lg:row-start-1">
        <div className="relative isolate bg-brand-hero p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={trip.status} />
            {trip.isFull && <FullBadge />}
          </div>
          <h2 className="mt-4 font-display text-title-lg text-white sm:text-[2.25rem] sm:leading-tight">{trip.originCity.name} → {trip.destinationCity.name}</h2>
          <div className="mt-6 flex items-center gap-4">
            <div aria-hidden="true" className="shrink-0">
              <span className="block font-display text-[2.5rem] font-extrabold leading-none tracking-tight tabular-nums">{formatTime(trip.departureAt)}</span>
              <span className="mt-1 block text-sm text-white/75">{formatDate(trip.departureAt)}</span>
            </div>
            <RouteLine inverted originCode={trip.originCity.code} destinationCode={trip.destinationCity.code} className="flex-1" />
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <InfoTile icon={<Clock />}>
            <p>Kalkış: {formatDateTime(trip.departureAt)}</p>
          </InfoTile>

          <div className="mt-8 grid gap-8 sm:grid-cols-2">
            <section>
              <h3 className="flex items-center gap-2 font-bold"><MessageSquareText aria-hidden="true" className="size-4 text-accent" />Açıklama</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/85">{trip.description || 'Sürücü açıklama eklemedi.'}</p>
            </section>
            <section>
              <h3 className="flex items-center gap-2 font-bold"><Phone aria-hidden="true" className="size-4 text-accent" />İletişim</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/85">{trip.contactDetails || 'Sürücü iletişim bilgisi paylaşmadı.'}</p>
            </section>
          </div>

          {isDriver && (
            <DriverTripControls
              trip={trip}
              className="mt-8 pt-6"
              onCompleted={() => { detail.reload() }}
              onCancelled={() => { navigate('/yolculuklar/benim') }}
            />
          )}

          {!isDriver && (
            <div className="mt-6">
              <ReportButton key={trip.id} targetType="TRIP" targetId={trip.id} label="Yolculuğu bildir" />
            </div>
          )}
        </div>
      </Card>

      <aside aria-label="Rezervasyon" className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <Card className="space-y-5">
          <p>
            <span className="block text-caption font-semibold text-muted">Koltuk başı ücret: </span>
            <span className="mt-0.5 block font-display text-[2.25rem] font-extrabold leading-tight tabular-nums text-ink">{formatPriceTl(trip.priceMinor)}</span>
          </p>
          <div className="space-y-2 rounded-2xl bg-subtle/60 p-4">
            <div className="flex items-center gap-2 text-accent"><Armchair aria-hidden="true" className="size-4" /><SeatMeter capacity={trip.seatCapacity} occupied={trip.occupiedSeats} /></div>
            <p className="text-sm font-semibold text-ink">{trip.freeSeats} / {trip.seatCapacity} boş koltuk</p>
          </div>
          {!isDriver && trip.status === 'PUBLISHED' && <SeatActions tripId={trip.id} isFull={trip.isFull} priceMinor={trip.priceMinor} />}
          {isDriver && <p className="text-sm text-muted">Bu yolculuğun sürücüsü sensin.</p>}
          {!isDriver && trip.status !== 'PUBLISHED' && <p className="text-sm text-muted">Bu yolculuk artık rezervasyona açık değil.</p>}
          <p className="flex items-start gap-2 border-t border-line pt-4 text-caption leading-relaxed text-muted">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-solid" />
            Ödeme, yolculuk tamamlanana kadar güvende tutulur.
          </p>
        </Card>
      </aside>

      <Card className="lg:col-start-1 lg:row-start-2">
        <h3 className="text-title text-ink">Sürücü bilgileri</h3>
        <div className="mt-5 flex items-center gap-4">
          <Avatar name={trip.driver.displayName} size="xl" />
          <div className="min-w-0">
            <p className="font-semibold"><Link className="text-title-sm text-accent underline-offset-4 hover:underline" to={`/profil/${trip.driver.id}`}>{trip.driver.displayName}</Link></p>
            {summary.ratingCount > 0 && summary.averageScore !== null && (
              <RatingStars score={summary.averageScore} className="mt-1" />
            )}
          </div>
        </div>
        <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-muted">{trip.driver.bio || 'Sürücü henüz biyografi eklemedi.'}</p>

        {!isDriver && <div className="mt-4">
          <ReportButton key={trip.driver.id} targetType="USER" targetId={trip.driver.id} label="Sürücüyü bildir" />
        </div>}

        <h4 className="mt-8 font-bold">Değerlendirmeler</h4>
        {summary.ratingCount > 0 && summary.averageScore !== null ? (
          <div className="mt-3 space-y-4">
            <p className="text-sm font-semibold">
              Ortalama puan: {summary.averageScore.toFixed(1)} / 5 ({summary.ratingCount} değerlendirme)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {trip.driver.ratings.map((rating, index) => (
                <div key={`${rating.createdAt}-${index}`} className="rounded-2xl border border-line bg-subtle/40 p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">{rating.score} / 5</p>
                    <RatingStars score={rating.score} />
                  </div>
                  {rating.review && <p className="mt-2 whitespace-pre-wrap leading-relaxed text-ink/85">{rating.review}</p>}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">Henüz görünür değerlendirme yok.</p>
        )}
      </Card>
    </div>
  )
}

function DateBlock({ value }: { value: string }) {
  const { day, month, weekday } = formatDateParts(value)
  return (
    <div aria-hidden="true" className="grid w-16 shrink-0 place-items-center rounded-2xl bg-brand-800 py-2.5 text-center text-white">
      <span className="text-eyebrow uppercase text-mint">{month}</span>
      <span className="font-display text-2xl font-extrabold leading-none tabular-nums">{day}</span>
      <span className="mt-0.5 text-xs text-white/70">{weekday}</span>
    </div>
  )
}

function MyTripsList() {
  const list = useResource<{ trips: TripItem[] }>('/trips/mine')

  return (
    <div className="space-y-5">
      <h2 className="text-title text-ink">Yolculuklarım</h2>
      <ResourceState {...list} />
      {list.data && (
        <>
          {!list.data.trips.length && (
            <EmptyState icon={<RouteIcon />} title="Henüz yayınladığınız bir yolculuk yok." description="Yayınladığın yolculuklar burada listelenir." />
          )}
          <div className="grid gap-4">
            {list.data.trips.map((trip) => (
              <Card key={trip.id} className={cx(trip.status !== 'PUBLISHED' && 'bg-subtle/40')}>
                <div className="flex gap-4 sm:gap-5">
                  <DateBlock value={trip.departureAt} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-title-sm text-ink sm:text-title">
                        <Link className="hover:text-accent" to={`/yolculuklar/${trip.id}`}>
                          {trip.originCity.name} → {trip.destinationCity.name}
                        </Link>
                      </h3>
                      <StatusBadge status={trip.status} />
                    </div>
                    <p className="mt-1.5 text-sm text-muted">
                      Kalkış: {formatDateTime(trip.departureAt)} · Ücret: {formatPriceTl(trip.priceMinor)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <SeatMeter capacity={trip.seatCapacity} occupied={trip.occupiedSeats} />
                      <p className="text-sm text-muted">
                        Boş koltuk: {trip.freeSeats} / {trip.seatCapacity}{trip.isFull ? ' · Dolu' : ''}
                      </p>
                    </div>
                    {trip.description && <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed">{trip.description}</p>}
                    {trip.contactDetails && (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted">İletişim: {trip.contactDetails}</p>
                    )}
                  </div>
                </div>
                <DriverTripControls
                  trip={trip}
                  className="mt-5 pt-5"
                  onCompleted={() => { list.reload() }}
                  onCancelled={() => { list.reload() }}
                />
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function EditTrip() {
  const { tripId } = useParams()
  const detail = useResource<{ trip: TripItem }>(`/trips/${tripId}`)
  const session = useStudentSession()

  if (!detail.data) return <ResourceState {...detail} />
  if (detail.data.trip.driver.id !== session?.user.id) {
    return <Alert variant="error" title="Bu yolculuğu düzenleme yetkiniz yok" />
  }
  if (detail.data.trip.status !== 'PUBLISHED') {
    return (
      <Alert variant="error" title="Bu yolculuk düzenlenemez">
        Yalnızca yayında olan gelecekteki yolculuklar düzenlenebilir.
      </Alert>
    )
  }

  return <TripEditor key={detail.data.trip.id} trip={detail.data.trip} />
}

function FormSection({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <div role="group" aria-labelledby={titleId} className="grid gap-4 border-t border-line pt-6 first:border-t-0 first:pt-0">
      <p id={titleId} className="flex items-center gap-3 text-sm font-bold text-ink">
        <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-brand-soft font-mono text-xs text-brand-fg ring-1 ring-inset ring-brand-line">{step}</span>
        {title}
      </p>
      {children}
    </div>
  )
}

/** Live preview of the ticket being published. Decorative; the form is the source of truth. */
function EditorPreview({ origin, destination, date, time, seats, priceTl }: { origin?: City; destination?: City; date: string; time: string; seats: number; priceTl: string }) {
  const price = Number(priceTl)
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date)
  return (
    <div aria-hidden="true" className="lg:sticky lg:top-24">
      <p className="mb-3 text-eyebrow uppercase text-muted">Önizleme</p>
      <div className="overflow-hidden rounded-card border border-line bg-card shadow-elev-2">
        <div className="bg-brand-hero p-5 text-white">
          <p className="text-eyebrow uppercase text-mint">Yayında</p>
          <p className="mt-2 font-display text-title text-white">{origin?.name ?? 'Başlangıç'} – {destination?.name ?? 'Varış'}</p>
          <RouteLine inverted originCode={origin?.code} destinationCode={destination?.code} className="mt-4" />
        </div>
        <div className="grid grid-cols-2 gap-4 p-5">
          <div>
            <p className="text-caption text-muted">Tarih</p>
            <p className="mt-0.5 font-semibold">{validDate ? formatDate(`${date}T12:00:00.000Z`) : '—'}</p>
          </div>
          <div>
            <p className="text-caption text-muted">Saat</p>
            <p className="mt-0.5 font-semibold tabular-nums">{time || '—'}</p>
          </div>
          <div>
            <p className="text-caption text-muted">Koltuk</p>
            <SeatMeter capacity={Math.max(1, Math.min(50, Number.isInteger(seats) ? seats : 1))} occupied={0} className="mt-1.5" />
          </div>
          <div>
            <p className="text-caption text-muted">Kişi başı</p>
            <p className="mt-0.5 font-display text-title-sm tabular-nums">{Number.isFinite(price) && price > 0 ? `₺${price.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}` : '—'}</p>
          </div>
        </div>
      </div>
      <p className="mt-3 flex items-start gap-2 text-caption leading-relaxed text-muted">
        <Wallet className="mt-0.5 size-4 shrink-0" />
        Yolcuların ödemesi yolculuk tamamlandığında sana aktarılır.
      </p>
    </div>
  )
}

function toLocalDateInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function toLocalTimeInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function parseLocalDateTime(dateValue: string, timeValue: string): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue)
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeValue)
  if (!dateMatch || !timeMatch) return null
  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const day = Number(dateMatch[3])
  const hour = Number(timeMatch[1])
  const minute = Number(timeMatch[2])
  const parsed = new Date(year, month - 1, day, hour, minute, 0, 0)
  if (
    Number.isNaN(parsed.getTime())
    || parsed.getFullYear() !== year
    || parsed.getMonth() !== month - 1
    || parsed.getDate() !== day
    || parsed.getHours() !== hour
    || parsed.getMinutes() !== minute
  ) {
    return null
  }
  return parsed
}

function TripEditor({ trip }: { trip?: TripItem }) {
  const cities = useResource<{ cities: City[] }>('/cities')
  const initialDate = trip ? toLocalDateInput(trip.departureAt) : ''
  const initialTime = trip ? toLocalTimeInput(trip.departureAt) : ''
  const initialPriceTl = trip ? String(trip.priceMinor / 100) : ''

  const [originCityCode, setOriginCityCode] = useState(trip ? String(trip.originCity.code) : String(ISTANBUL_CITY_CODE))
  const [destinationCityCode, setDestinationCityCode] = useState(trip ? String(trip.destinationCity.code) : '')
  const [departureDate, setDepartureDate] = useState(initialDate)
  const [departureTime, setDepartureTime] = useState(initialTime)
  const [seatCapacity, setSeatCapacity] = useState(trip ? String(trip.seatCapacity) : '3')
  const [priceTl, setPriceTl] = useState(initialPriceTl)
  const [description, setDescription] = useState(trip?.description ?? '')
  const [contactDetails, setContactDetails] = useState(trip?.contactDetails ?? '')
  const [formError, setFormError] = useState('')

  const action = useAction()
  const navigate = useNavigate()

  const cityList = cities.data?.cities
  const previewOrigin = cityList?.find((city) => String(city.code) === originCityCode)
  const previewDestination = cityList?.find((city) => String(city.code) === destinationCityCode)

  function validateClient(): { origin: number; destination: number; departureAt: string; capacity: number; priceMinor: number } | null {
    const origin = Number(originCityCode)
    const destination = Number(destinationCityCode)
    const routeError = validateRoutePair(origin, destination)
    if (routeError) {
      setFormError(routeError)
      return null
    }
    if (!departureDate || !departureTime) {
      setFormError('Kalkış tarihi ve saati girilmelidir.')
      return null
    }
    const departure = parseLocalDateTime(departureDate, departureTime)
    if (!departure) {
      setFormError('Geçerli bir kalkış tarih ve saati girin.')
      return null
    }
    const capacity = Number(seatCapacity)
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) {
      setFormError('Boş koltuk kapasitesi 1 ile 50 arasında olmalıdır.')
      return null
    }
    const priceMinor = Math.round(Number(priceTl) * 100)
    if (!Number.isFinite(priceMinor) || priceMinor < 1) {
      setFormError('Koltuk başı ücret pozitif olmalıdır.')
      return null
    }
    setFormError('')
    return {
      origin,
      destination,
      departureAt: departure.toISOString(),
      capacity,
      priceMinor,
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <Card>
        <h2 className="mb-6 text-title text-ink">{trip ? 'Yolculuğu düzenle' : 'Yolculuk yayınla'}</h2>
        <ResourceState {...cities} />
        <Form
          onSubmit={(event) => {
            event.preventDefault()
            const parsed = validateClient()
            if (!parsed) return

            void action.run(async () => {
              if (!trip) {
                await contentRequest<{ trip: TripItem }>('/trips', {
                  method: 'POST',
                  body: JSON.stringify({
                    originCityCode: parsed.origin,
                    destinationCityCode: parsed.destination,
                    departureAt: parsed.departureAt,
                    seatCapacity: parsed.capacity,
                    priceMinor: parsed.priceMinor,
                    description: description.trim() || null,
                    contactDetails: contactDetails.trim() || null,
                  }),
                })
              } else {
                const patch: Record<string, unknown> = {
                  seatCapacity: parsed.capacity,
                  description: description.trim() || null,
                  contactDetails: contactDetails.trim() || null,
                }
                if (parsed.origin !== trip.originCity.code) patch.originCityCode = parsed.origin
                if (parsed.destination !== trip.destinationCity.code) patch.destinationCityCode = parsed.destination
                if (departureDate !== initialDate || departureTime !== initialTime) patch.departureAt = parsed.departureAt
                if (parsed.priceMinor !== trip.priceMinor) patch.priceMinor = parsed.priceMinor

                await contentRequest<{ trip: TripItem }>(`/trips/${trip.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify(patch),
                })
              }
              navigate('/yolculuklar/benim')
            })
          }}
        >
          <div className="grid gap-6">
            <FormSection step={1} title="Güzergâh">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Başlangıç şehri" value={originCityCode} onChange={(e) => setOriginCityCode(e.target.value)} required>
                  <CityOptions cities={cityList} />
                </Select>
                <Select label="Varış şehri" value={destinationCityCode} onChange={(e) => setDestinationCityCode(e.target.value)} required>
                  <CityOptions cities={cityList} />
                </Select>
              </div>
              <p className="text-caption text-muted">Başlangıç ya da varış şehrinden biri İstanbul olmalı.</p>
            </FormSection>
            <FormSection step={2} title="Zaman">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Kalkış tarihi" type="date" value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} required />
                <Input label="Kalkış saati" type="time" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} required />
              </div>
            </FormSection>
            <FormSection step={3} title="Koltuk ve ücret">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Boş koltuk kapasitesi" type="number" min={1} max={50} value={seatCapacity} onChange={(e) => setSeatCapacity(e.target.value)} required />
                <Input label="Koltuk başı ücret (TL)" type="number" min="1" step="0.01" value={priceTl} onChange={(e) => setPriceTl(e.target.value)} required />
              </div>
            </FormSection>
            <FormSection step={4} title="Detaylar">
              <Textarea
                label="Yolculuk açıklaması (isteğe bağlı)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
              />
              <Textarea
                label="İletişim bilgisi (isteğe bağlı)"
                hint="Yalnızca doğrulanmış İTÜ öğrencilerine gösterilir."
                value={contactDetails}
                onChange={(e) => setContactDetails(e.target.value)}
                maxLength={250}
                rows={2}
              />
            </FormSection>
          </div>
          <div className="flex flex-wrap gap-3 border-t border-line pt-6">
            <Button type="submit" size="lg" loading={action.busy} disabled={!cities.data}>
              {trip ? 'Değişiklikleri kaydet' : 'Yolculuğu yayınla'}
            </Button>
            <LinkButton to="/yolculuklar/benim" variant="secondary" size="lg">Vazgeç</LinkButton>
          </div>
          {(formError || action.error) && (
            <Alert variant="error" title="Yolculuk kaydedilemedi">{formError || action.error}</Alert>
          )}
        </Form>
      </Card>
      <EditorPreview
        origin={previewOrigin}
        destination={previewDestination}
        date={departureDate}
        time={departureTime}
        seats={Number(seatCapacity)}
        priceTl={priceTl}
      />
    </div>
  )
}
