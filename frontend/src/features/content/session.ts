import { useSyncExternalStore } from 'react'
import { apiRequest, ApiClientError } from '../../lib/api'

export type StudentRole = 'USER' | 'MODERATOR' | 'ADMIN'
export type Student = { id: string; displayName: string; role: StudentRole }
export type StudentSession = { user: Student; token: string; expiresAt: number }

export const SESSION_STORAGE_KEY = 'sharemaxxing-session'
const DEFAULT_EXPIRES_IN_SECONDS = 3600

function isValidRole(value: unknown): value is StudentRole {
  return value === 'USER' || value === 'MODERATOR' || value === 'ADMIN'
}

function readStoredSession(): StudentSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StudentSession> | null
    if (
      !parsed
      || typeof parsed.token !== 'string'
      || !parsed.token
      || typeof parsed.expiresAt !== 'number'
      || !Number.isFinite(parsed.expiresAt)
      || !parsed.user
      || typeof parsed.user.id !== 'string'
      || typeof parsed.user.displayName !== 'string'
      || !isValidRole(parsed.user.role)
    ) {
      localStorage.removeItem(SESSION_STORAGE_KEY)
      return null
    }
    if (parsed.expiresAt <= Date.now()) {
      localStorage.removeItem(SESSION_STORAGE_KEY)
      return null
    }
    return { token: parsed.token, user: parsed.user, expiresAt: parsed.expiresAt }
  } catch {
    return null
  }
}

function writeStoredSession(value: StudentSession | null) {
  try {
    if (value) localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(value))
    else localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Storage can be unavailable (private mode); keep the in-memory session active.
  }
}

let session: StudentSession | null = readStoredSession()
// Only sessions restored from storage need a background /auth/me check on boot.
let needsVerification = session !== null
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function publish(value: StudentSession | null, persist = true) {
  session = value
  if (persist) writeStoredSession(value)
  listeners.forEach(listener => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== SESSION_STORAGE_KEY && event.key !== null) return
    const next = readStoredSession()
    needsVerification = next !== null
    publish(next, false)
  })
}

export function restoreSessionFromStorage() {
  const next = readStoredSession()
  needsVerification = next !== null
  publish(next, false)
  return next
}

export function clearStudentSession() {
  needsVerification = false
  publish(null)
}

export const signOut = clearStudentSession

export function updateStudentName(id: string, displayName: string) {
  if (session?.user.id === id) {
    publish({ ...session, user: { ...session.user, displayName } })
  }
}

export function useStudentSession() {
  return useSyncExternalStore(subscribe, () => session, () => null)
}

export async function signIn(email: string, password: string) {
  const result = await apiRequest<{ accessToken: string; expiresIn?: number; user: Student }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  })
  const expiresIn = typeof result.expiresIn === 'number' && result.expiresIn > 0 ? result.expiresIn : DEFAULT_EXPIRES_IN_SECONDS
  needsVerification = false
  publish({ token: result.accessToken, user: result.user, expiresAt: Date.now() + expiresIn * 1000 })
  return result.user
}

export async function verifyStoredSession() {
  if (!session || !needsVerification) return
  const activeToken = session.token
  const activeExpiry = session.expiresAt
  needsVerification = false
  if (activeExpiry <= Date.now()) {
    clearStudentSession()
    return
  }
  try {
    const result = await apiRequest<{ user: Student }>('/auth/me', { token: activeToken })
    if (session?.token === activeToken) {
      publish({ token: activeToken, user: result.user, expiresAt: activeExpiry })
    }
  } catch (error) {
    if (
      session?.token === activeToken
      && error instanceof ApiClientError
      && (error.status === 401 || ['ACCOUNT_SUSPENDED', 'EMAIL_NOT_VERIFIED'].includes(error.code))
    ) {
      clearStudentSession()
    }
  }
}

export async function contentRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (session && session.expiresAt <= Date.now()) clearStudentSession()
  try {
    return await apiRequest<T>(path, { ...options, token: session?.token })
  } catch (error) {
    if (error instanceof ApiClientError && (error.status === 401 || ['ACCOUNT_SUSPENDED', 'EMAIL_NOT_VERIFIED'].includes(error.code))) {
      clearStudentSession()
    }
    throw error
  }
}

export function errorMessage(error: unknown) {
  return error instanceof ApiClientError ? error.message : 'İşlem tamamlanamadı. Lütfen tekrar deneyin.'
}
