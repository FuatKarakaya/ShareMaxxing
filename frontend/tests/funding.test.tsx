import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { clearStudentSession, signIn } from '../src/features/content/session'
import { formatRequestDay } from '../src/features/funding/fundingFormat'

// Askıda bilet request form and pool page (WBS-12.2, FR-21, FR-22, NFR-07).

const istanbul = { code: 34, name: 'İstanbul' }
const bursa = { code: 16, name: 'Bursa' }
const izmir = { code: 35, name: 'İzmir' }
const openTrip = {
  id: 'trip-1',
  status: 'PUBLISHED',
  departureAt: '2026-12-20T09:00:00.000Z',
  seatCapacity: 3,
  occupiedSeats: 1,
  freeSeats: 2,
  isFull: false,
  priceMinor: 27500,
  description: null,
  contactDetails: null,
  originCity: istanbul,
  destinationCity: bursa,
  driver: { id: 'driver-1', displayName: 'Mert Yılmaz', bio: null, ratingSummary: { averageScore: null, ratingCount: 0 }, ratings: [] },
}
const tripSummary = { id: 'trip-1', departureAt: openTrip.departureAt, originCity: istanbul, destinationCity: bursa }
const openRequest = {
  id: 'request-1',
  status: 'OPEN',
  amountMinor: 27500,
  createdAt: '2026-11-29T09:00:00.000Z',
  expiresAt: openTrip.departureAt,
  trip: tripSummary,
}

