import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import {
  clearStudentSession,
  restoreSessionFromStorage,
  SESSION_STORAGE_KEY,
  signIn,
} from '../src/features/content/session'

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
const student = { id: 'u1', displayName: 'Ada Yılmaz', role: 'USER' as const }
const profile = {
  ...student,
  bio: 'İTÜ',
  ridesAsDriver: 0,
  ridesAsPassenger: 1,
  ratingCount: 0,
  averageRating: null,
  recentRatings: [],
}

type Entry = string | { pathname: string; state?: unknown }

function open(entry: Entry = '/giris') {
  return render(
    <MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

function requestBody(fetch: { mock: { calls: unknown[][] } }, call = 0) {
  return JSON.parse(String((fetch.mock.calls[call][1] as RequestInit).body))
}

afterEach(() => {
  clearStudentSession()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('login page (/giris)', () => {
  test('opens directly from the header link with Turkish title and password toggle', async () => {
    const user = userEvent.setup()
    open('/')
    const header = screen.getByRole('banner')
    await user.click(within(header).getByRole('link', { name: 'Giriş' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Giriş yap' })).toBeInTheDocument()
    expect(document.title).toBe('Giriş yap | İTÜ ShareMaxxing')

    const password = screen.getByLabelText(/^Şifre \*?$/)
    expect(password).toHaveAttribute('type', 'password')
    const toggle = screen.getByRole('button', { name: 'Girdiğin şifreyi göster' })
    await user.click(toggle)
    expect(password).toHaveAttribute('type', 'text')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
  })

  test('validates @itu.edu.tr email and required password before sending any request', async () => {
    const user = userEvent.setup()
    const fetch = vi.spyOn(globalThis, 'fetch')
    open('/giris')

    await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), 'ada@gmail.com')
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }))

    expect(screen.getByLabelText(/İTÜ e-posta adresi/)).toHaveFocus()
    expect(screen.getByText('Yalnızca @itu.edu.tr uzantılı e-posta adresleri kabul edilir.')).toBeInTheDocument()
    expect(screen.getByText('Şifreni gir.')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  test('shows backend errors for wrong credentials and offers a verification link for unverified accounts', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ error: { code: 'INVALID_CREDENTIALS', message: 'E-posta veya parola hatalı.' } }, 401))
      .mockResolvedValueOnce(json({ error: { code: 'EMAIL_NOT_VERIFIED', message: 'Önce e-posta adresinizi doğrulayın.' } }, 403))

    open('/giris')
    await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), 'Ada@ITU.edu.tr')
    await user.type(screen.getByLabelText(/^Şifre \*?$/), 'wrong-pass')
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('E-posta veya parola hatalı.')
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Giriş yap' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Önce e-posta adresinizi doğrulayın.')
    expect(within(alert).getByRole('link', { name: 'doğrulama sayfasına git' })).toHaveAttribute('href', '/dogrula')
  })

  test('logs in, persists session, keeps state across pages, and logs out from the header menu', async () => {
    const user = userEvent.setup()
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
      switch (String(path)) {
        case '/api/auth/login':
          return json({ accessToken: 'jwt-123', tokenType: 'Bearer', expiresIn: 3600, user: student })
        case '/api/notifications':
          return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
        case '/api/profiles/u1':
          return json({ profile })
        default:
          return json({ error: { code: 'NOT_FOUND', message: 'Bulunamadı' } }, 404)
      }
    })

    open('/giris')
    await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), '  Ada@ITU.edu.tr  ')
    await user.type(screen.getByLabelText(/^Şifre \*?$/), ' secret pass ')
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }))

    // Navigates to home page and stores session in localStorage.
    expect(await screen.findByRole('heading', { level: 1, name: 'Birlikte daha kolay.' })).toBeInTheDocument()
    expect(requestBody(fetch, 0)).toEqual({ email: 'ada@itu.edu.tr', password: ' secret pass ' })
    expect(JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? 'null')).toMatchObject({
      token: 'jwt-123',
      user: student,
    })

    // Navigating to /profil keeps the logged-in state without asking to log in again.
    const nav = screen.getByRole('navigation', { name: 'Ana menü' })
    await user.click(within(nav).getByRole('link', { name: 'Profilim' }))
    expect(await screen.findByRole('heading', { name: 'Ada Yılmaz' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Öğrenci girişi' })).toBeNull()

    // Open header account menu, verify role badge, and log out.
    const accountTrigger = screen.getByRole('button', { name: 'Hesap menüsü: Ada Yılmaz' })
    await user.click(accountTrigger)
    const menu = screen.getByRole('menu', { name: 'Hesap menüsü' })
    expect(within(menu).getByText('Öğrenci')).toBeInTheDocument()
    await user.click(within(menu).getByRole('menuitem', { name: 'Çıkış yap' }))

    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    expect(screen.getByRole('form', { name: 'Öğrenci girişi' })).toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Giriş' })).toBeInTheDocument()
  })

  test('redirects to a safe internal target from route state and ignores external URLs', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
      if (String(path) === '/api/auth/login') return json({ accessToken: 'jwt-1', expiresIn: 3600, user: student })
      if (String(path) === '/api/profiles/u1') return json({ profile })
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    const first = open({ pathname: '/giris', state: { from: '/profil' } })
    await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), 'ada@itu.edu.tr')
    await user.type(screen.getByLabelText(/^Şifre \*?$/), 'password123')
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }))
    expect(await screen.findByRole('heading', { name: 'Ada Yılmaz' })).toBeInTheDocument()
    first.unmount()

    clearStudentSession()
    open({ pathname: '/giris', state: { from: '//evil.example/phish' } })
    await user.type(screen.getByLabelText(/İTÜ e-posta adresi/), 'ada@itu.edu.tr')
    await user.type(screen.getByLabelText(/^Şifre \*?$/), 'password123')
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Birlikte daha kolay.' })).toBeInTheDocument()
  })

  test('shows signed-in status with role badge on /giris and allows signing out', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      json({ accessToken: 'jwt-mod', expiresIn: 3600, user: { id: 'm1', displayName: 'Deniz Kaya', role: 'MODERATOR' } }),
    )
    await signIn('deniz@itu.edu.tr', 'password123')

    open('/giris')
    const main = screen.getByRole('main')
    expect(within(main).getByText('Oturum açık')).toBeInTheDocument()
    expect(within(main).getByText('Deniz Kaya')).toBeInTheDocument()
    expect(within(main).getByText('Moderatör')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Çıkış yap' }))
    expect(screen.getByRole('form', { name: 'Giriş formu' })).toBeInTheDocument()
  })

  test('closes header account menu on Escape and returns focus to trigger', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
      if (String(path) === '/api/auth/login') return json({ accessToken: 'jwt-1', expiresIn: 3600, user: student })
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })
    await signIn('ada@itu.edu.tr', 'password123')

    open('/')
    const trigger = screen.getByRole('button', { name: 'Hesap menüsü: Ada Yılmaz' })
    await user.click(trigger)
    expect(screen.getByRole('menu', { name: 'Hesap menüsü' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu', { name: 'Hesap menüsü' })).toBeNull()
    expect(trigger).toHaveFocus()
  })
})

