import type { BadgeTone } from '../../components/ui/Badge'
import type { FundingStatus } from './fundingTypes'

/**
 * "2026-11-29" → "29 Kasım 2026". The value is already an İstanbul calendar day, so it is
 * formatted in UTC to keep the browser's time zone from moving it to another day.
 */
export function formatRequestDay(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return value
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, day)))
}

export const fundingStatusLabel: Record<FundingStatus, { label: string; tone: BadgeTone }> = {
  OPEN: { label: 'Açık', tone: 'brand' },
  FUNDING: { label: 'Ödeme sürüyor', tone: 'info' },
  FUNDED: { label: 'Karşılandı', tone: 'success' },
  CANCELLED: { label: 'İptal edildi', tone: 'neutral' },
  EXPIRED: { label: 'Süresi doldu', tone: 'warning' },
}
