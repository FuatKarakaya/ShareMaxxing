import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { clearStudentSession } from '../src/features/content/session'
import { validateSignUp } from '../src/features/auth/validation'

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
const noContent = () => new Response(null, { status: 204 })
type Entry = string | { pathname: string; state: unknown }
function open(entry: Entry) {
  render(<MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AppRoutes /></MemoryRouter>)
}
function body(fetch: { mock: { calls: unknown[][] } }, call = 0) {
  return JSON.parse(String((fetch.mock.calls[call][1] as RequestInit).body))
}
const verifyForm = () => screen.getByRole('form', { name: 'E-posta doğrulama formu' })

async function fillSignUp(user: ReturnType<typeof userEvent.setup>, values: { name?: string; email?: string; password?: string; confirm?: string }) {
  if (values.name !== undefined) await user.type(screen.getByLabelText(/Görünen ad/), values.name)
  if (values.email !== undefined) await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), values.email)
  if (values.password !== undefined) await user.type(screen.getByLabelText(/^Şifre \*?$/), values.password)
  if (values.confirm !== undefined) await user.type(screen.getByLabelText(/Şifre \(tekrar\)/), values.confirm)
}

afterEach(() => { clearStudentSession(); vi.useRealTimers(); vi.restoreAllMocks() })

describe('sign-up validation rules', () => {
  test('mirror the backend rules', () => {
    expect(validateSignUp({ displayName: ' Ada ', email: ' Ada@ITU.edu.tr ', password: '  pass  ', passwordConfirm: '  pass  ' })).toEqual({})
    expect(validateSignUp({ displayName: '   ', email: 'ada@itu.edu.tr.evil.com', password: 'short', passwordConfirm: 'other' })).toEqual({
      displayName: 'Görünen adını gir.',
      email: 'Yalnızca @itu.edu.tr uzantılı e-posta adresleri kabul edilir.',
      password: 'Şifre 8–128 karakter olmalıdır.',
      passwordConfirm: 'Şifreler eşleşmiyor.',
    })
    expect(validateSignUp({ displayName: 'x'.repeat(101), email: 'ada@student.itu.edu.tr', password: 'p'.repeat(129), passwordConfirm: '' })).toEqual({
      displayName: 'Görünen ad en fazla 100 karakter olabilir.',
      email: 'Yalnızca @itu.edu.tr uzantılı e-posta adresleri kabul edilir.',
      password: 'Şifre 8–128 karakter olmalıdır.',
      passwordConfirm: 'Şifreni tekrar gir.',
    })
  })
})

describe('sign-up page', () => {
  test('opens directly with a Turkish title and mobile-friendly fields', () => {
    open('/kayit')
    expect(screen.getByRole('heading', { level: 1, name: 'Kayıt ol' })).toBeInTheDocument()
    expect(document.title).toBe('Kayıt ol | İTÜ ShareMaxxing')
    const email = screen.getByLabelText(/İTÜ e-posta adresi/)
    expect(email).toHaveAttribute('type', 'email')
    expect(email).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByLabelText(/^Şifre \*?$/)).toHaveAttribute('autocomplete', 'new-password')
  })

  test('shows field errors, focuses the first one and sends nothing for invalid input', async () => {
    const user = userEvent.setup()
    const fetch = vi.spyOn(globalThis, 'fetch')
    open('/kayit')
    await fillSignUp(user, { email: 'ada@gmail.com', password: 'short', confirm: 'different' })
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }))
    expect(screen.getByLabelText(/Görünen ad/)).toHaveFocus()
    expect(screen.getByLabelText(/Görünen ad/)).toHaveAccessibleDescription(/Görünen adını gir\./)
    expect(screen.getByLabelText(/İTÜ e-posta adresi/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Yalnızca @itu.edu.tr uzantılı e-posta adresleri kabul edilir.')).toBeInTheDocument()
    expect(screen.getByText('Şifre 8–128 karakter olmalıdır.')).toBeInTheDocument()
    expect(screen.getByText('Şifreler eşleşmiyor.')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  test('creates the account and continues to verification with the email filled in', async () => {
    const user = userEvent.setup()
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json({
      user: { id: 'u1', email: 'ada@itu.edu.tr', displayName: 'Ada' }, verificationRequired: true, verificationEmailSent: true,
    }, 201))
    open('/kayit')
    await fillSignUp(user, { name: '  Ada  ', email: ' Ada@ITU.edu.tr ', password: ' secret pass ', confirm: ' secret pass ' })
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'E-posta doğrulama' })).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith('/api/auth/signup', expect.objectContaining({ method: 'POST' }))
    // Trimmed name and email, untouched password, and no confirmation field.
    expect(body(fetch)).toEqual({ displayName: 'Ada', email: 'ada@itu.edu.tr', password: ' secret pass ' })
    expect(screen.getByRole('status')).toHaveTextContent('Doğrulama kodu ada@itu.edu.tr adresine gönderildi.')
    expect(screen.getByLabelText(/İTÜ e-posta adresi/)).toHaveValue('ada@itu.edu.tr')
    expect(screen.getByRole('button', { name: /Yeni kod iste \(\d+ sn\)/ })).toBeDisabled()
    expect(document.title).toBe('E-posta doğrulama | İTÜ ShareMaxxing')
  })

  test('explains when the account exists but the code email could not be sent', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json({
      user: { id: 'u1', email: 'ada@itu.edu.tr', displayName: 'Ada' }, verificationRequired: true, verificationEmailSent: false,
    }, 201))
    open('/kayit')
    await fillSignUp(user, { name: 'Ada', email: 'ada@itu.edu.tr', password: 'password1', confirm: 'password1' })
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }))
    expect(await screen.findByText('Hesabın oluşturuldu, ancak kod e-postası gönderilemedi')).toBeInTheDocument()
  })

  test('shows the backend error for a duplicate email and links to verification', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json({ error: { code: 'EMAIL_ALREADY_EXISTS', message: 'Bu e-posta adresi zaten kayıtlı.' } }, 409))
    open('/kayit')
    await fillSignUp(user, { name: 'Ada', email: 'Ada@itu.edu.tr', password: 'password1', confirm: 'password1' })
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Bu e-posta adresi zaten kayıtlı.')
    expect(screen.getByRole('button', { name: 'Kayıt ol' })).toBeEnabled()
    await user.click(within(alert).getByRole('link', { name: 'doğrulama kodunu gir' }))
    expect(screen.getByLabelText(/İTÜ e-posta adresi/)).toHaveValue('ada@itu.edu.tr')
    // Arriving from a duplicate sign-up does not claim that a new code was sent.
    expect(screen.queryByText('Kayıt alındı')).toBeNull()
  })

  test('is reachable from the sign-in prompt of a protected section', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch')
    open('/forum')
    await user.click(screen.getByRole('link', { name: 'Kayıt ol' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Kayıt ol' })).toBeInTheDocument()
  })
})

