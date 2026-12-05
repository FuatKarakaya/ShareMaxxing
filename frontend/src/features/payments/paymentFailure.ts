// Texts for a failed payment, shared by the ride (WBS-10.3) and donor (WBS-13.2) result pages.
// Only codes from this list are turned into text; anything else gets the general message.

export const GENERIC_FAILURE = 'Ödeme tamamlanamadı. Lütfen tekrar deneyin.'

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

export function failureMessage(code: string | null) {
  return (code && Object.prototype.hasOwnProperty.call(FAILURE_MESSAGES, code) ? FAILURE_MESSAGES[code] : undefined) ?? GENERIC_FAILURE
}

// The bank or iyzico refused the card, so no money was taken.
export function isCardDecline(code: string | null) {
  return code === 'DECLINED' || Boolean(code?.startsWith('IYZICO_'))
}

