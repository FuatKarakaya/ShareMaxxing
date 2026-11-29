const TIME_ZONE = 'Europe/Istanbul'

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('tr-TR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  }).format(new Date(value))
}

export function formatPriceTl(priceMinor: number) {
  return `${(priceMinor / 100).toFixed(2)} TL`
}

/** "29 Kas Cmt" */
export function formatDate(value: string) {
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', weekday: 'short', timeZone: TIME_ZONE }).format(new Date(value))
}

/** "14:30" */
export function formatTime(value: string) {
  return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE }).format(new Date(value))
}

/** Day / short month / short weekday, for calendar-style date blocks. */
export function formatDateParts(value: string): { day: string; month: string; weekday: string } {
  const parts = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', weekday: 'short', timeZone: TIME_ZONE }).formatToParts(new Date(value))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  return { day: get('day'), month: get('month'), weekday: get('weekday') }
}

function istanbulDayKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date)
}

/** "Bugün" / "Yarın" when the departure falls on today or tomorrow in İstanbul, otherwise null. */
export function relativeDay(value: string, now: Date = new Date()): string | null {
  const key = istanbulDayKey(new Date(value))
  if (key === istanbulDayKey(now)) return 'Bugün'
  if (key === istanbulDayKey(new Date(now.getTime() + 86_400_000))) return 'Yarın'
  return null
}

/** Licence-plate style city code: 6 → "06". */
export function formatCityCode(code: number) {
  return String(code).padStart(2, '0')
}
