const TIME_ZONE = 'Europe/Istanbul'
const DAY_MS = 86_400_000

export const label = (type: string) => type === 'HAVE_ROOM' ? 'Odam var' : 'Oda arıyorum'

export const date = (value: string) => new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: TIME_ZONE }).format(new Date(value))

function dayKey(value: Date) {
  return Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(value))
}

const relative = new Intl.RelativeTimeFormat('tr-TR', { numeric: 'auto' })

/** "Bugün", "Dün", "3 gün önce", "2 hafta önce"… counted in İstanbul calendar days. */
export function relativeDate(value: string, now: Date = new Date()): string {
  const days = Math.max(0, Math.round((dayKey(now) - dayKey(new Date(value))) / DAY_MS))
  const text = days < 7 ? relative.format(-days, 'day')
    : days < 30 ? relative.format(-Math.floor(days / 7), 'week')
      : days < 365 ? relative.format(-Math.floor(days / 30), 'month')
        : relative.format(-Math.floor(days / 365), 'year')
  return text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1)
}
