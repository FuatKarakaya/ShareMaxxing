import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CalendarClock,
  CarFront,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  HeartHandshake,
  History,
  ShieldAlert,
  Star,
  UserRound,
  Users,
} from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { LinkButton } from '../../components/ui/LinkButton'
import { cx } from '../../components/ui/cx'
import { ResourceState } from '../content/ContentControls'
import { useResource } from '../content/hooks'
import { formatDateTime, formatPriceTl } from '../trips/format'
import { RouteLine, TicketListSkeleton } from '../trips/TripVisuals'
import { NoShowPanel } from './NoShowPanel'
import { RatingPanel } from './RatingPanel'
import type {
  RideHistoryItem,
  RideHistoryResponse,
  RideHistoryRole,
  RideHistoryStatusFilter,
} from './rideHistoryTypes'

type RoleOption = 'ALL' | RideHistoryRole
type OpenPanelState = { bookingId: string; mode: 'rating' | 'no-show' } | null
type ItemOverride = Partial<
  Pick<RideHistoryItem, 'myRatingSubmitted' | 'bothRated' | 'noShowReportedByMe' | 'canReportNoShow'>
>

const ROLE_OPTIONS: { value: RoleOption; label: string }[] = [
  { value: 'ALL', label: 'Tümü' },
  { value: 'DRIVER', label: 'Sürücü olarak' },
  { value: 'PASSENGER', label: 'Yolcu olarak' },
]

const STATUS_OPTIONS: { value: RideHistoryStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Tüm geçmiş' },
  { value: 'COMPLETED', label: 'Tamamlananlar' },
  { value: 'PAST_CONFIRMED', label: 'Kalkışı geçen onaylılar' },
]

function buildHistoryPath(role: RoleOption, status: RideHistoryStatusFilter, page: number): string {
  const params = new URLSearchParams()
  if (role !== 'ALL') params.set('role', role)
  params.set('status', status)
  if (page > 1) params.set('page', String(page))
  return `/ride-history?${params.toString()}`
}

function SummaryTile({
  label,
  value,
  icon,
  tone = 'default',
}: {
  label: string
  value: number
  icon: React.ReactNode
  tone?: 'default' | 'brand' | 'warning'
}) {
  return (
    <div
      className={cx(
        'flex items-center gap-3.5 rounded-2xl border p-4',
        tone === 'brand'
          ? 'border-brand-line bg-brand-soft/60 text-ink'
          : tone === 'warning'
            ? 'border-warning-line bg-warning-soft/60 text-ink'
            : 'border-line bg-card text-ink',
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          'grid size-10 shrink-0 place-items-center rounded-xl [&>svg]:size-5',
          tone === 'brand'
            ? 'bg-brand-800 text-mint dark:bg-mint dark:text-brand-900'
            : tone === 'warning'
              ? 'bg-warning-soft text-warning-fg ring-1 ring-inset ring-warning-line'
              : 'bg-subtle text-accent ring-1 ring-line',
        )}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-caption text-muted">{label}</p>
        <p className="font-display text-2xl font-bold leading-tight tabular-nums text-ink">
          {value.toLocaleString('tr-TR')}
        </p>
      </div>
    </div>
  )
}

