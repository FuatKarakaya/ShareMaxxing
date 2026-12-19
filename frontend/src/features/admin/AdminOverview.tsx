import {
  BedDouble,
  CheckCircle2,
  HeartHandshake,
  MessagesSquare,
  RefreshCw,
  Route,
  Scale,
  ShieldAlert,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Skeleton } from '../../components/ui/Skeleton'
import { StatTile } from '../../components/ui/StatTile'
import { useResource } from '../content/hooks'
import { formatDateTime, formatPriceTl } from '../trips/format'

export type LedgerSummary = {
  receivedMinor: number
  heldMinor: number
  releasedMinor: number
  refundedMinor: number
  mismatchCount: number
  balanced: boolean
}

export type AdminOverviewResponse = {
  generatedAt: string
  askidaBilet: {
    requests: {
      openCount: number
      openAmountMinor: number
      poolOpenCount: number
      poolOpenAmountMinor: number
      fundingCount: number
      fundingAmountMinor: number
      fundedCount: number
      fundedAmountMinor: number
      cancelledCount: number
      expiredCount: number
      totalCount: number
    }
    ledger: LedgerSummary
    platformLedger: LedgerSummary
    recentRequests: {
      id: string
      status: 'OPEN' | 'FUNDING' | 'FUNDED'
      amountMinor: number
      createdAt: string
      expiresAt: string
      paymentStatus: string | null
      ledgerReceivedMinor: number
      ledgerHeldMinor: number
      ledgerReleasedMinor: number
      ledgerRefundedMinor: number
    }[]
  }
  usage: {
    users: {
      total: number
      verified: number
      active: number
      suspended: number
      students: number
      moderators: number
      admins: number
    }
    trips: { total: number; published: number; completed: number; cancelled: number }
    bookings: {
      total: number
      pendingPayment: number
      confirmed: number
      completed: number
      cancelled: number
      expired: number
      funded: number
    }
    housing: { total: number; active: number; closed: number; hidden: number }
    forum: { questions: number; answers: number; hidden: number }
    moderation: {
      active: number
      solved: number
      activeUserReports: number
      activeAiFlags: number
      activeAiUnavailable: number
    }
  }
}

const REQUEST_STATUS_LABEL: Record<'OPEN' | 'FUNDING' | 'FUNDED', { label: string; tone: BadgeTone }> = {
  OPEN: { label: 'Açık', tone: 'warning' },
  FUNDING: { label: 'Ödeme sürecinde', tone: 'info' },
  FUNDED: { label: 'Ödendi', tone: 'success' },
}

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  CREATED: 'Başlatıldı',
  PENDING: 'Beklemede',
  HELD: 'Tutuluyor',
  RELEASED: 'Sürücüye aktarıldı',
  REFUNDED: 'İade edildi',
  FAILED: 'Başarısız',
}

function isOverviewPayload(value: AdminOverviewResponse | null): value is AdminOverviewResponse {
  return Boolean(value && value.askidaBilet && value.usage)
}

