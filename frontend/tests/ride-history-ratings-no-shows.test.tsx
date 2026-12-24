import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { clearStudentSession, signIn } from '../src/features/content/session'

const userProfile = {
  id: 'user-driver',
  displayName: 'Mert Demo',
  bio: 'İTÜ Makina',
  ridesAsDriver: 3,
  ridesAsPassenger: 1,
  noShowCount: 2,
  ratingCount: 2,
  averageRating: 4.5,
  recentRatings: [{ score: 5, review: 'Çok dakik.' }],
}

const completedRide = {
  bookingId: '11111111-1111-1111-1111-111111111111',
  tripId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  role: 'DRIVER' as const,
  bookingStatus: 'COMPLETED' as const,
  originCity: { code: 34, name: 'İstanbul' },
  destinationCity: { code: 6, name: 'Ankara' },
  departureAt: '2026-12-01T08:00:00.000Z',
  completedAt: '2026-12-01T14:00:00.000Z',
  priceMinor: 35000,
  counterpart: { id: 'user-passenger', displayName: 'Elif Demo' },
  isFunded: false,
  myRatingSubmitted: false,
  bothRated: false,
  noShowReportedByMe: false,
  canReportNoShow: true,
}

const pastConfirmedRide = {
  bookingId: '22222222-2222-2222-2222-222222222222',
  tripId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  role: 'PASSENGER' as const,
  bookingStatus: 'CONFIRMED' as const,
  originCity: { code: 34, name: 'İstanbul' },
  destinationCity: { code: 35, name: 'İzmir' },
  departureAt: '2026-12-02T09:00:00.000Z',
  completedAt: null,
  priceMinor: 42000,
  counterpart: { id: 'user-driver-2', displayName: 'Kerem Demo' },
  isFunded: false,
  myRatingSubmitted: false,
  bothRated: false,
  noShowReportedByMe: false,
  canReportNoShow: true,
}

const summary = {
  ridesAsDriver: 3,
  ridesAsPassenger: 1,
  noShowCountAsDriver: 0,
  noShowCountAsPassenger: 1,
  totalNoShows: 1,
}

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })

function open(path: string) {
  render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AppRoutes />
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  clearStudentSession()
  vi.restoreAllMocks()
})

