import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { clearStudentSession, signIn } from '../src/features/content/session'

const trip = {
  id: 'trip-open',
  departureAt: '2026-12-20T09:00:00.000Z',
  status: 'PUBLISHED',
  originCity: { code: 34, name: 'İstanbul' },
  destinationCity: { code: 6, name: 'Ankara' },
  driver: { id: 'driver-1', displayName: 'Mert Yılmaz' },
}

const pendingBooking = {
  id: '11111111-1111-4111-8111-111111111111',
  status: 'PENDING_PAYMENT',
  priceMinor: 40000,
  paymentStatus: null as string | null,
  reservationExpiresAt: '2026-11-16T15:15:00.000Z',
  cancelledAt: null,
  createdAt: '2026-11-16T15:00:00.000Z',
  trip,
}

let bookings: Array<typeof pendingBooking> = []
let checkoutError: { status: number; code: string; message: string } | null = null
let calls: Array<{ path: string; method: string; body: string | null; headers: Headers }> = []
let assign: ReturnType<typeof vi.fn>

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  clearStudentSession()
  bookings = []
  checkoutError = null
  calls = []
  assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'
    calls.push({ path: url.pathname, method, body: typeof init?.body === 'string' ? init.body : null, headers: new Headers(init?.headers) })

    if (url.pathname === '/api/auth/login') {
      return json({ accessToken: 'test-token', user: { id: 'passenger-1', displayName: 'Elif', role: 'USER' } })
    }
    if (url.pathname === '/api/bookings' && method === 'GET') return json({ bookings })
    if (url.pathname === '/api/waitlist' && method === 'GET') return json({ entries: [] })
    if (url.pathname === '/api/payments/checkout' && method === 'POST') {
      if (checkoutError) return json({ error: checkoutError }, checkoutError.status)
      return json({ paymentId: 'payment-1', paymentPageUrl: 'https://sandbox-cpp.iyzipay.com?token=abc' }, 201)
    }
    return json({ error: { code: 'NOT_FOUND', message: 'Bulunamadı.' } }, 404)
  })
})

afterEach(() => {
  cleanup()
  clearStudentSession()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

describe('paying from my bookings', () => {
  beforeEach(async () => {
    await signIn('student@itu.edu.tr', 'test-password')
  })

  test('starts the payment and goes to the payment page', async () => {
    bookings = [pendingBooking]
    const user = userEvent.setup()
    open('/yolculuklar/rezervasyonlarim')

    await user.click(await screen.findByRole('button', { name: 'Öde' }))

    const checkout = calls.find((call) => call.path === '/api/payments/checkout')
    expect(checkout?.method).toBe('POST')
    expect(JSON.parse(checkout?.body ?? '{}')).toEqual({ bookingId: pendingBooking.id })
    expect(checkout?.headers.get('Authorization')).toBe('Bearer test-token')
    expect(assign).toHaveBeenCalledWith('https://sandbox-cpp.iyzipay.com?token=abc')
  })

  test('offers payment only for bookings waiting for payment', async () => {
    bookings = [
      { ...pendingBooking, id: 'b-confirmed', status: 'CONFIRMED', paymentStatus: 'HELD' },
      { ...pendingBooking, id: 'b-expired', status: 'EXPIRED' },
    ]
    open('/yolculuklar/rezervasyonlarim')

    await screen.findByText('Onaylandı')
    expect(screen.queryByRole('button', { name: 'Öde' })).not.toBeInTheDocument()
  })

  test('warns when an earlier payment attempt is still being processed', async () => {
    bookings = [{ ...pendingBooking, paymentStatus: 'PENDING' }]
    open('/yolculuklar/rezervasyonlarim')

    expect(await screen.findByText(/Önceki ödeme denemesinin sonucu bekleniyor/)).toBeInTheDocument()
    expect(screen.getByText('Ödeme: Ödeme işleniyor')).toBeInTheDocument()
  })

  test('shows the server message when the payment cannot start', async () => {
    bookings = [pendingBooking]
    checkoutError = { status: 409, code: 'RESERVATION_EXPIRED', message: 'Rezervasyon süresi doldu.' }
    const user = userEvent.setup()
    open('/yolculuklar/rezervasyonlarim')

    await user.click(await screen.findByRole('button', { name: 'Öde' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Rezervasyon süresi doldu.')
    expect(assign).not.toHaveBeenCalled()
  })
})

describe('payment result page (opens without login)', () => {
  test('shows success', async () => {
    open('/yolculuklar/odeme/sonuc?status=success&bookingId=b1')
    expect(await screen.findByText('Ödemeniz alındı')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Rezervasyonlarım' })).toHaveAttribute('href', '/yolculuklar/rezervasyonlarim')
    expect(screen.queryByRole('form', { name: 'Öğrenci girişi' })).not.toBeInTheDocument()
  })

  test('shows a clear Turkish message for a declined card', async () => {
    open('/yolculuklar/odeme/sonuc?status=failed&code=IYZICO_10051')
    expect(await screen.findByRole('alert')).toHaveTextContent('Ödeme tamamlanamadı')
    expect(screen.getByRole('alert')).toHaveTextContent('Kartınızın bakiyesi yetersiz.')
    expect(screen.getByRole('alert')).toHaveTextContent('Kartınızdan ücret alınmadı.')
  })

  test('does not claim the card was not charged when the result could not be verified', async () => {
    open('/yolculuklar/odeme/sonuc?status=failed&code=RESULT_MISMATCH')
    expect(await screen.findByRole('alert')).toHaveTextContent('Kartınızdan ücret alınmış olabilir.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('ücret alınmadı')
  })

  test('falls back to a general message for unknown codes and ignores text from the link', async () => {
    open('/yolculuklar/odeme/sonuc?status=failed&code=constructor&message=Kart%C4%B1n%C4%B1z%C4%B1%20bu%20siteye%20girin')
    expect(await screen.findByRole('alert')).toHaveTextContent('Ödeme tamamlanamadı. Lütfen tekrar deneyin.')
    expect(screen.queryByText(/bu siteye girin/)).not.toBeInTheDocument()
  })

  test('shows pending and expired results', async () => {
    open('/yolculuklar/odeme/sonuc?status=pending')
    expect(await screen.findByText('Ödeme sonucu henüz kesinleşmedi')).toBeInTheDocument()
  })

  test('explains a payment that arrived after the reservation expired', async () => {
    open('/yolculuklar/odeme/sonuc?status=expired')
    expect(await screen.findByRole('alert')).toHaveTextContent('iade edilecektir')
  })

  test('says the result could not be read when the status is missing', async () => {
    open('/yolculuklar/odeme/sonuc')
    expect(await screen.findByText('Ödeme sonucu okunamadı')).toBeInTheDocument()
  })

  test('also works for a signed-in user', async () => {
    await signIn('student@itu.edu.tr', 'test-password')
    open('/yolculuklar/odeme/sonuc?status=success')
    expect(await screen.findByText('Ödemeniz alındı')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeInTheDocument()
  })
})
