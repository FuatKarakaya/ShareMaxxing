import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { ADMIN_ROLES, canModerate, hasRole, isAdmin, MODERATOR_ROLES } from '../src/features/auth/roles'
import { clearStudentSession, signIn, type StudentRole } from '../src/features/content/session'

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

async function loginAs(role: StudentRole, displayName: string) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
    if (String(path) === '/api/auth/login') {
      return json({ accessToken: `jwt-${role}`, expiresIn: 3600, user: { id: `u-${role}`, displayName, role } })
    }
    return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
  })
  await signIn(`${role.toLowerCase()}@itu.edu.tr`, 'password123')
}

afterEach(() => {
  clearStudentSession()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('role helper checks', () => {
  test('enforces student, moderator, and admin permissions', () => {
    expect(canModerate(null)).toBe(false)
    expect(canModerate('USER')).toBe(false)
    expect(canModerate('MODERATOR')).toBe(true)
    expect(canModerate('ADMIN')).toBe(true)

    expect(isAdmin('USER')).toBe(false)
    expect(isAdmin('MODERATOR')).toBe(false)
    expect(isAdmin('ADMIN')).toBe(true)

    expect(hasRole('USER', MODERATOR_ROLES)).toBe(false)
    expect(hasRole('MODERATOR', ADMIN_ROLES)).toBe(false)
    expect(hasRole('ADMIN', ADMIN_ROLES)).toBe(true)
  })
})

describe('page-level role guards (/moderasyon and /yonetim)', () => {
  test('prompts visitors to sign in instead of rendering moderation or admin pages', () => {
    const first = open('/moderasyon')
    expect(screen.getByRole('form', { name: 'Öğrenci girişi' })).toBeInTheDocument()
    expect(screen.queryByText('Yetkili moderasyon alanı')).toBeNull()
    first.unmount()

    open('/yonetim')
    expect(screen.getByRole('form', { name: 'Öğrenci girişi' })).toBeInTheDocument()
    expect(screen.queryByText('Yetkili yönetici alanı')).toBeNull()
  })

  test('blocks students from both /moderasyon and /yonetim with a Turkish 403 screen and hides staff links', async () => {
    const user = userEvent.setup()
    await loginAs('USER', 'Elif Öğrenci')

    const first = open('/moderasyon/kuyruk')
    expect(screen.getByRole('heading', { level: 1, name: 'Bu sayfaya erişim iznin yok' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Bu sayfa yalnızca moderatör ve yönetici hesaplarına açıktır.')
    expect(screen.queryByText('Yetkili moderasyon alanı')).toBeNull()
    expect(document.title).toBe('Moderasyon | İTÜ ShareMaxxing')

    await user.click(screen.getByRole('button', { name: 'Hesap menüsü: Elif Öğrenci' }))
    const menu = screen.getByRole('menu', { name: 'Hesap menüsü' })
    expect(within(menu).queryByRole('menuitem', { name: 'Moderasyon' })).toBeNull()
    expect(within(menu).queryByRole('menuitem', { name: 'Yönetim' })).toBeNull()
    first.unmount()

    open('/yonetim/kullanicilar')
    expect(screen.getByRole('heading', { level: 1, name: 'Bu sayfaya erişim iznin yok' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Bu sayfa yalnızca yönetici (ADMIN) hesaplarına açıktır.')
    expect(screen.queryByText('Yetkili yönetici alanı')).toBeNull()
  })

  test('allows moderators into /moderasyon from the menu, but blocks them from /yonetim', async () => {
    const user = userEvent.setup()
    await loginAs('MODERATOR', 'Ayşe Moderatör')

    const first = open('/')
    await user.click(screen.getByRole('button', { name: 'Hesap menüsü: Ayşe Moderatör' }))
    const menu = screen.getByRole('menu', { name: 'Hesap menüsü' })
    expect(within(menu).queryByRole('menuitem', { name: 'Yönetim' })).toBeNull()
    await user.click(within(menu).getByRole('menuitem', { name: 'Moderasyon' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Moderasyon paneli' })).toBeInTheDocument()
    expect(screen.getByText('Yetkili moderasyon alanı')).toBeInTheDocument()
    expect(document.title).toBe('Moderasyon | İTÜ ShareMaxxing')
    first.unmount()

    open('/yonetim')
    expect(screen.getByRole('heading', { level: 1, name: 'Bu sayfaya erişim iznin yok' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Bu sayfa yalnızca yönetici (ADMIN) hesaplarına açıktır.')
    expect(screen.queryByText('Yetkili yönetici alanı')).toBeNull()
  })

  test('allows admins into both /moderasyon and /yonetim and removes access immediately on logout', async () => {
    const user = userEvent.setup()
    await loginAs('ADMIN', 'Burak Yönetici')

    open('/')
    await user.click(screen.getByRole('button', { name: 'Hesap menüsü: Burak Yönetici' }))
    const menu = screen.getByRole('menu', { name: 'Hesap menüsü' })
    expect(within(menu).getByRole('menuitem', { name: 'Moderasyon' })).toBeInTheDocument()
    await user.click(within(menu).getByRole('menuitem', { name: 'Yönetim' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Yönetim paneli' })).toBeInTheDocument()
    expect(screen.getByText('Yetkili yönetici alanı')).toBeInTheDocument()
    expect(document.title).toBe('Yönetim | İTÜ ShareMaxxing')

    // Logging out while on /yonetim immediately gates the page again.
    await user.click(screen.getByRole('button', { name: 'Hesap menüsü: Burak Yönetici' }))
    await user.click(within(screen.getByRole('menu', { name: 'Hesap menüsü' })).getByRole('menuitem', { name: 'Çıkış yap' }))
    expect(screen.getByRole('form', { name: 'Öğrenci girişi' })).toBeInTheDocument()
    expect(screen.queryByText('Yetkili yönetici alanı')).toBeNull()
  })
})