test('requires sign-in to view ride history screen', () => {
  open('/yolculuklar/gecmis')
  expect(screen.getByRole('form', { name: 'Öğrenci girişi' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Giriş yap' })).toBeInTheDocument()
})

test('lists ride history, filters by role and status, and submits a two-way rating', async () => {
  const user = userEvent.setup()
  let submitted = false
  let revealed = false

  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    const method = init?.method ?? 'GET'

    if (url === '/api/auth/login') {
      return json({ accessToken: 'token', user: userProfile })
    }
    if (url.startsWith('/api/ride-history')) {
      const rides = url.includes('role=DRIVER') ? [completedRide] : [completedRide, pastConfirmedRide]
      return json({ rides, summary, page: 1, hasMore: false })
    }
    if (url === `/api/ratings/booking/${completedRide.bookingId}` && method === 'GET') {
      return json({
        bookingId: completedRide.bookingId,
        direction: 'DRIVER_TO_PASSENGER',
        canRate: !submitted,
        revealed,
        myRating: submitted
          ? {
              bookingId: completedRide.bookingId,
              direction: 'DRIVER_TO_PASSENGER',
              score: 4,
              review: 'Zamanında geldi.',
              createdAt: '2026-12-06T12:00:00.000Z',
            }
          : null,
        otherRating: revealed
          ? {
              bookingId: completedRide.bookingId,
              direction: 'PASSENGER_TO_DRIVER',
              score: 5,
              review: 'Güvenli sürüş.',
              createdAt: '2026-12-06T11:00:00.000Z',
            }
          : null,
      })
    }
    if (url === '/api/ratings' && method === 'POST') {
      submitted = true
      revealed = false
      return json(
        {
          rating: {
            bookingId: completedRide.bookingId,
            direction: 'DRIVER_TO_PASSENGER',
            score: 4,
            review: 'Zamanında geldi.',
            createdAt: '2026-12-06T12:00:00.000Z',
          },
          revealed: false,
        },
        201,
      )
    }
    return json({ error: { message: 'Not mocked' } }, 404)
  })

  await signIn('mert.demo@itu.edu.tr', 'password')
  open('/yolculuklar/gecmis')

  expect(await screen.findByText('Yolculuk geçmişi ve değerlendirmeler')).toBeInTheDocument()
  expect(screen.getByText('Elif Demo')).toBeInTheDocument()
  expect(screen.getByText('Kerem Demo')).toBeInTheDocument()

  // Filter by DRIVER role.
  await user.click(screen.getByRole('button', { name: 'Sürücü olarak' }))
  expect(await screen.findByText('Elif Demo')).toBeInTheDocument()
  expect(screen.queryByText('Kerem Demo')).toBeNull()
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/ride-history?role=DRIVER&status=ALL',
    expect.any(Object),
  )

  // Open rating panel and submit 4 stars + review.
  await user.click(screen.getByRole('button', { name: 'Değerlendir' }))
  expect(await screen.findByRole('radiogroup', { name: 'Yıldız puanı' })).toBeInTheDocument()

  await user.click(screen.getByRole('radio', { name: /4 yıldız/ }))
  await user.type(screen.getByLabelText(/Yorum/), 'Zamanında geldi.')
  await user.click(screen.getByRole('button', { name: 'Değerlendirmeyi gönder' }))

  expect(fetchMock).toHaveBeenCalledWith(
    '/api/ratings',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        bookingId: completedRide.bookingId,
        score: 4,
        review: 'Zamanında geldi.',
      }),
    }),
  )

  // Waiting-for-other-party notice is displayed while revealed is false.
  expect(
    await screen.findByText(/Karşı taraf değerlendirmesini gönderdiğinde her iki puan da görünür olacak/),
  ).toBeInTheDocument()
  expect(screen.getByText('4 / 5')).toBeInTheDocument()
})

test('reveals both ratings once the counterpart has also rated', async () => {
  const user = userEvent.setup()

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input)
    if (url === '/api/auth/login') return json({ accessToken: 'token', user: userProfile })
    if (url.startsWith('/api/ride-history')) {
      return json({
        rides: [{ ...completedRide, myRatingSubmitted: true, bothRated: true }],
        summary,
        page: 1,
        hasMore: false,
      })
    }
    if (url === `/api/ratings/booking/${completedRide.bookingId}`) {
      return json({
        bookingId: completedRide.bookingId,
        direction: 'DRIVER_TO_PASSENGER',
        canRate: false,
        revealed: true,
        myRating: {
          bookingId: completedRide.bookingId,
          direction: 'DRIVER_TO_PASSENGER',
          score: 5,
          review: 'Harika yolcu.',
          createdAt: '2026-12-06T12:00:00.000Z',
        },
        otherRating: {
          bookingId: completedRide.bookingId,
          direction: 'PASSENGER_TO_DRIVER',
          score: 4,
          review: 'Rahat yolculuktu.',
          createdAt: '2026-12-06T12:05:00.000Z',
        },
      })
    }
    return json({ error: { message: 'Not mocked' } }, 404)
  })

  await signIn('mert.demo@itu.edu.tr', 'password')
  open('/yolculuklar/gecmis')

  await user.click(await screen.findByRole('button', { name: 'Değerlendirme durumu' }))
  expect(await screen.findByText('Harika yolcu.')).toBeInTheDocument()
  expect(screen.getByText('Rahat yolculuktu.')).toBeInTheDocument()
  expect(screen.getByText('Karşılıklı görünür')).toBeInTheDocument()
})

