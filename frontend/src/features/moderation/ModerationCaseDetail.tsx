import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  RefreshCw,
  ShieldAlert,
  ShieldBan,
  TriangleAlert,
} from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Form } from '../../components/ui/Form'
import { Textarea } from '../../components/ui/FormControls'
import { LinkButton } from '../../components/ui/LinkButton'
import { Skeleton } from '../../components/ui/Skeleton'
import { cx } from '../../components/ui/cx'
import { ROLE_LABELS } from '../auth/roles'
import { useResource } from '../content/hooks'
import { contentRequest, errorMessage } from '../content/session'
import { formatDateTime } from '../trips/format'
import {
  canHideTarget,
  RESOLUTION_META,
  sourceBadge,
  TARGET_TYPE_LABELS,
  targetInternalLink,
  type ModerationAction,
  type ModerationCase,
  type ModerationDetailResponse,
  type ModerationResolveResponse,
  type ModerationTarget,
} from './types'

function TargetPreview({ target }: { target: ModerationTarget | null }) {
  if (!target) {
    return (
      <Alert variant="info" title="Hedef içerik mevcut değil">
        Bu kaydın hedef aldığı gönderi veya ilan sahibi tarafından silinmiş.
      </Alert>
    )
  }

  const link = targetInternalLink(target)

  if (target.type === 'POST') {
    return (
      <div className="space-y-3 rounded-2xl border border-line bg-subtle/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{target.kind === 'QUESTION' ? 'Forum sorusu' : 'Forum yanıtı'}</Badge>
            {target.hiddenAt && <Badge tone="warning">Gizlenmiş</Badge>}
            <Badge tone={target.author.status === 'ACTIVE' ? 'success' : 'danger'}>
              Yazar: {target.author.displayName} ({ROLE_LABELS[target.author.role]})
            </Badge>
          </div>
          {link && (
            <Link to={link} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
              Gönderiye git
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </Link>
          )}
        </div>
        {target.title && <p className="font-semibold text-ink">{target.title}</p>}
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink/90">{target.body}</p>
      </div>
    )
  }

  if (target.type === 'HOUSING') {
    return (
      <div className="space-y-3 rounded-2xl border border-line bg-subtle/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{target.district}</Badge>
            <Badge tone="neutral">{target.listingType === 'HAVE_ROOM' ? 'Oda var' : 'Oda aranıyor'}</Badge>
            {target.hiddenAt && <Badge tone="warning">Gizlenmiş</Badge>}
            <Badge tone={target.author.status === 'ACTIVE' ? 'success' : 'danger'}>
              İlan sahibi: {target.author.displayName}
            </Badge>
          </div>
          {link && (
            <Link to={link} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
              İlana git
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </Link>
          )}
        </div>
        <p className="font-semibold text-ink">{target.title}</p>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink/90">{target.description}</p>
      </div>
    )
  }

  if (target.type === 'TRIP') {
    return (
      <div className="space-y-3 rounded-2xl border border-line bg-subtle/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{target.originCity} → {target.destinationCity}</Badge>
            <Badge tone={target.driver.status === 'ACTIVE' ? 'success' : 'danger'}>
              Sürücü: {target.driver.displayName}
            </Badge>
          </div>
          {link && (
            <Link to={link} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
              Yolculuğa git
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </Link>
          )}
        </div>
        <p className="text-sm text-muted">Kalkış: {formatDateTime(target.departureAt)}</p>
        {target.description && <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink/90">{target.description}</p>}
      </div>
    )
  }

  return (
    <div className="space-y-2 rounded-2xl border border-line bg-subtle/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-ink">{target.displayName}</p>
          <Badge tone="brand">{ROLE_LABELS[target.role]}</Badge>
          <Badge tone={target.status === 'ACTIVE' ? 'success' : 'danger'} dot>
            {target.status === 'ACTIVE' ? 'Aktif' : 'Askıda'}
          </Badge>
        </div>
        {link && (
          <Link to={link} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
            Profile git
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </Link>
        )}
      </div>
      <p className="text-sm text-muted">{target.bio ?? 'Profil açıklaması yok.'}</p>
    </div>
  )
}

export function ModerationCaseDetail() {
  const { id } = useParams<{ id: string }>()
  const { data, error, loading, reload } = useResource<ModerationDetailResponse>(`/moderation/cases/${encodeURIComponent(id ?? '')}`)

  const [resolvedCase, setResolvedCase] = useState<ModerationCase | null>(null)
  const [closedRelated, setClosedRelated] = useState(0)
  const [action, setAction] = useState<ModerationAction>('DISMISS')
  const [note, setNote] = useState('')
  const [warnUser, setWarnUser] = useState(false)
  const [hideContent, setHideContent] = useState(false)
  const [resolveRelated, setResolveRelated] = useState(false)
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const item = resolvedCase ?? data?.case ?? null
  const hideable = canHideTarget(item?.target ?? null)

  useEffect(() => {
    setResolvedCase(null)
    setClosedRelated(0)
    setNote('')
    setWarnUser(false)
    setHideContent(false)
    setResolveRelated(false)
    setSubmitError('')
  }, [id])

  useEffect(() => {
    if (data?.case) {
      if (!data.case.target) {
        setAction('DISMISS')
      } else {
        setAction(canHideTarget(data.case.target) ? 'HIDE_CONTENT' : 'WARN_USER')
      }
    }
  }, [data?.case])

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Moderasyon kaydı yükleniyor">
        <Skeleton className="h-44 w-full rounded-card" />
        <Skeleton className="h-56 w-full rounded-card" />
      </div>
    )
  }

  if (error || !item) {
    return (
      <Card className="space-y-4">
        <Alert variant="error" title="Moderasyon kaydı yüklenemedi">{error || 'Kayıt bulunamadı.'}</Alert>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={reload}>
            <RefreshCw aria-hidden="true" />
            Tekrar dene
          </Button>
          <LinkButton to="/moderasyon" variant="ghost">
            <ArrowLeft aria-hidden="true" />
            Kuyruğa dön
          </LinkButton>
        </div>
      </Card>
    )
  }

  const badge = sourceBadge(item)
  const resolution = item.resolution ? RESOLUTION_META[item.resolution] : null
  const relatedOpenCount = resolvedCase ? 0 : (data?.relatedOpenCaseCount ?? 0)

  const hasTarget = item.target !== null
  const actionOptions: { value: ModerationAction; label: string; description: string; Icon: typeof EyeOff; disabled?: boolean }[] = [
    ...(hideable
      ? [{ value: 'HIDE_CONTENT' as const, label: 'İçeriği gizle', description: 'Gönderiyi veya ilanı öğrencilerden gizler ve sahibine bildirir.', Icon: EyeOff }]
      : []),
    ...(hasTarget
      ? [
          { value: 'WARN_USER' as const, label: 'Kullanıcıyı uyar', description: 'Hesabı aktif bırakır, kullanıcıya resmi uyarı bildirimi gönderir.', Icon: TriangleAlert },
          { value: 'SUSPEND_USER' as const, label: 'Kullanıcıyı askıya al', description: 'Hesabı derhal askıya alır ve mevcut oturumu sonlandırır.', Icon: ShieldBan },
        ]
      : []),
    { value: 'DISMISS', label: 'Bildirimi reddet', description: 'İçeriği ve hesabı koruyarak kaydı kapatır.', Icon: CheckCircle2 },
  ]

  async function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!item) return
    setBusy(true)
    setSubmitError('')
    try {
      const payload: Record<string, unknown> = { action }
      if (note.trim()) payload.note = note.trim()
      if (action === 'HIDE_CONTENT' && warnUser) payload.warnUser = true
      if (action === 'SUSPEND_USER' && hideable && hideContent) payload.hideContent = true
      if (relatedOpenCount > 0 && resolveRelated) payload.resolveRelated = true

      const result = await contentRequest<ModerationResolveResponse>(`/moderation/cases/${item.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      setResolvedCase(result.case)
      setClosedRelated(result.closedRelatedCount)
    } catch (err) {
      setSubmitError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <LinkButton to="/moderasyon" variant="ghost" className="-ml-3">
          <ArrowLeft aria-hidden="true" />
          Kuyruğa dön
        </LinkButton>
      </div>

      <Card className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={badge.tone} dot>{badge.label}</Badge>
          {item.targetType && <Badge tone="neutral">{TARGET_TYPE_LABELS[item.targetType]}</Badge>}
          <Badge tone={item.status === 'ACTIVE' ? 'warning' : 'success'}>
            {item.status === 'ACTIVE' ? 'Açık' : 'Çözüldü'}
          </Badge>
          {resolution && <Badge tone={resolution.tone}>{resolution.label}</Badge>}
        </div>

        {item.aiUnavailable && (
          <Alert variant="warning" title="Yapay zeka kontrolü tamamlanamadı">
            Otomatik kontrol erişilemediği için içerik yayında tutuldu ve insan incelemesine aktarıldı. Kararı siz verin.
          </Alert>
        )}

        <div className="space-y-1 text-sm">
          <p className="text-ink">
            <span className="font-semibold">Gerekçe:</span>{' '}
            {item.aiUnavailable ? 'AI_UNAVAILABLE (manuel inceleme gerekli)' : item.reason}
          </p>
          <p className="text-muted">
            Oluşturulma: {formatDateTime(item.createdAt)}
            {item.reporter ? ` · Bildiren: ${item.reporter.displayName}` : ''}
            {item.aiModel ? ` · Model: ${item.aiModel}` : ''}
          </p>
        </div>

        <TargetPreview target={item.target} />

        {relatedOpenCount > 0 && (
          <Alert variant="info" title={`Aynı hedef için ${relatedOpenCount} açık kayıt daha var`}>
            Karar verirken isterseniz diğer açık kayıtları da aynı işlemle kapatabilirsiniz.
          </Alert>
        )}
      </Card>

      {item.status === 'SOLVED' ? (
        <Card className="space-y-4">
          <Alert variant="success" title="Moderasyon kaydı çözümlendi">
            Karar: <strong>{resolution?.label ?? item.resolution}</strong>
            {item.reviewer ? ` · İnceleyen: ${item.reviewer.displayName}` : ''}
            {item.resolvedAt ? ` · ${formatDateTime(item.resolvedAt)}` : ''}
            {closedRelated > 0 ? ` · Aynı hedefteki ${closedRelated} ek kayıt da kapatıldı.` : ''}
          </Alert>
          {item.resolutionNote && (
            <p className="text-sm text-ink">
              <span className="font-semibold">Moderasyon notu:</span> {item.resolutionNote}
            </p>
          )}
        </Card>
      ) : (
        <Card className="space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldAlert aria-hidden="true" className="size-5 text-accent" />
            <h2 className="font-display text-title-sm text-ink">Moderasyon kararı</h2>
          </div>

          <Form aria-label="Moderasyon kararı" onSubmit={submitDecision}>
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-semibold text-ink">Uygulanacak işlem</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {actionOptions.map(({ value, label, description, Icon }) => {
                  const selected = action === value
                  return (
                    <label
                      key={value}
                      className={cx(
                        'flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-colors',
                        selected
                          ? 'border-brand-solid bg-brand-soft/60 ring-2 ring-brand-solid/20'
                          : 'border-line bg-card hover:border-line-strong hover:bg-subtle/40',
                      )}
                    >
                      <input
                        type="radio"
                        name="action"
                        value={value}
                        checked={selected}
                        onChange={() => setAction(value)}
                        className="mt-1 size-4 accent-[rgb(var(--c-primary))]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                          <Icon aria-hidden="true" className="size-4 text-accent" />
                          {label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            {action === 'HIDE_CONTENT' && (
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={warnUser}
                  onChange={event => setWarnUser(event.target.checked)}
                  className="size-4 rounded accent-[rgb(var(--c-primary))]"
                />
                İçerik sahibini ayrıca uyar
              </label>
            )}

            {action === 'SUSPEND_USER' && hideable && (
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={hideContent}
                  onChange={event => setHideContent(event.target.checked)}
                  className="size-4 rounded accent-[rgb(var(--c-primary))]"
                />
                Bildirilen içeriği de gizle
              </label>
            )}

            {relatedOpenCount > 0 && (
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={resolveRelated}
                  onChange={event => setResolveRelated(event.target.checked)}
                  className="size-4 rounded accent-[rgb(var(--c-primary))]"
                />
                Aynı hedefteki diğer {relatedOpenCount} açık kaydı da bu kararla kapat
              </label>
            )}

            <Textarea
              label="Moderasyon notu (isteğe bağlı)"
              name="note"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={event => setNote(event.target.value)}
              placeholder="Kararın kısa gerekçesi…"
              hint="Gizleme, uyarı ve askıya alma işlemlerinde bu not kullanıcıya gönderilen bildirime eklenir."
            />

            {submitError && <Alert variant="error" title="Karar uygulanamadı">{submitError}</Alert>}

            <Button type="submit" size="lg" loading={busy} variant={action === 'SUSPEND_USER' ? 'danger' : 'primary'}>
              Kararı uygula
            </Button>
          </Form>
        </Card>
      )}
    </div>
  )
}
