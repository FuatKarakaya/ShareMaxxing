import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bot, BotOff, Flag, RefreshCw, ShieldCheck } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Select } from '../../components/ui/FormControls'
import { LinkButton } from '../../components/ui/LinkButton'
import { Skeleton } from '../../components/ui/Skeleton'
import { StatTile } from '../../components/ui/StatTile'
import { useResource } from '../content/hooks'
import { formatDateTime } from '../trips/format'
import {
  RESOLUTION_META,
  sourceBadge,
  TARGET_TYPE_LABELS,
  type ModerationCase,
  type ModerationListResponse,
  type ModerationTarget,
} from './types'

type SourceFilter = '' | 'USER' | 'AI_FLAG' | 'AI_UNAVAILABLE'

function buildCasesPath(status: string, sourceFilter: SourceFilter, targetType: string, page: number) {
  const params = new URLSearchParams()
  if (status && status !== 'ACTIVE') params.set('status', status)
  if (sourceFilter === 'USER') params.set('source', 'USER')
  else if (sourceFilter === 'AI_FLAG') {
    params.set('source', 'AI')
    params.set('aiUnavailable', 'false')
  } else if (sourceFilter === 'AI_UNAVAILABLE') {
    params.set('source', 'AI')
    params.set('aiUnavailable', 'true')
  }
  if (targetType) params.set('targetType', targetType)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return qs ? `/moderation/cases?${qs}` : '/moderation/cases'
}

function targetHeadline(target: ModerationTarget | null): string {
  if (!target) return 'Hedef içerik silinmiş'
  if (target.type === 'POST') {
    return target.kind === 'QUESTION'
      ? (target.title ?? 'Forum sorusu')
      : `Forum yanıtı: ${target.body.slice(0, 80)}`
  }
  if (target.type === 'HOUSING') return `${target.title} (${target.district})`
  if (target.type === 'TRIP') return `${target.originCity} → ${target.destinationCity}`
  return target.displayName
}

function targetExcerpt(target: ModerationTarget | null): string | null {
  if (!target) return null
  if (target.type === 'POST') return target.body
  if (target.type === 'HOUSING') return target.description
  if (target.type === 'TRIP') return target.description ?? `${formatDateTime(target.departureAt)} · Sürücü: ${target.driver.displayName}`
  return target.bio ?? 'Profil açıklaması yok.'
}

function isListPayload(value: ModerationListResponse | null): value is ModerationListResponse {
  return Boolean(value && Array.isArray(value.cases) && value.counts)
}

function CaseCard({ item }: { item: ModerationCase }) {
  const badge = sourceBadge(item)
  const resolution = item.resolution ? RESOLUTION_META[item.resolution] : null
  const excerpt = targetExcerpt(item.target)
  const isHidden =
    (item.target?.type === 'POST' || item.target?.type === 'HOUSING') && item.target.hiddenAt !== null
  const isSuspended =
    (item.target?.type === 'USER' && item.target.status === 'SUSPENDED')
    || ((item.target?.type === 'POST' || item.target?.type === 'HOUSING') && item.target.author.status === 'SUSPENDED')
    || (item.target?.type === 'TRIP' && item.target.driver.status === 'SUSPENDED')

  return (
    <Card interactive className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={badge.tone} dot>{badge.label}</Badge>
          {item.targetType && <Badge tone="neutral">{TARGET_TYPE_LABELS[item.targetType]}</Badge>}
          {resolution && <Badge tone={resolution.tone}>{resolution.label}</Badge>}
          {isHidden && <Badge tone="warning">Gizli</Badge>}
          {isSuspended && <Badge tone="danger">Hesap askıda</Badge>}
        </div>

        <div>
          <h3 className="font-display text-title-sm text-ink">
            <Link to={`/moderasyon/${item.id}`} className="hover:text-accent hover:underline underline-offset-4">
              {targetHeadline(item.target)}
            </Link>
          </h3>
          {excerpt && <p className="mt-1 line-clamp-2 text-sm text-muted">{excerpt}</p>}
        </div>

        <p className="text-sm text-ink">
          <span className="font-semibold">Gerekçe:</span>{' '}
          {item.aiUnavailable ? 'Yapay zeka incelemesi yapılamadı; insan incelemesi gerekli.' : item.reason}
        </p>

        <p className="text-xs text-muted">
          {item.reporter ? `Bildiren: ${item.reporter.displayName} · ` : ''}
          {formatDateTime(item.createdAt)}
          {item.reviewer ? ` · İnceleyen: ${item.reviewer.displayName}` : ''}
        </p>
      </div>

      <div className="shrink-0">
        <LinkButton to={`/moderasyon/${item.id}`} variant={item.status === 'ACTIVE' ? 'primary' : 'secondary'}>
          {item.status === 'ACTIVE' ? 'İncele' : 'Detay'}
          <ArrowRight aria-hidden="true" />
        </LinkButton>
      </div>
    </Card>
  )
}

