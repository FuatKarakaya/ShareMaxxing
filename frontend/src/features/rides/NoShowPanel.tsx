import { useState, type KeyboardEvent } from 'react'
import { CircleCheck, ShieldAlert, TriangleAlert } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Form } from '../../components/ui/Form'
import { Textarea } from '../../components/ui/FormControls'
import { Spinner } from '../../components/ui/Spinner'
import { cx } from '../../components/ui/cx'
import { useAction, useResource } from '../content/hooks'
import { contentRequest } from '../content/session'
import type {
  BookingNoShowStatusResponse,
  CreateNoShowResponse,
  RideHistoryRole,
} from './rideHistoryTypes'

const DETAILS_MAX = 1000

type NoShowPanelProps = {
  bookingId: string
  role: RideHistoryRole
  counterpartName: string
  onReported: () => void
  onClose: () => void
}

export function NoShowPanel({
  bookingId,
  role,
  counterpartName,
  onReported,
  onClose,
}: NoShowPanelProps) {
  const status = useResource<BookingNoShowStatusResponse>(`/no-shows/booking/${encodeURIComponent(bookingId)}`)
  const action = useAction()
  const [details, setDetails] = useState('')
  const [savedNotice, setSavedNotice] = useState('')

  const targetText = role === 'PASSENGER' ? 'Sürücü gelmedi' : 'Yolcu gelmedi'
  const nearLimit = details.length >= DETAILS_MAX - 80

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !action.busy) {
      event.stopPropagation()
      onClose()
    }
  }

  if (status.loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-subtle/40 p-4 text-sm text-muted">
        <Spinner size="sm" />
        Gelmeme kaydı durumu yükleniyor…
      </div>
    )
  }

  if (status.error) {
    return (
      <Alert variant="error" title="Gelmeme kaydı bilgisi alınamadı">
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
    <div
      onKeyDown={handleKeyDown}
      className="space-y-4 rounded-2xl border border-danger-line/60 bg-danger-soft/30 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert aria-hidden="true" className="size-4 text-danger-fg" />
          <h4 className="text-sm font-semibold text-ink">
            Gelmeme bildirimi · {counterpartName}
          </h4>
        </div>
        {data.reportedByMe ? (
          <Badge tone="danger" dot>Kayıt oluşturuldu</Badge>
        ) : (
          <Badge tone="warning">{targetText}</Badge>
        )}
      </div>

      {savedNotice && (
        <p
          role="status"
          className="inline-flex items-center gap-2 rounded-xl bg-success-soft px-3.5 py-2 text-sm font-semibold text-success-fg ring-1 ring-inset ring-success-line"
        >
          <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
          {savedNotice}
        </p>
      )}

      {data.reportedByMe && data.myReport ? (
        <div className="rounded-xl border border-line bg-card p-4">
          <p className="text-sm font-semibold text-ink">
            Bu yolculuk için gelmeme kaydınız oluşturuldu.
          </p>
          {data.myReport.details && (
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">
              {data.myReport.details}
            </p>
          )}
        </div>
      ) : data.canReport ? (
        <Form
          aria-label={`${counterpartName} gelmeme bildirimi`}
          onSubmit={(event) => {
            event.preventDefault()
            setSavedNotice('')
            void action.run(async () => {
              const trimmed = details.trim()
              const payload: { bookingId: string; details?: string } = {
                bookingId,
                ...(trimmed ? { details: trimmed } : {}),
              }
              await contentRequest<CreateNoShowResponse>('/no-shows', {
                method: 'POST',
                body: JSON.stringify(payload),
              })
              setSavedNotice('Gelmeme kaydı kaydedildi.')
              onReported()
              status.reload()
            })
          }}
        >
          <div className="flex items-start gap-2.5 rounded-xl border border-warning-line bg-warning-soft/70 p-3 text-sm text-ink">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-fg" />
            <p>
              Bu işlem yalnızca karşı tarafın profilinde sayılan bir gelmeme kaydı oluşturur; ödeme veya rezervasyon durumunu değiştirmez.
            </p>
          </div>

          <div className="relative">
            <Textarea
              label="Açıklama (isteğe bağlı)"
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              maxLength={DETAILS_MAX}
              disabled={action.busy}
              rows={3}
              placeholder="Buluşma saati ve bekleme süresine dair kısa bilgi…"
            />
            <span
              aria-hidden="true"
              className={cx(
                'absolute right-0 top-0 font-mono text-xs leading-5 tabular-nums',
                nearLimit ? 'font-semibold text-warning-fg' : 'text-muted',
              )}
            >
              {details.length}/{DETAILS_MAX}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" loading={action.busy}>
              Gelmeme kaydını onayla
            </Button>
            <Button type="button" variant="secondary" disabled={action.busy} onClick={onClose}>
              Vazgeç
            </Button>
          </div>

          {action.error && (
            <Alert variant="error" title="Gelmeme kaydı oluşturulamadı">
              {action.error}
            </Alert>
          )}
        </Form>
      ) : (
        <p className="text-sm text-muted">
          Bu rezervasyon için şu anda gelmeme kaydı oluşturulamaz.
        </p>
      )}
    </div>
  )
}
