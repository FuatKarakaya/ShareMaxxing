import { hashString } from '../../components/ui/avatarUtils'

export { relativeDate } from '../housing/housingFormat'

export const date = (value: string) => new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'Europe/Istanbul' }).format(new Date(value))

/** Category colors, picked deterministically from the category code. Static class strings so Tailwind keeps them. */
const TONES = [
  { tag: 'bg-brand-soft text-brand-fg ring-brand-line', dot: 'bg-brand-solid' },
  { tag: 'bg-info-soft text-info-fg ring-info-line', dot: 'bg-info-solid' },
  { tag: 'bg-warning-soft text-warning-fg ring-warning-line', dot: 'bg-warning-solid' },
  { tag: 'bg-success-soft text-success-fg ring-success-line', dot: 'bg-success-solid' },
  { tag: 'bg-mint-100 text-mint-900 ring-mint-300 dark:bg-mint-950 dark:text-mint-200 dark:ring-mint-800', dot: 'bg-mint-500' },
  { tag: 'bg-subtle text-ink ring-line', dot: 'bg-ink-500' },
] as const

export type CategoryTone = (typeof TONES)[number]

export function categoryTone(code: string | undefined): CategoryTone {
  return code ? TONES[hashString(code) % TONES.length] : TONES[TONES.length - 1]
}