export function RideHistoryScreen() {
  const [searchParams] = useSearchParams()
  const initialBooking = searchParams.get('booking')

  const [role, setRole] = useState<RoleOption>('ALL')
  const [statusFilter, setStatusFilter] = useState<RideHistoryStatusFilter>('ALL')
  const [page, setPage] = useState(1)
  const [openPanel, setOpenPanel] = useState<OpenPanelState>(
    initialBooking ? { bookingId: initialBooking, mode: 'rating' } : null,
  )
  const [overrides, setOverrides] = useState<Record<string, ItemOverride>>({})

  const resource = useResource<RideHistoryResponse>(buildHistoryPath(role, statusFilter, page))
  const rides = (resource.data?.rides ?? []).map((item) => ({
    ...item,
    ...(overrides[item.bookingId] ?? {}),
  }))
  const summary = resource.data?.summary
  const pendingRatingCount = rides.filter(
    (item) => item.bookingStatus === 'COMPLETED' && !item.myRatingSubmitted,
  ).length

  function togglePanel(bookingId: string, mode: 'rating' | 'no-show') {
    setOpenPanel((current) =>
      current && current.bookingId === bookingId && current.mode === mode
        ? null
        : { bookingId, mode },
    )
  }

  function applyOverride(bookingId: string, patch: ItemOverride) {
    setOverrides((current) => ({
      ...current,
      [bookingId]: { ...(current[bookingId] ?? {}), ...patch },
    }))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-title-lg text-ink">Yolculuk geçmişi ve değerlendirmeler</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-muted">
            Tamamlanan yolculuklarınız için karşılıklı değerlendirme bırakabilir, kalkış saati geçen yolculuklarda gelmeme bildirimi oluşturabilirsiniz.
          </p>
        </div>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryTile
            label="Sürücü olarak"
            value={summary.ridesAsDriver}
            icon={<CarFront />}
            tone="brand"
          />
          <SummaryTile
            label="Yolcu olarak"
            value={summary.ridesAsPassenger}
            icon={<Users />}
          />
          <SummaryTile
            label="Bekleyen değerlendirme"
            value={pendingRatingCount}
            icon={<Star />}
            tone={pendingRatingCount > 0 ? 'warning' : 'default'}
          />
          <SummaryTile
            label="Gelmeme kaydı"
            value={summary.totalNoShows}
            icon={<ShieldAlert />}
            tone={summary.totalNoShows > 0 ? 'warning' : 'default'}
          />
        </div>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div role="group" aria-label="Rol filtresi" className="flex flex-wrap gap-1.5">
            {ROLE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={role === option.value}
                onClick={() => {
                  setRole(option.value)
                  setPage(1)
                }}
                className={cx(
                  'min-h-9 rounded-full px-3.5 text-sm font-semibold transition-colors',
                  role === option.value
                    ? 'bg-brand-800 text-mint shadow-button dark:bg-mint dark:text-brand-900'
                    : 'bg-subtle text-muted hover:text-ink',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div role="group" aria-label="Durum filtresi" className="flex flex-wrap gap-1.5">
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={statusFilter === option.value}
                onClick={() => {
                  setStatusFilter(option.value)
                  setPage(1)
                }}
                className={cx(
                  'min-h-9 rounded-full border px-3.5 text-sm font-semibold transition-colors',
                  statusFilter === option.value
                    ? 'border-brand-line bg-brand-soft text-brand-fg'
                    : 'border-line bg-card text-muted hover:text-ink',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <ResourceState {...resource} loading={false} />
      {resource.loading && <TicketListSkeleton />}

      {!resource.loading && !resource.error && rides.length === 0 && (
        <EmptyState
          icon={<History />}
          title="Gösterilecek geçmiş yolculuk yok"
          description="Seçtiğiniz filtrelere uygun tamamlanan veya kalkış saati geçmiş bir yolculuk bulunamadı."
          action={
            <LinkButton to="/yolculuklar" variant="secondary">
              Yolculuk ara
            </LinkButton>
          }
        />
      )}

      {!resource.loading && rides.length > 0 && (
        <ul className="space-y-4">
          {rides.map((item) => {
            const ratingOpen =
              openPanel?.bookingId === item.bookingId && openPanel.mode === 'rating'
            const noShowOpen =
              openPanel?.bookingId === item.bookingId && openPanel.mode === 'no-show'
            const isCompleted = item.bookingStatus === 'COMPLETED'
            const counterpartRoleLabel = item.role === 'DRIVER' ? 'Yolcu' : 'Sürücü'

            return (
              <li key={item.bookingId}>
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={item.role === 'DRIVER' ? 'brand' : 'info'}>
                          {item.role === 'DRIVER' ? 'Sürücü' : 'Yolcu'}
                        </Badge>
                        <Badge tone={isCompleted ? 'success' : 'warning'} dot>
                          {isCompleted ? 'Tamamlandı' : 'Onaylandı (kalkış geçti)'}
                        </Badge>
                        {item.isFunded && (
                          <Badge tone="warning" icon={<HeartHandshake />}>
                            Askıda bilet
                          </Badge>
                        )}
                        {item.bothRated && (
                          <Badge tone="success" icon={<Star />}>
                            Karşılıklı değerlendirildi
                          </Badge>
                        )}
                        {!item.bothRated && item.myRatingSubmitted && (
                          <Badge tone="warning" icon={<CircleCheck />}>
                            Değerlendirmeniz gönderildi
                          </Badge>
                        )}
                        {item.noShowReportedByMe && (
                          <Badge tone="danger" icon={<ShieldAlert />}>
                            Gelmeme bildirildi
                          </Badge>
                        )}
                      </div>

                      <h3 className="text-title-sm text-ink">
                        {item.originCity.name} → {item.destinationCity.name}
                      </h3>
                      <RouteLine
                        originCode={item.originCity.code}
                        destinationCode={item.destinationCity.code}
                        className="max-w-xs"
                      />

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock aria-hidden="true" className="size-4 shrink-0" />
                          Kalkış: {formatDateTime(item.departureAt)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <UserRound aria-hidden="true" className="size-4 shrink-0" />
                          {counterpartRoleLabel}:{' '}
                          <Link
                            to={`/profil/${item.counterpart.id}`}
                            className="font-semibold text-accent underline-offset-2 hover:underline"
                          >
                            {item.counterpart.displayName}
                          </Link>
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-display text-xl font-bold tabular-nums text-ink">
                        {formatPriceTl(item.priceMinor)}
                      </span>
                      {item.completedAt && (
                        <span className="text-caption text-muted">
                          Bitiş: {formatDateTime(item.completedAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    {isCompleted && (
                      <Button
                        variant={item.myRatingSubmitted ? 'secondary' : 'primary'}
                        aria-expanded={ratingOpen}
                        onClick={() => togglePanel(item.bookingId, 'rating')}
                      >
                        <Star aria-hidden="true" />
                        {ratingOpen
                          ? 'Değerlendirmeyi kapat'
                          : item.myRatingSubmitted
                            ? 'Değerlendirme durumu'
                            : 'Değerlendir'}
                      </Button>
                    )}

                    {((item.canReportNoShow && !item.bothRated) || item.noShowReportedByMe) && (
                      <Button
                        variant={item.noShowReportedByMe ? 'secondary' : 'danger'}
                        aria-expanded={noShowOpen}
                        onClick={() => togglePanel(item.bookingId, 'no-show')}
                      >
                        <ShieldAlert aria-hidden="true" />
                        {noShowOpen
                          ? 'Gelmeme panelini kapat'
                          : item.noShowReportedByMe
                            ? 'Gelmeme kaydını gör'
                            : 'Gelmedi bildir'}
                      </Button>
                    )}
                  </div>

                  {ratingOpen && isCompleted && (
                    <RatingPanel
                      bookingId={item.bookingId}
                      role={item.role}
                      counterpartName={item.counterpart.displayName}
                      onSubmitted={(revealed) =>
                        applyOverride(item.bookingId, {
                          myRatingSubmitted: true,
                          bothRated: revealed,
                        })
                      }
                    />
                  )}

                  {noShowOpen && (
                    <NoShowPanel
                      bookingId={item.bookingId}
                      role={item.role}
                      counterpartName={item.counterpart.displayName}
                      onReported={() =>
                        applyOverride(item.bookingId, {
                          noShowReportedByMe: true,
                          canReportNoShow: false,
                        })
                      }
                      onClose={() => setOpenPanel(null)}
                    />
                  )}
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      {!resource.loading && (page > 1 || resource.data?.hasMore) && (
        <div className="flex items-center justify-between gap-3 pt-2">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            <ChevronLeft aria-hidden="true" />
            Önceki sayfa
          </Button>
          <span className="text-sm font-medium tabular-nums text-muted">Sayfa {page}</span>
          <Button
            variant="secondary"
            disabled={!resource.data?.hasMore}
            onClick={() => setPage((value) => value + 1)}
          >
            Sonraki sayfa
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  )
}
