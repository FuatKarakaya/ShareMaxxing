import { ArrowRight, CircleHelp, Clock, Hourglass, Search, Ticket, X, type LucideIcon } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Alert } from '../../components/ui/Alert'
import { Card } from '../../components/ui/Card'
import { LinkButton } from '../../components/ui/LinkButton'
import { cx } from '../../components/ui/cx'
import { DrawnCheck } from '../bookings/BookingVisuals'

// The backend sends the browser here after the payment page (WBS-10.3).
// This page works without login: the login is kept only in memory and is lost on the redirect.
// Only fixed texts are shown. Nothing from the URL is printed, so a crafted link cannot add its own text.

const GENERIC_FAILURE = 'Ödeme tamamlanamadı. Lütfen tekrar deneyin.'

// Same texts as backend/src/payments/iyzico-provider.ts.
const FAILURE_MESSAGES: Record<string, string> = {
  IYZICO_10051: 'Kartınızın bakiyesi yetersiz.',
  IYZICO_10005: 'Ödeme bankanız tarafından onaylanmadı.',
  IYZICO_10012: 'Geçersiz işlem.',
  IYZICO_10054: 'Kartınızın son kullanma tarihi geçmiş.',
  IYZICO_10084: 'Kart güvenlik kodu (CVC) hatalı.',
  DECLINED: 'Ödeme bankanız tarafından onaylanmadı.',
  PAYMENT_ALREADY_FAILED: 'Bu ödeme denemesi daha önce başarısız oldu. Lütfen yeniden ödeme başlatın.',
}

function failureMessage(code: string | null) {
  return (code && Object.prototype.hasOwnProperty.call(FAILURE_MESSAGES, code) ? FAILURE_MESSAGES[code] : undefined) ?? GENERIC_FAILURE
}

// The bank or iyzico refused the card, so no money was taken.
function isCardDecline(code: string | null) {
  return code === 'DECLINED' || Boolean(code?.startsWith('IYZICO_'))
}

function Result({ status, code }: { status: string | null; code: string | null }) {
  switch (status) {
    case 'success':
      return (
        <Alert variant="success" title="Ödemeniz alındı">
          Koltuğunuz onaylandı. Ücret, yolculuk tamamlanana kadar güvenli şekilde tutulur.
        </Alert>
      )
    case 'failed':
      return (
        <Alert variant="error" title="Ödeme tamamlanamadı">
          <p>{failureMessage(code)}</p>
          {isCardDecline(code) ? (
            <p className="mt-2">Kartınızdan ücret alınmadı. Rezervasyon süresi dolmadan Rezervasyonlarım sayfasından yeniden ödeyebilirsiniz.</p>
          ) : (
            // The result could not be verified, so money may have been taken.
            <p className="mt-2">Kartınızdan ücret alınmış olabilir. Yeniden ödemeden önce Rezervasyonlarım sayfasından rezervasyonunuzun durumunu kontrol edin.</p>
          )}
        </Alert>
      )
    case 'pending':
      return (
        <Alert variant="info" title="Ödeme sonucu henüz kesinleşmedi">
          Birkaç dakika sonra Rezervasyonlarım sayfasından durumu kontrol edin. Tekrar ödeme yapmadan önce sonucu bekleyin.
        </Alert>
      )
    case 'expired':
      return (
        <Alert variant="error" title="Rezervasyon süresi dolmuştu">
          Ödemeniz rezervasyon süresi dolduktan sonra ulaştığı için koltuk onaylanamadı. Alınan ücret iade edilecektir.
        </Alert>
      )
    default:
      return (
        <Alert variant="error" title="Ödeme sonucu okunamadı">
          Ödemenizin durumunu Rezervasyonlarım sayfasından kontrol edin.
        </Alert>
      )
  }
}

type Visual = { band: string; badge: string; ring: string; Icon: LucideIcon | null }

// Decorative header per status. Icons only, so no text is repeated outside the Alert.
const VISUALS: Record<string, Visual> = {
  success: { band: 'bg-brand-hero', badge: 'bg-mint text-brand-900', ring: 'bg-mint', Icon: null },
  failed: { band: 'bg-danger-soft', badge: 'bg-danger-solid text-white', ring: 'bg-danger-solid', Icon: X },
  pending: { band: 'bg-info-soft', badge: 'bg-info-solid text-white', ring: 'bg-info-solid', Icon: Clock },
  expired: { band: 'bg-warning-soft', badge: 'bg-warning-solid text-white', ring: 'bg-warning-solid', Icon: Hourglass },
}
const UNKNOWN: Visual = { band: 'bg-subtle', badge: 'bg-line-strong text-white', ring: 'bg-line-strong', Icon: CircleHelp }

function ResultArt({ status }: { status: string | null }) {
  const visual = (status && Object.prototype.hasOwnProperty.call(VISUALS, status) ? VISUALS[status] : undefined) ?? UNKNOWN
  const { Icon } = visual
  return (
    <div aria-hidden="true" className={cx('relative isolate grid h-40 place-items-center overflow-hidden', visual.band)}>
      <span className="absolute inset-x-0 top-1/2 -z-10 h-0.5 bg-route-dash text-current opacity-20" />
      <Ticket className="absolute -left-4 bottom-3 -z-10 size-24 -rotate-12 opacity-10" strokeWidth={1.5} />
      <Ticket className="absolute -right-3 top-2 -z-10 size-20 rotate-12 opacity-10" strokeWidth={1.5} />
      <span className={cx('relative grid size-20 place-items-center rounded-full shadow-elev-3 ring-8 ring-card/20 motion-safe:animate-pop', visual.badge)}>
        <span className={cx('absolute inset-0 rounded-full opacity-0 motion-safe:animate-[beacon_1.6s_cubic-bezier(0,0,0.2,1)_2]', visual.ring)} />
        {Icon ? <Icon className="relative size-9" strokeWidth={2.5} /> : <DrawnCheck className="relative size-10" />}
      </span>
    </div>
  )
}

export function PaymentResultPage() {
  const [params] = useSearchParams()
  const status = params.get('status')
  return (
    <Card flush className="mx-auto max-w-xl overflow-hidden motion-safe:animate-fade-up">
      <ResultArt status={status} />
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-title text-ink">Ödeme sonucu</h2>
        <Result status={status} code={params.get('code')} />
        <div className="flex flex-col gap-3 sm:flex-row">
          <LinkButton to="/yolculuklar/rezervasyonlarim" className="sm:flex-1">
            Rezervasyonlarım
            <ArrowRight aria-hidden="true" />
          </LinkButton>
          <LinkButton to="/yolculuklar" variant="secondary" className="sm:flex-1">
            <Search aria-hidden="true" />
            Yolculuk ara
          </LinkButton>
        </div>
      </div>
    </Card>
  )
}