export function AdminOverview() {
  const { data, error, loading, reload } = useResource<AdminOverviewResponse>('/admin/overview')

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Özet verileri yükleniyor">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map(index => <Skeleton key={index} className="h-32 w-full rounded-card" />)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map(index => <Skeleton key={index} className="h-32 w-full rounded-card" />)}
        </div>
      </div>
    )
  }

  if (error || !isOverviewPayload(data)) {
    return (
      <Card className="space-y-4">
        <Alert variant="error" title="Yönetim özeti yüklenemedi">
          {error || 'Sunucudan beklenen özet verisi alınamadı.'}
        </Alert>
        <Button variant="secondary" onClick={reload}>
          <RefreshCw aria-hidden="true" />
          Tekrar dene
        </Button>
      </Card>
    )
  }

  const { askidaBilet, usage, generatedAt } = data
  const { requests, ledger, platformLedger, recentRequests } = askidaBilet

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Son güncelleme: <span className="font-medium text-ink">{formatDateTime(generatedAt)}</span>
        </p>
        <Button variant="secondary" onClick={reload}>
          <RefreshCw aria-hidden="true" />
          Yenile
        </Button>
      </div>

      <section aria-labelledby="admin-askida-heading" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="admin-askida-heading" className="font-display text-title text-ink">Askıda bilet özeti</h2>
            <p className="mt-1 text-sm text-muted">
              Açık ve ödenen talepler, ödeme defteriyle (<code className="font-mono text-xs">payment_ledger</code>) birebir doğrulanır. Bağışçı ve öğrenci kimlikleri gizli tutulur.
            </p>
          </div>
          {ledger.balanced && platformLedger.balanced ? (
            <Badge tone="success" icon={<CheckCircle2 />}>Defterle uyumlu</Badge>
          ) : (
            <Badge tone="danger" icon={<ShieldAlert />}>Defter uyuşmazlığı</Badge>
          )}
        </div>

        {(!ledger.balanced || !platformLedger.balanced) && (
          <Alert variant="error" title="Ödeme defterinde uyuşmazlık tespit edildi">
            Askıda bilet uyuşmazlığı: {ledger.mismatchCount} · Genel defter uyuşmazlığı: {platformLedger.mismatchCount}. Ödeme kayıtlarını inceleyin.
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="Açık talepler"
            value={requests.openCount}
            hint={`${formatPriceTl(requests.openAmountMinor)} · Havuzda aktif: ${requests.poolOpenCount}`}
            icon={<HeartHandshake />}
          />
          <StatTile
            label="Ödenen talepler"
            value={requests.fundedCount}
            hint={
              requests.fundingCount > 0
                ? `${formatPriceTl(requests.fundedAmountMinor)} · Ödeme sürecinde: ${requests.fundingCount}`
                : `${formatPriceTl(requests.fundedAmountMinor)} · İptal/süresi dolan: ${requests.cancelledCount + requests.expiredCount}`
            }
            icon={<Ticket />}
            tone="brand"
          />
          <StatTile
            label="Defter tahsilatı (Askıda bilet)"
            value={formatPriceTl(ledger.receivedMinor)}
            hint={`Tutulan: ${formatPriceTl(ledger.heldMinor)}`}
            icon={<Wallet />}
          />
          <StatTile
            label="Defter dağılımı"
            value={formatPriceTl(ledger.releasedMinor)}
            hint={`Sürücüye aktarılan · İade: ${formatPriceTl(ledger.refundedMinor)}`}
            icon={<Scale />}
          />
        </div>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-title-sm text-ink">Açık ve ödenen askıda bilet talepleri</h3>
            <span className="text-xs text-muted">
              Genel defter toplamı: {formatPriceTl(platformLedger.receivedMinor)} ({platformLedger.balanced ? 'dengeli' : `${platformLedger.mismatchCount} uyuşmazlık`})
            </span>
          </div>
          {recentRequests.length === 0 ? (
            <EmptyState
              icon={<HeartHandshake />}
              title="Henüz askıda bilet talebi yok"
              description="Açık veya ödenen bir askıda bilet talebi oluştuğunda burada anonim olarak listelenir."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                    <th className="py-2.5 pr-4 font-semibold">Talep</th>
                    <th className="py-2.5 pr-4 font-semibold">Durum</th>
                    <th className="py-2.5 pr-4 font-semibold">Tutar</th>
                    <th className="py-2.5 pr-4 font-semibold">Defter / Ödeme</th>
                    <th className="py-2.5 font-semibold">Tarih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {recentRequests.map(req => {
                    const meta = REQUEST_STATUS_LABEL[req.status]
                    const paymentLabel = req.paymentStatus ? (PAYMENT_STATUS_LABEL[req.paymentStatus] ?? req.paymentStatus) : 'Ödeme yok'
                    return (
                      <tr key={req.id} className="align-middle">
                        <td className="py-3 pr-4 font-mono text-xs text-ink">#{req.id.slice(0, 8)}</td>
                        <td className="py-3 pr-4">
                          <Badge tone={meta.tone} dot>{meta.label}</Badge>
                        </td>
                        <td className="py-3 pr-4 font-semibold tabular-nums text-ink">{formatPriceTl(req.amountMinor)}</td>
                        <td className="py-3 pr-4 text-muted">
                          <span>{paymentLabel}</span>
                          {req.ledgerReceivedMinor > 0 && (
                            <span className="ml-2 text-xs text-ink">({formatPriceTl(req.ledgerReceivedMinor)})</span>
                          )}
                        </td>
                        <td className="py-3 text-muted">{formatDateTime(req.createdAt)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      <section aria-labelledby="admin-usage-heading" className="space-y-5">
        <div>
          <h2 id="admin-usage-heading" className="font-display text-title text-ink">Kullanım istatistikleri</h2>
          <p className="mt-1 text-sm text-muted">Platform genelindeki hesap, yolculuk, barınma, forum ve moderasyon sayıları.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatTile
            label="Kullanıcılar"
            value={usage.users.total}
            hint={`Doğrulanmış: ${usage.users.verified} · Askıda: ${usage.users.suspended} · Mod/Yönetici: ${usage.users.moderators}/${usage.users.admins}`}
            icon={<Users />}
          />
          <StatTile
            label="Yolculuklar"
            value={usage.trips.total}
            hint={`Yayında: ${usage.trips.published} · Tamamlanan: ${usage.trips.completed} · İptal: ${usage.trips.cancelled}`}
            icon={<Route />}
          />
          <StatTile
            label="Rezervasyonlar"
            value={usage.bookings.total}
            hint={`Onaylı: ${usage.bookings.confirmed} · Tamamlanan: ${usage.bookings.completed} · Askıda bilet: ${usage.bookings.funded}`}
            icon={<Ticket />}
          />
          <StatTile
            label="Barınma ilanları"
            value={usage.housing.total}
            hint={`Aktif: ${usage.housing.active} · Kapalı: ${usage.housing.closed} · Gizli: ${usage.housing.hidden}`}
            icon={<BedDouble />}
          />
          <StatTile
            label="Öğrenci forumu"
            value={usage.forum.questions + usage.forum.answers}
            hint={`Soru: ${usage.forum.questions} · Yanıt: ${usage.forum.answers} · Gizli: ${usage.forum.hidden}`}
            icon={<MessagesSquare />}
          />
          <StatTile
            label="Moderasyon kuyruğu"
            value={usage.moderation.active}
            hint={`Açık kayıt · Kullanıcı: ${usage.moderation.activeUserReports} · Yapay zeka: ${usage.moderation.activeAiFlags + usage.moderation.activeAiUnavailable} · Çözülen: ${usage.moderation.solved}`}
            icon={<ShieldAlert />}
          />
        </div>
      </section>
    </div>
  )
}
