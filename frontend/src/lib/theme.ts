import { useSyncExternalStore } from 'react'

/**
 * Color theme store. Until the user picks a theme explicitly, the app follows the OS
 * setting (and keeps following it live). An explicit pick is saved in localStorage.
 * index.html applies the same rule before React loads, so there is no light flash.
 */
export type ThemeChoice = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'
type ThemeState = { choice: ThemeChoice; resolved: ResolvedTheme }

export const THEME_STORAGE_KEY = 'sharemaxxing-theme'
const THEME_COLORS: Record<ResolvedTheme, string> = { light: '#f5f7f6', dark: '#09181a' }

const listeners = new Set<() => void>()
let state: ThemeState = { choice: readChoice(), resolved: 'light' }

function readChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch {
    return 'system'
  }
}

function darkQuery(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null
}

function resolve(choice: ThemeChoice): ResolvedTheme {
  if (choice !== 'system') return choice
  return darkQuery()?.matches ? 'dark' : 'light'
}

function apply(next: ThemeState) {
  state = next
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.classList.toggle('dark', next.resolved === 'dark')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[next.resolved])
  }
  listeners.forEach(listener => listener())
}

apply({ choice: state.choice, resolved: resolve(state.choice) })

darkQuery()?.addEventListener('change', () => {
  if (state.choice === 'system') apply({ choice: 'system', resolved: resolve('system') })
})

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, choice)
  } catch {
    // Storage can be unavailable (private mode); the choice still applies for this visit.
  }
  apply({ choice, resolved: resolve(choice) })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTheme() {
  return useSyncExternalStore(subscribe, () => state, () => state)
}
