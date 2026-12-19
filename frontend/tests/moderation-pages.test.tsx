import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { clearStudentSession, signIn, type StudentRole } from '../src/features/content/session'
import type { ModerationCase, ModerationListResponse } from '../src/features/moderation/types'

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })

const aiHousingCase: ModerationCase = {
  id: 'case-ai-housing',
  source: 'AI',
  status: 'ACTIVE',
  reason: 'İlan metninde hakaret tespit edildi.',
  aiModel: 'demo-mod-v1',
  aiScore: 0.92,
  aiUnavailable: false,
  resolution: null,
  resolutionNote: null,
  resolvedAt: null,
  createdAt: '2026-12-05T14:00:00.000Z',
  updatedAt: '2026-12-05T14:00:00.000Z',
  reporter: null,
  reviewer: null,
  targetType: 'HOUSING',
  targetId: 'housing-1',
  target: {
    type: 'HOUSING',
    id: 'housing-1',
    title: 'Hakaretli oda ilanı',
    description: 'Uygunsuz açıklama metni.',
    listingType: 'HAVE_ROOM',
    district: 'Sarıyer',
    status: 'ACTIVE',
    hiddenAt: null,
    author: { id: 'u-owner', displayName: 'Deniz Arslan', role: 'USER', status: 'ACTIVE' },
  },
}

const aiUnavailableCase: ModerationCase = {
  id: 'case-ai-down',
  source: 'AI',
  status: 'ACTIVE',
  reason: 'AI_UNAVAILABLE',
  aiModel: null,
  aiScore: null,
  aiUnavailable: true,
  resolution: null,
  resolutionNote: null,
  resolvedAt: null,
  createdAt: '2026-12-05T15:00:00.000Z',
  updatedAt: '2026-12-05T15:00:00.000Z',
  reporter: null,
  reviewer: null,
  targetType: 'POST',
  targetId: 'post-1',
  target: {
    type: 'POST',
    id: 'post-1',
    kind: 'QUESTION',
    parentPostId: null,
    title: 'Yemekhane sorusu',
    body: 'Cumartesi açık mı?',
    hiddenAt: null,
    author: { id: 'u-elif', displayName: 'Elif Yılmaz', role: 'USER', status: 'ACTIVE' },
  },
}

const userTargetCase: ModerationCase = {
  id: 'case-user-1',
  source: 'USER',
  status: 'ACTIVE',
  reason: 'Tekrarlayan spam mesajlar',
  aiModel: null,
  aiScore: null,
  aiUnavailable: false,
  resolution: null,
  resolutionNote: null,
  resolvedAt: null,
  createdAt: '2026-12-05T16:00:00.000Z',
  updatedAt: '2026-12-05T16:00:00.000Z',
  reporter: { id: 'u-elif', displayName: 'Elif Yılmaz' },
  reviewer: null,
  targetType: 'USER',
  targetId: 'u-bad',
  target: {
    type: 'USER',
    id: 'u-bad',
    displayName: 'Sorunlu Hesap',
    role: 'USER',
    status: 'ACTIVE',
    bio: 'Test biyografi',
  },
}

const listPayload: ModerationListResponse = {
  cases: [aiHousingCase, aiUnavailableCase, userTargetCase],
  counts: { active: 3, activeUserReports: 1, activeAiFlags: 1, activeAiUnavailable: 1, solved: 2 },
  page: 1,
  hasMore: false,
}

