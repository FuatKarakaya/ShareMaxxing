import { apiRequest } from '../../lib/api'

// Contract: docs/AuthBackend.md (WBS-1.1 and WBS-1.2).
export type SignUpResult = {
  user: { id: string; email: string; displayName: string }
  verificationRequired: true
  verificationEmailSent: boolean
}

export function signUp(input: { displayName: string; email: string; password: string }) {
  return apiRequest<SignUpResult>('/auth/signup', { method: 'POST', body: JSON.stringify(input) })
}

export async function verifyEmail(email: string, code: string) {
  await apiRequest<null>('/auth/verification/verify', { method: 'POST', body: JSON.stringify({ email, code }) })
}

export function resendVerificationCode(email: string) {
  return apiRequest<{ message: string }>('/auth/verification/resend', { method: 'POST', body: JSON.stringify({ email }) })
}

// State passed from the sign-up page to the verification page.
export type VerificationRouteState = { email?: string; emailSent?: boolean } | null
