import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import type { AdminUserRecord } from '../src/features/admin/AdminUsers'
import { clearStudentSession, signIn, type StudentRole } from '../src/features/content/session'

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })

const adminUser: AdminUserRecord = {
  id: 'u-admin',
  email: 'burak.demo@itu.edu.tr',
  displayName: 'Burak Şahin',
  role: 'ADMIN',
  status: 'ACTIVE',
  emailVerifiedAt: '2026-11-01T10:00:00.000Z',
  createdAt: '2026-11-01T10:00:00.000Z',
}

const studentUser: AdminUserRecord = {
  id: 'u-ayse',
  email: 'ayse.demo@itu.edu.tr',
  displayName: 'Ayşe Çelik',
  role: 'USER',
  status: 'ACTIVE',
  emailVerifiedAt: '2026-11-02T10:00:00.000Z',
  createdAt: '2026-11-02T10:00:00.000Z',
}

const suspendedUser: AdminUserRecord = {
  id: 'u-susp',
  email: 'askida@itu.edu.tr',
  displayName: 'Askıda Kullanıcı',
  role: 'USER',
  status: 'SUSPENDED',
  emailVerifiedAt: '2026-11-03T10:00:00.000Z',
  createdAt: '2026-11-03T10:00:00.000Z',
}

const unverifiedUser: AdminUserRecord = {
  id: 'u-unv',
  email: 'yeni@itu.edu.tr',
  displayName: 'Doğrulanmamış Öğrenci',
  role: 'USER',
  status: 'ACTIVE',
  emailVerifiedAt: null,
  createdAt: '2026-11-04T10:00:00.000Z',
}

function open(path = '/yonetim/kullanicilar') {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

async function loginAs(role: StudentRole, handler?: (url: string, init?: RequestInit) => Promise<Response>) {
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    if (url === '/api/auth/login') {
      return json({
        accessToken: `jwt-${role}`,
        expiresIn: 3600,
        user: { id: role === 'ADMIN' ? 'u-admin' : `u-${role}`, displayName: 'Burak Şahin', role },
      })
    }
    if (handler) return handler(url, init)
    return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
  })
  await signIn(`${role.toLowerCase()}@itu.edu.tr`, 'password123')
  return spy
}

afterEach(() => {
  clearStudentSession()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('admin user and role management UI (/yonetim/kullanicilar, WBS-26.1)', () => {
  test('searches users, promotes a student to moderator (SC-08), reactivates a suspended user, and protects self/unverified rows', async () => {
    const user = userEvent.setup()
    let records = [adminUser, studentUser, suspendedUser, unverifiedUser]

    const fetch = await loginAs('ADMIN', async (url, init) => {
      if (url.startsWith('/api/admin/users/') && init?.method === 'PATCH') {
        const id = url.split('/').pop()!
        const patch = JSON.parse(String(init.body)) as { role?: StudentRole; status?: 'ACTIVE' | 'SUSPENDED' }
        records = records.map(item => (item.id === id ? { ...item, ...patch } : item))
        return json({ user: records.find(item => item.id === id) })
      }
      if (url.startsWith('/api/admin/users')) {
        return json({ users: records, total: records.length, page: 1, hasMore: false })
      }
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open('/yonetim/kullanicilar')

    expect(await screen.findByText('Ayşe Çelik')).toBeInTheDocument()
    expect(screen.getByText('Sen')).toBeInTheDocument()
    expect(screen.getByText('Doğrulanmadı')).toBeInTheDocument()

    // Own row role select and unverified row role select are disabled.
    expect(screen.getByLabelText('Burak Şahin rolü')).toBeDisabled()
    expect(screen.getByLabelText('Doğrulanmamış Öğrenci rolü')).toBeDisabled()

    // Search form submits query and role filter.
    await user.type(screen.getByLabelText('Ad veya e-posta ara'), 'ayse')
    await user.selectOptions(screen.getByLabelText('Rol'), 'USER')
    await user.click(screen.getByRole('button', { name: 'Ara' }))
    expect(fetch).toHaveBeenCalledWith('/api/admin/users?q=ayse&role=USER', expect.any(Object))

    // Change Ayşe's role to MODERATOR and save.
    const ayseRow = screen.getByText('Ayşe Çelik').closest('li')!
    await user.selectOptions(within(ayseRow).getByLabelText('Ayşe Çelik rolü'), 'MODERATOR')
    await user.click(within(ayseRow).getByRole('button', { name: 'Rolü kaydet' }))
    expect(await screen.findByText(/Ayşe Çelik güncellendi: Moderatör/)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      '/api/admin/users/u-ayse',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ role: 'MODERATOR' }) }),
    )

    // Reactivate suspended user.
    const suspRow = screen.getByText('Askıda Kullanıcı').closest('li')!
    await user.click(within(suspRow).getByRole('button', { name: 'Etkinleştir' }))
    expect(await screen.findByText(/Askıda Kullanıcı güncellendi: Öğrenci · Aktif/)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      '/api/admin/users/u-susp',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'ACTIVE' }) }),
    )
  })

  test('blocks moderators from /yonetim/kullanicilar and never calls /api/admin/users', async () => {
    const fetch = await loginAs('MODERATOR')
    open('/yonetim/kullanicilar')
    expect(screen.getByRole('heading', { level: 1, name: 'Bu sayfaya erişim iznin yok' })).toBeInTheDocument()
    expect(fetch.mock.calls.some(([url]) => String(url).startsWith('/api/admin/users'))).toBe(false)
  })
})