describe('persisted session recovery', () => {
  test('restores a stored session on reload and refreshes user details via /api/auth/me', async () => {
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ token: 'stored-jwt', user: student, expiresAt: Date.now() + 60_000 }),
    )
    restoreSessionFromStorage()

    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
      if (String(path) === '/api/auth/me') {
        return json({ user: { ...student, displayName: 'Ada Güncel', role: 'ADMIN' } })
      }
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open('/')
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Hesap menüsü: Ada Güncel' })).toBeInTheDocument()
    })
    expect(fetch).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer stored-jwt' }),
      }),
    )
    expect(JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? 'null').user.role).toBe('ADMIN')
  })

  test('clears a restored session if /api/auth/me rejects it (401/403)', async () => {
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ token: 'stale-jwt', user: student, expiresAt: Date.now() + 60_000 }),
    )
    restoreSessionFromStorage()

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
      if (String(path) === '/api/auth/me') {
        return json({ error: { code: 'ACCOUNT_SUSPENDED', message: 'Hesabınız askıya alınmış.' } }, 403)
      }
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open('/')
    await waitFor(() => {
      expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Giriş' })).toBeInTheDocument()
    })
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  test('ignores expired or malformed stored sessions and syncs logout across tabs', async () => {
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ token: 'old', user: student, expiresAt: Date.now() - 1000 }),
    )
    expect(restoreSessionFromStorage()).toBeNull()
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
      if (String(path) === '/api/auth/login') return json({ accessToken: 'jwt-tab', expiresIn: 3600, user: student })
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })
    await signIn('ada@itu.edu.tr', 'password123')
    open('/')
    expect(screen.getByRole('button', { name: 'Hesap menüsü: Ada Yılmaz' })).toBeInTheDocument()

    // Simulate logging out in another browser tab.
    act(() => {
      localStorage.removeItem(SESSION_STORAGE_KEY)
      window.dispatchEvent(new StorageEvent('storage', { key: SESSION_STORAGE_KEY, newValue: null }))
    })
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Giriş' })).toBeInTheDocument()
  })
})
