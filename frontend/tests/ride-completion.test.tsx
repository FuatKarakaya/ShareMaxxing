import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { clearStudentSession, signIn } from '../src/features/content/session'

const istanbul = { code: 34, name: 'İstanbul' }
const ankara = { code: 6, name: 'Ankara' }
const izmir = { code: 35, name: 'İzmir' }

type MockTrip = {
  id: string
  status: 'PUBLISHED' | 'CANCELLED' | 'COMPLETED'
  departureAt: string
  seatCapacity: number
  occupiedSeats: number
  freeSeats: number
  isFull: boolean
  priceMinor: number
  description: string | null
  contactDetails: string | null
  driverCompletedAt: string | null
  originCity: { code: number; name: string }
  destinationCity: { code: number; name: string }
  driver: {
    id: string
    displayName: string
    bio: string | null
    ratingSummary: { averageScore: number | null; ratingCount: number }
    ratings: never[]
  }
}

type MockBooking = {
  id: string
  status: 'PENDING_PAYMENT' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED'
  priceMinor: number
  paymentStatus: string | null
  reservationExpiresAt: string
  passengerCompletedAt: string | null
  completedAt: string | null
  trip: {
    id: string
    departureAt: string
    status: string
    driverCompletedAt: string | null
    originCity: { code: number; name: string }
    destinationCity: { code: number; name: string }
    driver: { id: string; displayName: string }
  }
}

let trips: MockTrip[] = []
let bookings: MockBooking[] = []
let completeError: { status: number; code: string; message: string } | null = null
let calls: Array<{ path: string; method: string; headers: Headers }> = []

const pastIso = new Date(Date.now() - 4 * 3_600_000).toISOString()
const futureIso = new Date(Date.now() + 24 * 3_600_000).toISOString()

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(async () => {
  clearStudentSession()
  completeError = null
  calls = []

  trips = [
    {
      id: 'trip-past',
      status: 'PUBLISHED',
      departureAt: pastIso,
      seatCapacity: 2,
      occupiedSeats: 1,
      freeSeats: 1,
      isFull: false,
      priceMinor: 35000,
      description: 'Geçmiş İzmir yolculuğu.',
      contactDetails: null,
      driverCompletedAt: null,
      originCity: istanbul,
      destinationCity: izmir,
      driver: {
        id: 'me',
        displayName: 'Ege',
        bio: null,
        ratingSummary: { averageScore: null, ratingCount: 0 },
        ratings: [],
      },
    },
    {
      id: 'trip-future',
      status: 'PUBLISHED',
      departureAt: futureIso,
      seatCapacity: 3,
      occupiedSeats: 0,
      freeSeats: 3,
      isFull: false,
      priceMinor: 40000,
      description: null,
      contactDetails: null,
      driverCompletedAt: null,
      originCity: istanbul,
      destinationCity: ankara,
      driver: {
        id: 'me',
        displayName: 'Ege',
        bio: null,
        ratingSummary: { averageScore: null, ratingCount: 0 },
        ratings: [],
      },
    },
  ]

  bookings = [
    {
      id: 'booking-past',
      status: 'CONFIRMED',
      priceMinor: 35000,
      paymentStatus: 'HELD',
      reservationExpiresAt: pastIso,
      passengerCompletedAt: null,
      completedAt: null,
      trip: {
        id: 'trip-other-past',
        departureAt: pastIso,
        status: 'PUBLISHED',
        driverCompletedAt: pastIso,
        originCity: istanbul,
        destinationCity: izmir,
        driver: { id: 'driver-2', displayName: 'Mert Kaya' },
      },
    },
  ]

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'
    calls.push({ path: url.pathname, method, headers: new Headers(init?.headers) })

    if (url.pathname === '/api/auth/login') {
      return json({ accessToken: 'test-token', user: { id: 'me', displayName: 'Ege', role: 'USER' } })
    }
    if (url.pathname === '/api/trips/mine' && method === 'GET') {
      return json({ trips })
    }
    const tripDetailMatch = url.pathname.match(/^\/api\/trips\/([^/]+)$/)
    if (tripDetailMatch && method === 'GET') {
      const found = trips.find((t) => t.id === tripDetailMatch[1])
      return found ? json({ trip: found }) : json({ error: { code: 'NOT_FOUND', message: 'Bulunamadı.' } }, 404)
    }
    const tripCompleteMatch = url.pathname.match(/^\/api\/trips\/([^/]+)\/complete$/)
    if (tripCompleteMatch && method === 'POST') {
      if (completeError) return json({ error: completeError }, completeError.status)
      const nowIso = new Date().toISOString()
      trips = trips.map((t) => (t.id === tripCompleteMatch[1] ? { ...t, driverCompletedAt: nowIso } : t))
      return json({ trip: trips.find((t) => t.id === tripCompleteMatch[1]), completedBookingCount: 0 })
    }
    if (url.pathname === '/api/bookings' && method === 'GET') {
      return json({ bookings })
    }
    if (url.pathname === '/api/waitlist' && method === 'GET') {
      return json({ entries: [] })
    }
    const bookingCompleteMatch = url.pathname.match(/^\/api\/bookings\/([^/]+)\/complete$/)
    if (bookingCompleteMatch && method === 'POST') {
      if (completeError) return json({ error: completeError }, completeError.status)
      const nowIso = new Date().toISOString()
      bookings = bookings.map((b) =>
        b.id === bookingCompleteMatch[1]
          ? {
              ...b,
              passengerCompletedAt: nowIso,
              completedAt: b.trip.driverCompletedAt ? nowIso : null,
              status: b.trip.driverCompletedAt ? 'COMPLETED' : b.status,
            }
          : b,
      )
      return json({ booking: bookings.find((b) => b.id === bookingCompleteMatch[1]) })
    }
    return json({ error: { code: 'NOT_FOUND', message: 'Bulunamadı.' } }, 404)
  })

  await signIn('student@itu.edu.tr', 'test-password')
})

