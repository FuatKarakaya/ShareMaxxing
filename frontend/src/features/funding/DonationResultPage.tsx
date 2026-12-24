import { HandHeart, RefreshCw, Search } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { LinkButton } from '../../components/ui/LinkButton'
import { useResource } from '../content/hooks'
import { useStudentSession } from '../content/session'
import { failureMessage, isCardDecline } from '../payments/paymentFailure'
import { ResultArt } from '../payments/PaymentResultPage'
import { formatPriceTl } from '../trips/format'
import type { Donation, DonationStatus } from './fundingTypes'

// The donor's thank-you / result page (WBS-13.2, FR-23, FR-24).
// The backend sends the browser here after the payment page: /askida-bilet/odeme/sonuc?paymentId=…&status=…[&code=…].
// It opens without login. Signed in, it also reads the donor's receipt (WBS-13.1) for the amount and the
// current status. Privacy: only fixed texts and the donated amount are shown. Nothing about the recipient,
// the driver or the ride, and nothing printed from the URL, so a crafted link cannot add its own text.

type View = 'success' | 'failed' | 'pending' | 'late' | 'released' | 'refunding' | 'refunded' | 'unknown'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function viewFromUrl(status: string | null): View {
  switch (status) {
    case 'success':
    case 'failed':
    case 'pending':
      return status
    case 'expired':
      return 'late'
    default:
      return 'unknown'
  }
}

// The receipt is the source of truth once it has loaded.
const RECEIPT_VIEWS: Record<DonationStatus, View> = {
  PAID: 'success',
  PENDING: 'pending',
  FAILED: 'failed',
  EXPIRED: 'released',
  REFUNDING: 'refunding',
  REFUNDED: 'refunded',
}

// The header art of the ride result page, keyed by its four statuses.
const ART: Record<View, string | null> = {
  success: 'success',
  failed: 'failed',
  pending: 'pending',
  late: 'expired',
  released: 'expired',
  refunding: 'expired',
  refunded: 'pending',
  unknown: null,
}

function Result({ view, code, notCharged }: { view: View; code: string | null; notCharged: boolean }) {
  switch (view) {
    case 'success':
      return (
        <Alert variant="success" title="Teşekkürler!">
          Desteğin alındı. Bir öğrencinin koltuğu senin sayende ayrıldı. Kimliğin talep sahibine ve sürücüye gösterilmez.
        </Alert>
      )
    case 'failed':
      return (
        <Alert variant="error" title="Ödeme tamamlanamadı">
          <p>{failureMessage(code)}</p>
          {notCharged || isCardDecline(code) ? (
            <p className="mt-2">Kartından ücret alınmadı. Talep havuza geri döndü; istersen yeniden destekleyebilirsin.</p>
          ) : (
            // The result could not be verified, so money may have been taken.
            <p className="mt-2">Kartından ücret alınmış olabilir. Yeniden ödemeden önce birkaç dakika bekleyip bu sayfayı yenile.</p>
          )}
        </Alert>
      )
    case 'pending':
      return (
        <Alert variant="info" title="Ödeme sonucu henüz kesinleşmedi">
          Birkaç dakika sonra durumu yeniden kontrol et. Tekrar ödeme yapmadan önce sonucu bekle.
        </Alert>
      )
    case 'late':
      return (
        <Alert variant="error" title="Koltuk ayırma süresi dolmuştu">
          Ödemen süre dolduktan sonra ulaştığı için koltuk ayrılamadı. Alınan ücret iade edilecektir.
        </Alert>
      )
    case 'released':
      return (
        <Alert variant="warning" title="Ödeme süresi doldu">
          Ödeme zamanında tamamlanmadığı için talep havuza geri döndü. Ödemen sonradan tamamlanırsa ücret iade edilir.
        </Alert>
      )
    case 'refunding':
      return (
        <Alert variant="info" title="Desteğin iade ediliyor">
          Koltuk kullanılmayacağı için ödediğin tutar kartına iade ediliyor.
        </Alert>
      )
    case 'refunded':
      return (
        <Alert variant="info" title="Desteğin iade edildi">
          Ödediğin tutar kartına iade edildi.
        </Alert>
      )
    default:
      return (
        <Alert variant="error" title="Destek sonucu okunamadı">
          Ödemenin durumunu bildirimlerinden kontrol edebilirsin.
        </Alert>
      )
  }
}

type ResultCardProps = {
  view: View
  code: string | null
  /** The receipt says FAILED: the payment was refused, so nothing was taken whatever the URL code. */
  notCharged?: boolean
  amountMinor?: number
  onRefresh?: () => void
}

function ResultCard({ view, code, notCharged = false, amountMinor, onRefresh }: ResultCardProps) {
  return (
    <Card flush className="mx-auto max-w-xl overflow-hidden motion-safe:animate-fade-up">
      <ResultArt status={ART[view]} />
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-title text-ink">Destek sonucu</h2>
        {amountMinor !== undefined && (
          <p className="flex items-baseline justify-between gap-3 border-b border-dashed border-line pb-4">
            <span className="text-caption font-semibold text-muted">Destek tutarı</span>
            <span className="font-display text-xl font-extrabold tabular-nums text-ink">{formatPriceTl(amountMinor)}</span>
          </p>
        )}
        <Result view={view} code={code} notCharged={notCharged} />
        {view === 'pending' && onRefresh && (
          <Button variant="secondary" className="w-full" onClick={onRefresh}>
            <RefreshCw aria-hidden="true" />
            Durumu yenile
          </Button>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          <LinkButton to="/askida-bilet" className="sm:flex-1"><HandHeart aria-hidden="true" />Askıda bilet havuzu</LinkButton>
          <LinkButton to="/yolculuklar" variant="secondary" className="sm:flex-1"><Search aria-hidden="true" />Yolculuk ara</LinkButton>
        </div>
      </div>
    </Card>
  )
}

// Signed in: the receipt decides the status and adds the amount. Until it loads, or if it cannot be
// read (another account, an expired login), the page shows the result from the URL.
function ReceiptResult({ paymentId, urlView, code }: { paymentId: string; urlView: View; code: string | null }) {
  const receipt = useResource<{ donation: Donation }>(`/funding-requests/donations/${paymentId}`)
  const donation = receipt.data?.donation
  const view = donation && Object.prototype.hasOwnProperty.call(RECEIPT_VIEWS, donation.status) ? RECEIPT_VIEWS[donation.status] : urlView
  // Only the amount is taken from the receipt; no other field is ever rendered.
  const amountMinor = donation && Number.isFinite(donation.amountMinor) ? donation.amountMinor : undefined
  return (
    <ResultCard
      view={view}
      code={code}
      notCharged={donation?.status === 'FAILED'}
      amountMinor={amountMinor}
      onRefresh={receipt.reload}
    />
  )
}

export function DonationResultPage() {
  const session = useStudentSession()
  const [params] = useSearchParams()
  const urlView = viewFromUrl(params.get('status'))
  const code = params.get('code')
  const paymentId = params.get('paymentId')

  if (session && paymentId && UUID.test(paymentId)) {
    return <ReceiptResult key={paymentId} paymentId={paymentId.toLowerCase()} urlView={urlView} code={code} />
  }
  return <ResultCard view={urlView} code={code} />
}