export function ModerationQueue() {
  const [status, setStatus] = useState<'ACTIVE' | 'SOLVED' | 'ALL'>('ACTIVE')
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('')
  const [targetType, setTargetType] = useState('')
  const [page, setPage] = useState(1)

  const path = buildCasesPath(status, sourceFilter, targetType, page)
  const { data, error, loading, reload } = useResource<ModerationListResponse>(path)
  const validData = isListPayload(data) ? data : null
  const counts = validData?.counts

  return (
    <div className="space-y-8">
      {counts && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Açık kayıtlar" value={counts.active} hint={`Çözülen: ${counts.solved}`} icon={<ShieldCheck />} tone="brand" />
          <StatTile label="Kullanıcı bildirimleri" value={counts.activeUserReports} hint="Açık kullanıcı raporları" icon={<Flag />} />
          <StatTile label="Yapay zeka uyarıları" value={counts.activeAiFlags} hint="İnsan onayı bekleyenler" icon={<Bot />} />
          <StatTile label="Yapay zeka erişilemedi" value={counts.activeAiUnavailable} hint="Manuel inceleme gerekli" icon={<BotOff />} />
        </div>
      )}

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] lg:items-end">
          <Select
            label="Durum"
            value={status}
            onChange={event => {
              setStatus(event.target.value as 'ACTIVE' | 'SOLVED' | 'ALL')
              setPage(1)
            }}
          >
            <option value="ACTIVE">Açık kayıtlar</option>
            <option value="SOLVED">Çözülen kayıtlar</option>
            <option value="ALL">Tüm kayıtlar</option>
          </Select>

          <Select
            label="Kaynak"
            value={sourceFilter}
            onChange={event => {
              setSourceFilter(event.target.value as SourceFilter)
              setPage(1)
            }}
          >
            <option value="">Tüm kaynaklar</option>
            <option value="USER">Kullanıcı bildirimi</option>
            <option value="AI_FLAG">Yapay zeka uyarısı</option>
            <option value="AI_UNAVAILABLE">Yapay zeka erişilemedi</option>
          </Select>

          <Select
            label="Hedef türü"
            value={targetType}
            onChange={event => {
              setTargetType(event.target.value)
              setPage(1)
            }}
          >
            <option value="">Tüm hedefler</option>
            <option value="POST">Forum gönderisi</option>
            <option value="HOUSING">Barınma ilanı</option>
            <option value="TRIP">Yolculuk</option>
            <option value="USER">Kullanıcı</option>
          </Select>

          <Button variant="secondary" onClick={reload}>
            <RefreshCw aria-hidden="true" />
            Yenile
          </Button>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Moderasyon kuyruğu yükleniyor">
          {[0, 1, 2].map(index => <Skeleton key={index} className="h-32 w-full rounded-card" />)}
        </div>
      ) : error || !validData ? (
        <Card className="space-y-4">
          <Alert variant="error" title="Moderasyon kuyruğu yüklenemedi">
            {error || 'Sunucudan beklenen kuyruk verisi alınamadı.'}
          </Alert>
          <Button variant="secondary" onClick={reload}>
            <RefreshCw aria-hidden="true" />
            Tekrar dene
          </Button>
        </Card>
      ) : validData.cases.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShieldCheck />}
            title="Bu filtrede moderasyon kaydı yok"
            description="İncelenmesi gereken yeni bir kullanıcı bildirimi veya yapay zeka uyarısı geldiğinde burada listelenir."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {validData.cases.map(item => (
              <li key={item.id}>
                <CaseCard item={item} />
              </li>
            ))}
          </ul>

          {(page > 1 || validData.hasMore) && (
            <div className="flex items-center justify-between pt-2">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
                Önceki
              </Button>
              <span className="text-sm text-muted">Sayfa {page}</span>
              <Button variant="secondary" disabled={!validData.hasMore} onClick={() => setPage(p => p + 1)}>
                Sonraki
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
