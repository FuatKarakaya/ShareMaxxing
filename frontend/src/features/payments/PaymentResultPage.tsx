import { useSearchParams } from 'react-router-dom'
import { Alert } from '../../components/ui/Alert'
import { LinkButton } from '../../components/ui/LinkButton'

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

export function PaymentResultPage() {
  const [params] = useSearchParams()
  return (
    <div className="max-w-lg space-y-5">
      <h2 className="text-xl font-bold">Ödeme sonucu</h2>
      <Result status={params.get('status')} code={params.get('code')} />
      <div className="flex flex-wrap gap-3">
        <LinkButton to="/yolculuklar/rezervasyonlarim">Rezervasyonlarım</LinkButton>
        <LinkButton to="/yolculuklar" variant="secondary">Yolculuk ara</LinkButton>
      </div>
    </div>
  )
}