function open(path = '/moderasyon') {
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
        user: { id: `u-${role}`, displayName: 'Ayşe Çelik', role },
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

describe('moderation queue and action pages (/moderasyon, WBS-25.2)', () => {
  test('lists user reports, AI flags, and AI-unavailable cases, applies filters, and hides + warns owner (SC-07)', async () => {
    const user = userEvent.setup()
    const fetch = await loginAs('MODERATOR', async (url, init) => {
      if (url === `/api/moderation/cases/${aiHousingCase.id}/resolve` && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { note?: string }
        return json({
          case: {
            ...aiHousingCase,
            status: 'SOLVED',
            resolution: 'CONTENT_HIDDEN',
            resolutionNote: body.note ?? null,
            resolvedAt: '2026-12-05T17:00:00.000Z',
            reviewer: { id: 'u-MODERATOR', displayName: 'Ayşe Çelik' },
          },
          closedRelatedCount: 0,
        })
      }
      if (url === `/api/moderation/cases/${aiHousingCase.id}`) {
        return json({ case: aiHousingCase, relatedOpenCaseCount: 0 })
      }
      if (url.startsWith('/api/moderation/cases')) {
        return json(listPayload)
      }
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open('/moderasyon')

    expect(await screen.findByText('Hakaretli oda ilanı (Sarıyer)')).toBeInTheDocument()
    expect(screen.getByText('Yapay zeka uyarısı (%92)')).toBeInTheDocument()
    expect(screen.getAllByText('Yapay zeka erişilemedi').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('Kullanıcı bildirimi').length).toBeGreaterThanOrEqual(2)

    // Filter by AI unavailable source.
    await user.selectOptions(screen.getByLabelText('Kaynak'), 'AI_UNAVAILABLE')
    expect(fetch).toHaveBeenCalledWith(
      '/api/moderation/cases?source=AI&aiUnavailable=true',
      expect.any(Object),
    )

    // Open detail for AI-flagged housing listing.
    await user.click(screen.getByRole('link', { name: 'Hakaretli oda ilanı (Sarıyer)' }))
    expect(await screen.findByRole('heading', { name: 'Moderasyon kararı' })).toBeInTheDocument()

    // Default action for content is HIDE_CONTENT; tick warnUser + enter note (SC-07).
    await user.click(screen.getByLabelText('İçerik sahibini ayrıca uyar'))
    await user.type(screen.getByLabelText(/Moderasyon notu/), 'Hakaret içeren ilan gizlendi.')
    await user.click(screen.getByRole('button', { name: 'Kararı uygula' }))

    expect(await screen.findByText('Moderasyon kaydı çözümlendi')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      `/api/moderation/cases/${aiHousingCase.id}/resolve`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          action: 'HIDE_CONTENT',
          note: 'Hakaret içeren ilan gizlendi.',
          warnUser: true,
        }),
      }),
    )
  })

  test('shows NFR-10 warning on AI-unavailable cases and allows dismissing them', async () => {
    const user = userEvent.setup()
    const fetch = await loginAs('ADMIN', async (url, init) => {
      if (url === `/api/moderation/cases/${aiUnavailableCase.id}/resolve` && init?.method === 'POST') {
        return json({
          case: {
            ...aiUnavailableCase,
            status: 'SOLVED',
            resolution: 'DISMISSED',
            resolvedAt: '2026-12-05T17:10:00.000Z',
            reviewer: { id: 'u-ADMIN', displayName: 'Ayşe Çelik' },
          },
          closedRelatedCount: 0,
        })
      }
      if (url === `/api/moderation/cases/${aiUnavailableCase.id}`) {
        return json({ case: aiUnavailableCase, relatedOpenCaseCount: 0 })
      }
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open(`/moderasyon/${aiUnavailableCase.id}`)

    expect(await screen.findByText('Yapay zeka kontrolü tamamlanamadı')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Bildirimi reddet/ }))
    await user.click(screen.getByRole('button', { name: 'Kararı uygula' }))

    expect(await screen.findByText('Moderasyon kaydı çözümlendi')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      `/api/moderation/cases/${aiUnavailableCase.id}/resolve`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ action: 'DISMISS' }) }),
    )
  })

  test('omits HIDE_CONTENT on USER targets and supports resolving related sibling cases', async () => {
    const user = userEvent.setup()
    const fetch = await loginAs('MODERATOR', async (url, init) => {
      if (url === `/api/moderation/cases/${userTargetCase.id}/resolve` && init?.method === 'POST') {
        return json({
          case: {
            ...userTargetCase,
            status: 'SOLVED',
            resolution: 'USER_SUSPENDED',
            resolvedAt: '2026-12-05T17:20:00.000Z',
            reviewer: { id: 'u-MODERATOR', displayName: 'Ayşe Çelik' },
          },
          closedRelatedCount: 2,
        })
      }
      if (url === `/api/moderation/cases/${userTargetCase.id}`) {
        return json({ case: userTargetCase, relatedOpenCaseCount: 2 })
      }
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open(`/moderasyon/${userTargetCase.id}`)

    expect(await screen.findByText('Sorunlu Hesap')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /İçeriği gizle/ })).toBeNull()

    await user.click(screen.getByRole('radio', { name: /Kullanıcıyı askıya al/ }))
    await user.click(screen.getByLabelText(/diğer 2 açık kaydı da bu kararla kapat/))
    await user.click(screen.getByRole('button', { name: 'Kararı uygula' }))

    expect(await screen.findByText(/2 ek kayıt da kapatıldı/)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      `/api/moderation/cases/${userTargetCase.id}/resolve`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ action: 'SUSPEND_USER', resolveRelated: true }),
      }),
    )
  })

  test('defaults to DISMISS and hides user/content sanctions when target content was deleted', async () => {
    const user = userEvent.setup()
    const deletedTargetCase: ModerationCase = {
      ...aiHousingCase,
      id: 'case-deleted-target',
      target: null,
    }
    const fetch = await loginAs('MODERATOR', async (url, init) => {
      if (url === `/api/moderation/cases/${deletedTargetCase.id}/resolve` && init?.method === 'POST') {
        return json({
          case: {
            ...deletedTargetCase,
            status: 'SOLVED',
            resolution: 'DISMISSED',
            resolvedAt: '2026-12-05T17:30:00.000Z',
            reviewer: { id: 'u-MODERATOR', displayName: 'Ayşe Çelik' },
          },
          closedRelatedCount: 0,
        })
      }
      if (url === `/api/moderation/cases/${deletedTargetCase.id}`) {
        return json({ case: deletedTargetCase, relatedOpenCaseCount: 0 })
      }
      return json({ notifications: [], unreadCount: 0, page: 1, hasMore: false })
    })

    open(`/moderasyon/${deletedTargetCase.id}`)

    expect(await screen.findByText('Hedef içerik mevcut değil')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /İçeriği gizle/ })).toBeNull()
    expect(screen.queryByRole('radio', { name: /Kullanıcıyı uyar/ })).toBeNull()
    expect(screen.queryByRole('radio', { name: /Kullanıcıyı askıya al/ })).toBeNull()
    expect(screen.getByRole('radio', { name: /Bildirimi reddet/ })).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Kararı uygula' }))
    expect(await screen.findByText('Moderasyon kaydı çözümlendi')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      `/api/moderation/cases/${deletedTargetCase.id}/resolve`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ action: 'DISMISS' }) }),
    )
  })

  test('blocks students from /moderasyon and never fetches /api/moderation/cases', async () => {
    const fetch = await loginAs('USER')
    open('/moderasyon')
    expect(screen.getByRole('heading', { level: 1, name: 'Bu sayfaya erişim iznin yok' })).toBeInTheDocument()
    expect(fetch.mock.calls.some(([url]) => String(url).startsWith('/api/moderation'))).toBe(false)
  })
})