describe('verification page', () => {
  test('offers a numeric one-time-code field and keeps only six digits', async () => {
    const user = userEvent.setup()
    open('/dogrula')
    const code = screen.getByLabelText(/Doğrulama kodu/)
    expect(code).toHaveAttribute('inputmode', 'numeric')
    expect(code).toHaveAttribute('autocomplete', 'one-time-code')
    await user.click(code)
    await user.paste('12 34-5678')
    expect(code).toHaveValue('123456')
  })

  test('validates before sending and shows the backend error for a wrong code', async () => {
    const user = userEvent.setup()
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json({
      error: { code: 'INVALID_VERIFICATION_CODE', message: 'Kod geçersiz veya süresi dolmuş. Gerekirse yeni kod isteyin.' },
    }, 400))
    open('/dogrula')
    await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), 'ada@itu.edu.tr')
    await user.type(screen.getByLabelText(/Doğrulama kodu/), '12345')
    await user.click(screen.getByRole('button', { name: 'Hesabı doğrula' }))
    expect(screen.getByText('E-postadaki altı haneli kodu gir.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Doğrulama kodu/)).toHaveFocus()
    expect(fetch).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText(/Doğrulama kodu/), '9')
    await user.click(screen.getByRole('button', { name: 'Hesabı doğrula' }))
    expect(await within(verifyForm()).findByRole('alert')).toHaveTextContent('Kod geçersiz veya süresi dolmuş.')
    expect(body(fetch)).toEqual({ email: 'ada@itu.edu.tr', code: '123459' })
  })

  test('activates the account with the right code and points to sign-in', async () => {
    const user = userEvent.setup()
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(noContent())
    open({ pathname: '/dogrula', state: { email: 'ada@itu.edu.tr', emailSent: true } })
    await user.type(screen.getByLabelText(/Doğrulama kodu/), '042613')
    await user.click(screen.getByRole('button', { name: 'Hesabı doğrula' }))
    expect(await screen.findByText('Hesabın doğrulandı')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith('/api/auth/verification/verify', expect.objectContaining({ method: 'POST' }))
    expect(body(fetch)).toEqual({ email: 'ada@itu.edu.tr', code: '042613' })
    await user.click(screen.getByRole('link', { name: 'Giriş yap' }))
    expect(screen.getByRole('form', { name: 'Öğrenci girişi' })).toBeInTheDocument()
  })

  test('requests a new code, then waits for the cooldown before allowing another', async () => {
    // Fake only the clock and interval so Testing Library's own timeouts keep running.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    const user = userEvent.setup()
    const message = 'Hesap doğrulama bekliyorsa kod gönderilir. Gerekirse bir dakika sonra yeniden deneyin.'
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ message }, 202))
    open('/dogrula')
    await user.click(screen.getByRole('button', { name: 'Yeni kod iste' }))
    expect(screen.getByText('E-posta adresini girin.')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), 'Ada@itu.edu.tr')
    await user.click(screen.getByRole('button', { name: 'Yeni kod iste' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith('/api/auth/verification/resend', expect.objectContaining({ method: 'POST' }))
    expect(body(fetch)).toEqual({ email: 'ada@itu.edu.tr' })
    expect(screen.getByRole('button', { name: 'Yeni kod iste (60 sn)' })).toBeDisabled()
    act(() => { vi.advanceTimersByTime(30_000) })
    expect(screen.getByRole('button', { name: 'Yeni kod iste (30 sn)' })).toBeDisabled()
    act(() => { vi.advanceTimersByTime(30_000) })
    expect(screen.getByRole('button', { name: 'Yeni kod iste' })).toBeEnabled()
  })

  test('shows a rate-limit error from the backend', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json({ error: { code: 'RATE_LIMITED', message: 'Çok fazla istek. Lütfen daha sonra tekrar deneyin.' } }, 429))
    open('/dogrula')
    await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), 'ada@itu.edu.tr')
    await user.click(screen.getByRole('button', { name: 'Yeni kod iste' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Çok fazla istek.')
    expect(screen.getByRole('button', { name: 'Yeni kod iste' })).toBeEnabled()
  })
})
