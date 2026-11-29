// Client-side checks mirror backend/src/auth/validation.ts so users see errors
// before a request is sent. The backend remains the source of truth.
const ITU_EMAIL = /^[a-z0-9._%+-]+@itu\.edu\.tr$/

export type SignUpValues = { displayName: string; email: string; password: string; passwordConfirm: string }
export type SignUpErrors = Partial<Record<keyof SignUpValues, string>>

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

export function emailError(value: string): string | undefined {
  const email = normalizeEmail(value)
  if (!email) return 'E-posta adresini girin.'
  if (email.length > 254 || !ITU_EMAIL.test(email)) return 'Yalnızca @itu.edu.tr uzantılı e-posta adresleri kabul edilir.'
  return undefined
}

export function validateSignUp(values: SignUpValues): SignUpErrors {
  const errors: SignUpErrors = {}
  const displayName = values.displayName.trim()
  if (!displayName) errors.displayName = 'Görünen adını gir.'
  else if (displayName.length > 100) errors.displayName = 'Görünen ad en fazla 100 karakter olabilir.'
  const email = emailError(values.email)
  if (email) errors.email = email
  // Passwords are never trimmed: spaces are part of the password.
  if (values.password.length < 8 || values.password.length > 128) errors.password = 'Şifre 8–128 karakter olmalıdır.'
  if (!values.passwordConfirm) errors.passwordConfirm = 'Şifreni tekrar gir.'
  else if (values.passwordConfirm !== values.password) errors.passwordConfirm = 'Şifreler eşleşmiyor.'
  return errors
}

export function codeError(value: string): string | undefined {
  return /^\d{6}$/.test(value) ? undefined : 'E-postadaki altı haneli kodu gir.'
}
