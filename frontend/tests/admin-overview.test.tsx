import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import type { AdminOverviewResponse } from '../src/features/admin/AdminOverview'
import { clearStudentSession, signIn, type StudentRole } from '../src/features/content/session'

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })

const sampleOverview: AdminOverviewResponse = {
  generatedAt: '2026-12-05T19:00:00.000Z',
  askidaBilet: {
    requests: {
      openCount: 2,
      openAmountMinor: 36000,
      poolOpenCount: 2,
      poolOpenAmountMinor: 36000,
      fundingCount: 0,
      fundingAmountMinor: 0,
      fundedCount: 3,
      fundedAmountMinor: 75000,
      cancelledCount: 1,
      expiredCount: 0,
      totalCount: 6,
    },
    ledger: {
      receivedMinor: 75000,
      heldMinor: 25000,
      releasedMinor: 50000,
      refundedMinor: 0,
      mismatchCount: 0,
      balanced: true,
    },
    platformLedger: {
      receivedMinor: 150000,
      heldMinor: 50000,
      releasedMinor: 100000,
      refundedMinor: 0,
      mismatchCount: 0,
      balanced: true,
    },
    recentRequests: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        status: 'OPEN',
        amountMinor: 18000,
        createdAt: '2026-12-05T18:00:00.000Z',
        expiresAt: '2026-12-06T18:00:00.000Z',
        paymentStatus: null,
        ledgerReceivedMinor: 0,
        ledgerHeldMinor: 0,
        ledgerReleasedMinor: 0,
        ledgerRefundedMinor: 0,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        status: 'FUNDED',
        amountMinor: 25000,
        createdAt: '2026-12-05T17:00:00.000Z',
        expiresAt: '2026-12-06T17:00:00.000Z',
        paymentStatus: 'HELD',
        ledgerReceivedMinor: 25000,
        ledgerHeldMinor: 25000,
        ledgerReleasedMinor: 0,
        ledgerRefundedMinor: 0,
      },
    ],
  },
  usage: {
    users: { total: 42, verified: 40, active: 41, suspended: 1, students: 39, moderators: 2, admins: 1 },
    trips: { total: 18, published: 10, completed: 6, cancelled: 2 },
    bookings: { total: 27, pendingPayment: 1, confirmed: 12, completed: 11, cancelled: 2, expired: 1, funded: 3 },
    housing: { total: 9, active: 7, closed: 2, hidden: 1 },
    forum: { questions: 14, answers: 21, hidden: 1 },
    moderation: { active: 4, solved: 9, activeUserReports: 2, activeAiFlags: 1, activeAiUnavailable: 1 },
  },
}

function open(path = '/yonetim') {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

async function loginAs(role: StudentRole, fetchMock?: (path: string) => Promise<Response>) {
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = String(input)
    if (path === '/api/auth/login') {
      return json({ accessToken: `jwt-${role}`, expiresIn: 3600, user: { id: `u-${role}`, displayName: 'Burak Şahin', role } })
    }
    if (fetchMock) return fetchMock(path)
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

describe('admin overview page (/yonetim, WBS-26.2)', () => {
  test('renders askıda bilet totals matching the ledger, anonymous request rows, and usage stats for admins', async () => {
    const user = userEvent.setup()
    const fetch = await loginAs('ADMIN', async (path) => {
      if (path === '/api/admin/overview') return json(sampleOverview)
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open('/yonetim')

    expect(await screen.findByRole('heading', { name: 'Askıda bilet özeti' })).toBeInTheDocument()
    expect(screen.getByText('Defterle uyumlu')).toBeInTheDocument()
    expect(screen.getByText('750.00 TL')).toBeInTheDocument()
    expect(screen.getByText('500.00 TL')).toBeInTheDocument()
    expect(screen.getByText('#11111111')).toBeInTheDocument()
    expect(screen.getByText('#22222222')).toBeInTheDocument()
    expect(screen.getByText('Tutuluyor')).toBeInTheDocument()

    expect(screen.getByRole('heading', { name: 'Kullanım istatistikleri' })).toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByText('35')).toBeInTheDocument() // 14 questions + 21 answers

    // Refresh button reloads /api/admin/overview
    const beforeCalls = fetch.mock.calls.filter(([url]) => String(url) === '/api/admin/overview').length
    await user.click(screen.getByRole('button', { name: 'Yenile' }))
    await screen.findByText('Defterle uyumlu')
    const afterCalls = fetch.mock.calls.filter(([url]) => String(url) === '/api/admin/overview').length
    expect(afterCalls).toBe(beforeCalls + 1)
  })

  test('highlights a ledger mismatch when balanced is false', async () => {
    const unbalanced: AdminOverviewResponse = {
      ...sampleOverview,
      askidaBilet: {
        ...sampleOverview.askidaBilet,
        ledger: { ...sampleOverview.askidaBilet.ledger, mismatchCount: 1, balanced: false },
      },
    }
    await loginAs('ADMIN', async (path) => {
      if (path === '/api/admin/overview') return json(unbalanced)
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open('/yonetim')
    expect(await screen.findByText('Defter uyuşmazlığı')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Ödeme defterinde uyuşmazlık tespit edildi')
  })

  test('shows an error alert with retry when /api/admin/overview fails, and recovers', async () => {
    const user = userEvent.setup()
    let fail = true
    await loginAs('ADMIN', async (path) => {
      if (path === '/api/admin/overview') {
        return fail
          ? json({ error: { code: 'INTERNAL_ERROR', message: 'Sunucu hatası.' } }, 500)
          : json(sampleOverview)
      }
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open('/yonetim')
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucu hatası.')

    fail = false
    await user.click(screen.getByRole('button', { name: 'Tekrar dene' }))
    expect(await screen.findByText('Defterle uyumlu')).toBeInTheDocument()
  })

  test('blocks moderators from /yonetim and never calls /api/admin/overview', async () => {
    const fetch = await loginAs('MODERATOR')
    open('/yonetim')
    expect(screen.getByRole('heading', { level: 1, name: 'Bu sayfaya erişim iznin yok' })).toBeInTheDocument()
    expect(fetch.mock.calls.some(([url]) => String(url) === '/api/admin/overview')).toBe(false)
  })
})