afterEach(() => {
  cleanup()
  clearStudentSession()
  vi.restoreAllMocks()
})

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

test('driver sees completion button only on departed trips and confirms completion on /yolculuklar/benim and detail page', async () => {
  const user = userEvent.setup()
  open('/yolculuklar/benim')

  await screen.findByRole('link', { name: 'İstanbul → İzmir' })
  // Only the departed trip shows "Yolculuk tamamlandı", while the future trip keeps edit/cancel.
  expect(screen.getAllByRole('button', { name: 'Yolculuk tamamlandı' })).toHaveLength(1)
  expect(screen.getAllByRole('button', { name: 'Yolculuğu iptal et' })).toHaveLength(1)

  await user.click(screen.getByRole('button', { name: 'Yolculuk tamamlandı' }))

  expect(await screen.findByText(/Sürücü onayı verildi/)).toBeInTheDocument()
  const post = calls.find((c) => c.path === '/api/trips/trip-past/complete' && c.method === 'POST')
  expect(post?.headers.get('Authorization')).toBe('Bearer test-token')
  cleanup()

  // On trip detail page, after driver confirms, button is gone and status text is visible.
  open('/yolculuklar/trip-past')
  expect(await screen.findByText(/Sürücü onayı verildi/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Yolculuk tamamlandı' })).not.toBeInTheDocument()
})

test('passenger confirms completion after departure and shows waiting or API error feedback', async () => {
  const user = userEvent.setup()
  open('/yolculuklar/rezervasyonlarim')

  await screen.findByRole('link', { name: 'İstanbul → İzmir' })
  expect(screen.getByText(/Sürücü yolculuğu tamamladı/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Rezervasyonu iptal et' })).not.toBeInTheDocument()

  completeError = { status: 409, code: 'RIDE_NOT_STARTED', message: 'Yolculuk henüz başlamadı.' }
  await user.click(screen.getByRole('button', { name: 'Yolculuk tamamlandı' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Yolculuk henüz başlamadı.')

  completeError = null
  await user.click(screen.getByRole('button', { name: 'Yolculuk tamamlandı' }))
  expect(await screen.findByText(/Yolculuk tamamlandı \(/)).toBeInTheDocument()
  expect(screen.getByText('Tamamlandı')).toBeInTheDocument()
  cleanup()

  // When passenger confirms before the driver, a waiting message appears.
  bookings = [
    {
      ...bookings[0],
      id: 'booking-wait-driver',
      status: 'CONFIRMED',
      passengerCompletedAt: pastIso,
      completedAt: null,
      trip: { ...bookings[0].trip, driverCompletedAt: null },
    },
  ]
  open('/yolculuklar/rezervasyonlarim')
  expect(await screen.findByText(/Sürücü onayı bekleniyor/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Yolculuk tamamlandı' })).not.toBeInTheDocument()
})