test('records a no-show report with optional details and displays errors on failure', async () => {
  const user = userEvent.setup()
  let reported = false
  let firstAttempt = true

  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    const method = init?.method ?? 'GET'

    if (url === '/api/auth/login') return json({ accessToken: 'token', user: userProfile })
    if (url.startsWith('/api/ride-history')) {
      return json({ rides: [pastConfirmedRide], summary, page: 1, hasMore: false })
    }
    if (url === `/api/no-shows/booking/${pastConfirmedRide.bookingId}` && method === 'GET') {
      return json({
        bookingId: pastConfirmedRide.bookingId,
        bookingStatus: 'CONFIRMED',
        missingPartyTarget: 'DRIVER',
        canReport: !reported,
        reportedByMe: reported,
        myReport: reported
          ? {
              id: 'ns-1',
              bookingId: pastConfirmedRide.bookingId,
              missingParty: 'DRIVER',
              details: '25 dakika bekledim.',
              createdAt: '2026-12-06T12:10:00.000Z',
            }
          : null,
      })
    }
    if (url === '/api/no-shows' && method === 'POST') {
      if (firstAttempt) {
        firstAttempt = false
        return json({ error: { message: 'Geçici bağlantı hatası.' } }, 500)
      }
      reported = true
      return json(
        {
          noShow: {
            id: 'ns-1',
            bookingId: pastConfirmedRide.bookingId,
            missingParty: 'DRIVER',
            details: '25 dakika bekledim.',
            createdAt: '2026-12-06T12:10:00.000Z',
          },
        },
        201,
      )
    }
    return json({ error: { message: 'Not mocked' } }, 404)
  })

  await signIn('elif.demo@itu.edu.tr', 'password')
  open('/yolculuklar/gecmis')

  await user.click(await screen.findByRole('button', { name: 'Gelmedi bildir' }))
  expect(
    await screen.findByText(/ödeme veya rezervasyon durumunu değiştirmez/),
  ).toBeInTheDocument()

  await user.type(screen.getByLabelText(/Açıklama/), '25 dakika bekledim.')
  await user.click(screen.getByRole('button', { name: 'Gelmeme kaydını onayla' }))

  // First attempt fails and displays alert.
  expect(await screen.findByRole('alert')).toHaveTextContent('Geçici bağlantı hatası.')

  // Retry succeeds.
  await user.click(screen.getByRole('button', { name: 'Gelmeme kaydını onayla' }))

  expect(fetchMock).toHaveBeenCalledWith(
    '/api/no-shows',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        bookingId: pastConfirmedRide.bookingId,
        details: '25 dakika bekledim.',
      }),
    }),
  )
  expect(await screen.findByText('Bu yolculuk için gelmeme kaydınız oluşturuldu.')).toBeInTheDocument()
  expect(screen.getByText('25 dakika bekledim.')).toBeInTheDocument()
  expect(screen.getByText('Gelmeme bildirildi')).toBeInTheDocument()
})

test('shows noShowCount on profiles and history shortcut on own profile', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input)
    if (url === '/api/auth/login') return json({ accessToken: 'token', user: userProfile })
    if (url === `/api/profiles/${userProfile.id}`) return json({ profile: userProfile })
    if (url === '/api/profiles/other-user') {
      return json({
        profile: { ...userProfile, id: 'other-user', displayName: 'Deniz Demo', noShowCount: 1 },
      })
    }
    return json({ error: { message: 'Not mocked' } }, 404)
  })

  await signIn('mert.demo@itu.edu.tr', 'password')
  open('/profil')

  expect(await screen.findByText('2 kayıt')).toBeInTheDocument()
  const historyLink = screen.getByRole('link', { name: /Geçmiş ve değerlendirmeler/ })
  expect(historyLink).toHaveAttribute('href', '/yolculuklar/gecmis')

  cleanup()
  open('/profil/other-user')
  expect(await screen.findByText('1 kayıt')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Geçmiş ve değerlendirmeler/ })).toBeNull()
})

test('hides the no-show report button once a completed ride is mutually rated', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input)
    if (url === '/api/auth/login') return json({ accessToken: 'token', user: userProfile })
    if (url.startsWith('/api/ride-history')) {
      return json({
        rides: [{ ...completedRide, myRatingSubmitted: true, bothRated: true, canReportNoShow: true }],
        summary,
        page: 1,
        hasMore: false,
      })
    }
    return json({ error: { message: 'Not mocked' } }, 404)
  })

  await signIn('mert.demo@itu.edu.tr', 'password')
  open('/yolculuklar/gecmis')

  expect(await screen.findByText('Karşılıklı değerlendirildi')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Gelmedi bildir' })).toBeNull()
})