type ApiError = { status: number; code: string; message: string }
let detailTrip = openTrip
let mine: Array<Record<string, unknown>> = []
let pool: Array<Record<string, unknown>> = []
let createError: ApiError | null = null
let calls: Array<{ path: string; method: string; body: string | null }> = []

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(async () => {
  clearStudentSession()
  detailTrip = openTrip
  mine = []
  pool = []
  createError = null
  calls = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'
    calls.push({ path: url.pathname, method, body: typeof init?.body === 'string' ? init.body : null })
    if (url.pathname === '/api/auth/login') return json({ accessToken: 'test-token', user: { id: 'student-1', displayName: 'Zeynep', role: 'USER' } })
    if (url.pathname.startsWith('/api/trips/')) return json({ trip: detailTrip })
    if (url.pathname === '/api/waitlist') return json({ entries: [] })
    if (url.pathname === '/api/funding-requests/mine') return json({ requests: mine })
    if (url.pathname === '/api/funding-requests/pool') return json({ requests: pool })
    if (url.pathname === '/api/funding-requests' && method === 'POST') {
      if (createError) return json({ error: createError }, createError.status)
      mine = [openRequest]
      return json({ request: openRequest }, 201)
    }
    const cancel = url.pathname.match(/^\/api\/funding-requests\/([^/]+)\/cancel$/)
    if (cancel && method === 'POST') {
      mine = mine.map(item => (item.id === cancel[1] ? { ...item, status: 'CANCELLED' } : item))
      return json({ request: mine.find(item => item.id === cancel[1]) })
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
  render(<MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AppRoutes /></MemoryRouter>)
}

describe('request form on the trip page', () => {
  test('creates a request after confirmation and replaces the booking button', async () => {
    const user = userEvent.setup()
    open('/yolculuklar/trip-1')
    await user.click(await screen.findByRole('button', { name: 'Askıda bilet iste' }))
    expect(screen.getByText(/koltuk ayırmaz/)).toBeInTheDocument()
    expect(calls.some(call => call.path === '/api/funding-requests' && call.method === 'POST')).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Talebi oluştur' }))
    expect(await screen.findByText('Askıda bilet talebin açık')).toBeInTheDocument()
    const post = calls.find(call => call.path === '/api/funding-requests' && call.method === 'POST')
    expect(JSON.parse(post?.body ?? '{}')).toEqual({ tripId: 'trip-1' })
    expect(screen.queryByRole('button', { name: 'Rezervasyon yap' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Askıda bilet iste' })).not.toBeInTheDocument()
  })

  test('cancelling the open request brings the booking button back', async () => {
    mine = [openRequest]
    const user = userEvent.setup()
    open('/yolculuklar/trip-1')
    await user.click(await screen.findByRole('button', { name: 'Talebi iptal et' }))
    expect(await screen.findByRole('button', { name: 'Rezervasyon yap' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Askıda bilet iste' })).toBeInTheDocument()
    expect(calls.some(call => call.path === '/api/funding-requests/request-1/cancel' && call.method === 'POST')).toBe(true)
  })

  test('a request being paid has no cancel button', async () => {
    mine = [{ ...openRequest, status: 'FUNDING' }]
    open('/yolculuklar/trip-1')
    expect(await screen.findByText('Talebin için ödeme yapılıyor')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Talebi iptal et' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rezervasyon yap' })).not.toBeInTheDocument()
  })

  test('shows the server message when the request is refused', async () => {
    createError = { status: 409, code: 'TRIP_FULL', message: 'Bu yolculukta boş koltuk kalmadı.' }
    const user = userEvent.setup()
    open('/yolculuklar/trip-1')
    await user.click(await screen.findByRole('button', { name: 'Askıda bilet iste' }))
    await user.click(screen.getByRole('button', { name: 'Talebi oluştur' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Bu yolculukta boş koltuk kalmadı.')
  })

  test('a live request on another trip replaces the button with a note', async () => {
    mine = [{ ...openRequest, trip: { ...tripSummary, id: 'trip-2', destinationCity: izmir } }]
    open('/yolculuklar/trip-1')
    expect(await screen.findByText(/Başka bir yolculuk için açık bir askıda bilet talebin var/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rezervasyon yap' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Askıda bilet iste' })).not.toBeInTheDocument()
  })

  test('is not offered on a full trip or to the driver', async () => {
    detailTrip = { ...openTrip, freeSeats: 0, occupiedSeats: 3, isFull: true }
    open('/yolculuklar/trip-1')
    expect(await screen.findByRole('button', { name: 'Bekleme listesine katıl' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Askıda bilet iste' })).not.toBeInTheDocument()
    cleanup()

    detailTrip = { ...openTrip, driver: { ...openTrip.driver, id: 'student-1' } }
    open('/yolculuklar/trip-1')
    expect(await screen.findByText('Bu yolculuğun sürücüsü sensin.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Askıda bilet iste' })).not.toBeInTheDocument()
  })

  test('still offers booking when the requests cannot be loaded', async () => {
    vi.mocked(globalThis.fetch).mockImplementation(async input => {
      const path = new URL(String(input), 'http://localhost').pathname
      if (path.startsWith('/api/trips/')) return json({ trip: detailTrip })
      if (path === '/api/waitlist') return json({ entries: [] })
      return json({ error: { code: 'INTERNAL', message: 'Hata.' } }, 500)
    })
    open('/yolculuklar/trip-1')
    expect(await screen.findByRole('button', { name: 'Rezervasyon yap' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Askıda bilet iste' })).not.toBeInTheDocument()
  })
})

describe('pool page', () => {
  test('shows only the amount and the request date', async () => {
    // Fields the API must never send. The page must not show them even if it did.
    pool = [
      { id: 'request-9', amountMinor: 27500, requestedOn: '2026-11-29', recipient: { displayName: 'Zeynep Kaya' }, trip: tripSummary, departureAt: openTrip.departureAt },
      { id: 'request-8', amountMinor: 40000, requestedOn: '2026-11-28' },
    ]
    open('/askida-bilet')
    const list = await screen.findByRole('list', { name: 'Askıda bilet talepleri' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('275.00 TL')
    expect(items[0]).toHaveTextContent(`Talep tarihi: ${formatRequestDay('2026-11-29')}`)
    expect(items[1]).toHaveTextContent('400.00 TL')

    const page = document.body.textContent ?? ''
    for (const hidden of ['Zeynep Kaya', 'Bursa', 'request-9', '12:00']) expect(page).not.toContain(hidden)
    expect(calls.some(call => call.path === '/api/funding-requests/pool' && call.method === 'GET')).toBe(true)
  })

  test('shows an empty state when there are no open requests', async () => {
    open('/askida-bilet')
    expect(await screen.findByText('Şu anda açık askıda bilet talebi yok.')).toBeInTheDocument()
  })

  test('asks for sign-in first', async () => {
    clearStudentSession()
    open('/askida-bilet')
    expect(screen.getByRole('heading', { level: 1, name: 'Askıda bilet' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Açık talepler' })).not.toBeInTheDocument()
  })
})

describe('my requests tab', () => {
  test('lists own requests with their trip and lets only an open one be cancelled', async () => {
    mine = [
      openRequest,
      { ...openRequest, id: 'request-0', status: 'EXPIRED', trip: { ...tripSummary, id: 'trip-0', destinationCity: izmir } },
    ]
    const user = userEvent.setup()
    open('/askida-bilet/taleplerim')
    expect(await screen.findByRole('link', { name: 'İstanbul → Bursa' })).toHaveAttribute('href', '/yolculuklar/trip-1')
    expect(screen.getByRole('link', { name: 'İstanbul → İzmir' })).toHaveAttribute('href', '/yolculuklar/trip-0')
    expect(screen.getByText('Süresi doldu')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Talebi iptal et' })).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Talebi iptal et' }))
    expect(await screen.findByText('İptal edildi')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Talebi iptal et' })).not.toBeInTheDocument()
  })

  test('the tabs switch between the pool and my requests', async () => {
    const user = userEvent.setup()
    open('/askida-bilet')
    await screen.findByRole('heading', { name: 'Açık talepler' })
    await user.click(screen.getByRole('link', { name: 'Taleplerim' }))
    expect(await screen.findByText('Henüz askıda bilet talebin yok.')).toBeInTheDocument()
  })
})

test('formats the request day without shifting it by the time zone', () => {
  expect(formatRequestDay('2026-01-01')).toBe('1 Ocak 2026')
  expect(formatRequestDay('2026-12-31')).toBe('31 Aralık 2026')
})
