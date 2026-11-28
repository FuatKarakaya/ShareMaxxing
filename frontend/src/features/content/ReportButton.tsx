import { useState } from 'react'
import { CircleCheck, Flag } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Form } from '../../components/ui/Form'
import { Textarea } from '../../components/ui/FormControls'
import { contentRequest, errorMessage } from './session'

type Props = { targetType: 'USER' | 'TRIP' | 'HOUSING' | 'POST'; targetId: string; label: string }

export function ReportButton({ targetType, targetId, label }: Props) {
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [length, setLength] = useState(0)

  if (sent) {
    return (
      <p role="status" className="inline-flex items-center gap-2 rounded-full border border-success-line bg-success-soft py-2 pl-3 pr-4 text-sm font-medium text-success-fg motion-safe:animate-pop">
        <CircleCheck aria-hidden="true" strokeWidth={2.25} className="size-[1.125rem] shrink-0 text-success-solid" />
        Bildiriminiz moderasyon ekibine iletildi.
      </p>
    )
  }

  if (!open) {
    return (
      <Button variant="ghost" className="text-muted hover:text-ink" onClick={() => setOpen(true)}>
        <Flag aria-hidden="true" />
        {label}
      </Button>
    )
  }

  return (
    <div className="max-w-lg rounded-card border border-line bg-card p-5 shadow-elev-2 motion-safe:animate-fade-up sm:p-6">
      <div aria-hidden="true" className="mb-4 flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-xl bg-warning-soft text-warning-solid ring-1 ring-inset ring-warning-line">
          <Flag className="size-[1.125rem]" strokeWidth={2.25} />
        </span>
        <span className="text-sm font-semibold text-ink">Moderasyona bildir</span>
      </div>
      <Form aria-label={label} onSubmit={async event => {
        event.preventDefault()
        const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim()
        if (!reason) { setError('Bir bildirim nedeni yazın.'); return }
        setBusy(true)
        setError('')
        try {
          await contentRequest('/reports', { method: 'POST', body: JSON.stringify({ targetType, targetId, reason }) })
          setSent(true)
        } catch (cause) {
          setError(errorMessage(cause))
        } finally {
          setBusy(false)
        }
      }}>
        <div className="relative">
          <Textarea label="Bildirim nedeni" name="reason" required maxLength={1000} autoFocus onChange={event => setLength(event.currentTarget.value.length)} />
          <span aria-hidden="true" className="pointer-events-none absolute right-0 top-0 font-mono text-xs leading-5 tabular-nums text-muted">{length}/1000</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy}>Bildirimi gönder</Button>
          <Button variant="secondary" disabled={busy} onClick={() => { setOpen(false); setError(''); setLength(0) }}>Vazgeç</Button>
        </div>
        {error && <Alert variant="error" title="Bildirim gönderilemedi">{error}</Alert>}
      </Form>
    </div>
  )
}
