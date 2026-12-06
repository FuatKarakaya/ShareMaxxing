import { useState } from 'react'
import { CircleCheck, EyeOff, LockKeyhole, Sparkles, Star } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Form } from '../../components/ui/Form'
import { Textarea } from '../../components/ui/FormControls'
import { Spinner } from '../../components/ui/Spinner'
import { cx } from '../../components/ui/cx'
import { useAction, useResource } from '../content/hooks'
import { contentRequest } from '../content/session'
import { StarMeter } from '../profiles/ProfileVisuals'
import type {
  BookingRatingStatusResponse,
  RideHistoryRole,
  SubmitRatingResponse,
} from './rideHistoryTypes'

const REVIEW_MAX = 1000
const SCORE_LABELS: Record<number, string> = {
  1: 'Çok kötü',
  2: 'Zayıf',
  3: 'Orta',
  4: 'İyi',
  5: 'Harika',
}

type RatingPanelProps = {
  bookingId: string
  role: RideHistoryRole
  counterpartName: string
  onSubmitted: (revealed: boolean) => void
}

export function RatingPanel({ bookingId, role, counterpartName, onSubmitted }: RatingPanelProps) {
  const status = useResource<BookingRatingStatusResponse>(`/ratings/booking/${encodeURIComponent(bookingId)}`)
  const action = useAction()
  const [score, setScore] = useState<number>(5)
  const [review, setReview] = useState('')
  const [submittedNotice, setSubmittedNotice] = useState<string>('')

  const counterpartLabel = role === 'PASSENGER' ? 'sürücüyü' : 'yolcuyu'
  const nearLimit = review.length >= REVIEW_MAX - 80

  if (status.loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-subtle/40 p-4 text-sm text-muted">
        <Spinner size="sm" />
        Değerlendirme durumu yükleniyor…
      </div>
    )
  }

  if (status.error) {
    return (
      <Alert variant="error" title="Değerlendirme bilgisi alınamadı">
        <p>{status.error}</p>
        <Button variant="secondary" className="mt-3" onClick={status.reload}>
          Tekrar dene
        </Button>
      </Alert>
    )
  }

  const data = status.data
  if (!data) return null

  return (
    <div className="space-y-4 rounded-2xl border border-line bg-subtle/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Star aria-hidden="true" className="size-4 fill-warning-400 text-warning-500" />
          <h4 className="text-sm font-semibold text-ink">
            {counterpartName} için değerlendirme
          </h4>
        </div>
        {data.revealed ? (
          <Badge tone="success" dot>Karşılıklı görünür</Badge>
        ) : data.myRating ? (
          <Badge tone="warning" dot>Karşı taraf bekleniyor</Badge>
        ) : (
          <Badge tone="brand">Değerlendirme bekliyor</Badge>
        )}
      </div>

      {submittedNotice && (
        <p
          role="status"
          className="inline-flex items-center gap-2 rounded-xl bg-success-soft px-3.5 py-2 text-sm font-semibold text-success-fg ring-1 ring-inset ring-success-line"
        >
          <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
          {submittedNotice}
        </p>
      )}

      {data.canRate && !data.myRating ? (
        <Form
          aria-label={`${counterpartName} değerlendirme formu`}
          onSubmit={(event) => {
            event.preventDefault()
            setSubmittedNotice('')
            void action.run(async () => {
              const trimmed = review.trim()
              const payload: { bookingId: string; score: number; review?: string } = {
                bookingId,
                score,
                ...(trimmed ? { review: trimmed } : {}),
              }
              const result = await contentRequest<SubmitRatingResponse>('/ratings', {
                method: 'POST',
                body: JSON.stringify(payload),
              })
              setSubmittedNotice(
                result.revealed
                  ? 'Değerlendirmeniz kaydedildi ve her iki puan da görünür oldu.'
                  : 'Değerlendirmeniz kaydedildi. Karşı taraf da puan verdiğinde görünür olacak.',
              )
              onSubmitted(result.revealed)
              status.reload()
            })
          }}
        >
          <p className="text-sm text-muted">
            {counterpartName} adlı {counterpartLabel} 1 ile 5 arasında puanlayın. Puanınız, karşı taraf da değerlendirmesini gönderene kadar gizli kalır.
          </p>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-ink">Puanınız</legend>
            <div role="radiogroup" aria-label="Yıldız puanı" className="flex flex-wrap items-center gap-2">
              {[1, 2, 3, 4, 5].map((value) => {
                const selected = value === score
                const active = value <= score
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${value} yıldız — ${SCORE_LABELS[value]}`}
                    disabled={action.busy}
                    onClick={() => setScore(value)}
                    className={cx(
                      'inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition-colors',
                      selected
                        ? 'border-warning-line bg-warning-soft text-ink ring-2 ring-warning-400/50'
                        : 'border-line bg-card text-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    <Star
                      aria-hidden="true"
                      className={cx('size-4', active ? 'fill-warning-400 text-warning-500' : 'text-ink-300')}
                    />
                    <span className="tabular-nums">{value}</span>
                  </button>
                )
              })}
              <span className="ml-1 text-sm font-medium text-muted">
                {score} / 5 · {SCORE_LABELS[score]}
              </span>
            </div>
          </fieldset>

          <div className="relative">
            <Textarea
              label="Yorum (isteğe bağlı)"
              value={review}
              onChange={(event) => setReview(event.target.value)}
              maxLength={REVIEW_MAX}
              disabled={action.busy}
              rows={3}
              placeholder="Zamanında buluşma, iletişim ve yolculuk deneyiminiz hakkında kısa bir not…"
            />
            <span
              aria-hidden="true"
              className={cx(
                'absolute right-0 top-0 font-mono text-xs leading-5 tabular-nums',
                nearLimit ? 'font-semibold text-warning-fg' : 'text-muted',
              )}
            >
              {review.length}/{REVIEW_MAX}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={action.busy}>
              Değerlendirmeyi gönder
            </Button>
            <span className="inline-flex items-center gap-1.5 text-caption text-muted">
              <LockKeyhole aria-hidden="true" className="size-3.5" />
              Çift taraflı gizli açılım
            </span>
          </div>

          {action.error && (
            <Alert variant="error" title="Değerlendirme gönderilemedi">
              {action.error}
            </Alert>
          )}
        </Form>
      ) : (
        <div className="space-y-3">
          {data.myRating && (
            <div className="rounded-xl border border-line bg-card p-4">
              <p className="text-caption font-semibold uppercase tracking-wide text-muted">
                Sizin değerlendirmeniz
              </p>
              <div className="mt-2 flex items-center gap-3">
                <StarMeter value={data.myRating.score} size="sm" />
                <strong className="text-sm font-semibold tabular-nums text-ink">
                  {data.myRating.score} / 5
                </strong>
              </div>
              {data.myRating.review && (
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/90">
                  {data.myRating.review}
                </p>
              )}
            </div>
          )}

          {data.revealed && data.otherRating ? (
            <div className="rounded-xl border border-success-line bg-success-soft/50 p-4">
              <div className="flex items-center gap-1.5 text-caption font-semibold uppercase tracking-wide text-success-fg">
                <Sparkles aria-hidden="true" className="size-3.5" />
                {counterpartName} tarafından verilen değerlendirme
              </div>
              <div className="mt-2 flex items-center gap-3">
                <StarMeter value={data.otherRating.score} size="sm" />
                <strong className="text-sm font-semibold tabular-nums text-ink">
                  {data.otherRating.score} / 5
                </strong>
              </div>
              {data.otherRating.review && (
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/90">
                  {data.otherRating.review}
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-warning-line bg-warning-soft/60 p-3.5 text-sm text-ink">
              <EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-fg" />
              <p>
                Karşı taraf değerlendirmesini gönderdiğinde her iki puan da görünür olacak.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
