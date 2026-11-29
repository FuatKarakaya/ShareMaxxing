export type ClassValue = string | false | null | undefined

/** Joins static class strings, skipping falsy values. Keeps Tailwind classes purge-safe. */
export function cx(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ')
}
