/** First letter of the first and last word, uppercased with Turkish rules (i → İ). */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const first = Array.from(words[0] ?? '')[0] ?? ''
  const last = words.length > 1 ? Array.from(words[words.length - 1] ?? '')[0] ?? '' : ''
  return (first + last).toLocaleUpperCase('tr-TR') || '?'
}

/** Stable 32-bit string hash used to pick a deterministic avatar color. */
export function hashString(value: string): number {
  let hash = 0
  for (const char of value) {
    hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) >>> 0
  }
  return hash
}
