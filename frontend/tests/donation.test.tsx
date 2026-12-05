import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { clearStudentSession, signIn } from '../src/features/content/session'

// Donor payment screens (WBS-13.2, FR-23, FR-24, NFR-07): paying a request from the pool
// and the donor's thank-you / result page.

const REQUEST_ID = '9b2f4c1e-7d3a-4e8b-9c1f-2a6d5e4b3c21'
const PAYMENT_ID = '3f1c9a7e-2b4d-4c6e-8a1f-5d7b9e2c4a60'

type ApiError = { status: number; code: string; message: string }
let pool: Array<Record<string, unknown>> = []
let fundError: ApiError | null = null
let paymentPageUrl = 'https://sandbox-cpp.iyzipay.com?token=abc'
let donation: Record<string, unknown> | null = null
let calls: Array<{ path: string; method: string; headers: Headers }> = []
let assign: ReturnType<typeof vi.fn>

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  clearStudentSession()
  pool = [{ id: REQUEST_ID, amountMinor: 27500, requestedOn: '2026-11-29' }]
  fundError = null
  paymentPageUrl = 'https://sandbox-cpp.iyzipay.com?token=abc'
  donation = null
  calls = []
  assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'
    calls.push({ path: url.pathname, method, headers: new Headers(init?.headers) })
    if (url.pathname === '/api/auth/login') return json({ accessToken: 'test-token', user: { id: 'donor-1', displayName: 'Can', role: 'USER' } })
    if (url.pathname === '/api/funding-requests/pool') return json({ requests: pool })
    if (url.pathname === `/api/funding-requests/${REQUEST_ID}/fund` && method === 'POST') {
      if (fundError) return json({ error: fundError }, fundError.status)
      return json({ paymentId: PAYMENT_ID, paymentPageUrl }, 201)
    }
    if (url.pathname === `/api/funding-requests/donations/${PAYMENT_ID}` && donation) return json({ donation })
    if (url.pathname.startsWith('/api/funding-requests/donations/')) {
      return json({ error: { code: 'DONATION_NOT_FOUND', message: 'Destek kaydı bulunamadı.' } }, 404)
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

const receiptCalls = () => calls.filter(call => call.path.startsWith('/api/funding-requests/donations/'))

describe('paying a request from the pool', () => {
  beforeEach(async () => {
    await signIn('donor@itu.edu.tr', 'test-password')
  })

  async function openConfirm() {
    const user = userEvent.setup()
    open('/askida-bilet')
    const list = await screen.findByRole('list', { name: 'Askıda bilet talepleri' })
    await user.click(within(list).getByRole('button', { name: 'Bu talebi destekle (275.00 TL)' }))
    return user
  }

  test('asks for confirmation, then starts the payment and goes to the payment page', async () => {
    const user = await openConfirm()
    expect(screen.getByText('Destek tutarı: 275.00 TL')).toBeInTheDocument()
    expect(screen.getByText(/Kimliğin talep sahibine ve sürücüye gösterilmez/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ödemeye geç' }))

    const fund = calls.find(call => call.path === `/api/funding-requests/${REQUEST_ID}/fund`)
    expect(fund?.method).toBe('POST')
    expect(fund?.headers.get('Authorization')).toBe('Bearer test-token')
    expect(assign).toHaveBeenCalledWith('https://sandbox-cpp.iyzipay.com?token=abc')
  })

  test('"Vazgeç" closes the confirmation without paying', async () => {
    const user = await openConfirm()
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }))

    expect(screen.queryByRole('button', { name: 'Ödemeye geç' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Bu talebi destekle/ })).toBeInTheDocument()
    expect(calls.some(call => call.path.endsWith('/fund'))).toBe(false)
  })

  test('shows the server message when the request was taken, and can refresh the pool', async () => {
    fundError = { status: 409, code: 'FUNDING_REQUEST_NOT_OPEN', message: 'Bu askıda bilet talebi şu anda desteklenemiyor.' }
    const user = await openConfirm()
    await user.click(screen.getByRole('button', { name: 'Ödemeye geç' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Ödeme başlatılamadı')
    expect(alert).toHaveTextContent('Bu askıda bilet talebi şu anda desteklenemiyor.')
    expect(assign).not.toHaveBeenCalled()

    pool = []
    await user.click(screen.getByRole('button', { name: 'Havuzu yenile' }))
    expect(await screen.findByText('Şu anda açık askıda bilet talebi yok.')).toBeInTheDocument()
  })

  test('does not follow a payment page URL that is not http(s)', async () => {
    paymentPageUrl = 'javascript:alert(1)'
    const user = await openConfirm()
    await user.click(screen.getByRole('button', { name: 'Ödemeye geç' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Ödeme başlatılamadı')
    expect(assign).not.toHaveBeenCalled()
  })

  test('never shows the request ID', async () => {
    await openConfirm()
    expect(document.body.textContent ?? '').not.toContain(REQUEST_ID)
  })
})

describe('donor result page without login', () => {
  test('thanks the donor and links back to the pool', async () => {
    open(`/askida-bilet/odeme/sonuc?paymentId=${PAYMENT_ID}&status=success`)
    expect(await screen.findByText('Teşekkürler!')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Askıda bilet havuzu' })).toHaveAttribute('href', '/askida-bilet')
    expect(screen.queryByRole('link', { name: 'Rezervasyonlarım' })).not.toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Öğrenci girişi' })).not.toBeInTheDocument()
    expect(document.body.textContent ?? '').not.toContain(PAYMENT_ID)
    expect(receiptCalls()).toHaveLength(0)
  })

  test('a declined card: nothing was taken and the request is back in the pool', async () => {
    open(`/askida-bilet/odeme/sonuc?paymentId=${PAYMENT_ID}&status=failed&code=IYZICO_10051`)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Ödeme tamamlanamadı')
    expect(alert).toHaveTextContent('Kartınızın bakiyesi yetersiz.')
    expect(alert).toHaveTextContent('Kartından ücret alınmadı.')
  })

  test('does not claim the card was not charged when the result could not be verified', async () => {
    open('/askida-bilet/odeme/sonuc?status=failed&code=RESULT_MISMATCH')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Kartından ücret alınmış olabilir.')
    expect(alert).not.toHaveTextContent('ücret alınmadı')
  })

  test('shows pending and late results', async () => {
    open('/askida-bilet/odeme/sonuc?status=pending')
    expect(await screen.findByText('Ödeme sonucu henüz kesinleşmedi')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Durumu yenile' })).not.toBeInTheDocument()
    cleanup()

    open('/askida-bilet/odeme/sonuc?status=expired')
    expect(await screen.findByRole('alert')).toHaveTextContent('iade edilecektir')
  })

  test('falls back to a general message and ignores text from the link', async () => {
    open('/askida-bilet/odeme/sonuc?status=failed&code=constructor&message=Kart%C4%B1n%C4%B1z%C4%B1%20bu%20siteye%20girin')
    expect(await screen.findByRole('alert')).toHaveTextContent('Ödeme tamamlanamadı. Lütfen tekrar deneyin.')
    expect(screen.queryByText(/bu siteye girin/)).not.toBeInTheDocument()
  })

  test('says the result could not be read when the status is missing', async () => {
    open('/askida-bilet/odeme/sonuc')
    expect(await screen.findByText('Destek sonucu okunamadı')).toBeInTheDocument()
  })
})

describe('donor result page with login', () => {
  beforeEach(async () => {
    await signIn('donor@itu.edu.tr', 'test-password')
  })

  test('reads the receipt and shows the donated amount', async () => {
    donation = { paymentId: PAYMENT_ID, status: 'PAID', amountMinor: 27500, createdAt: '2026-12-05T10:00:00.000Z' }
    open(`/askida-bilet/odeme/sonuc?paymentId=${PAYMENT_ID}&status=success`)

    expect(await screen.findByText('275.00 TL')).toBeInTheDocument()
    expect(screen.getByText('Teşekkürler!')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeInTheDocument()
    expect(receiptCalls()).toHaveLength(1)
    expect(receiptCalls()[0].headers.get('Authorization')).toBe('Bearer test-token')
  })

  test('the receipt status wins over the URL', async () => {
    donation = { paymentId: PAYMENT_ID, status: 'REFUNDING', amountMinor: 27500, createdAt: '2026-12-05T10:00:00.000Z' }
    open(`/askida-bilet/odeme/sonuc?paymentId=${PAYMENT_ID}&status=success`)

    expect(await screen.findByText('Desteğin iade ediliyor')).toBeInTheDocument()
    expect(screen.queryByText('Teşekkürler!')).not.toBeInTheDocument()
  })

  test('a failed receipt says nothing was taken, even without a decline code', async () => {
    donation = { paymentId: PAYMENT_ID, status: 'FAILED', amountMinor: 27500, createdAt: '2026-12-05T10:00:00.000Z' }
    open(`/askida-bilet/odeme/sonuc?paymentId=${PAYMENT_ID}&status=pending`)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Kartından ücret alınmadı.')
  })

  test('a pending receipt can be refreshed', async () => {
    donation = { paymentId: PAYMENT_ID, status: 'PENDING', amountMinor: 27500, createdAt: '2026-12-05T10:00:00.000Z' }
    const user = userEvent.setup()
    open(`/askida-bilet/odeme/sonuc?paymentId=${PAYMENT_ID}&status=pending`)
    await screen.findByText('275.00 TL')

    donation = { ...donation, status: 'PAID' }
    await user.click(screen.getByRole('button', { name: 'Durumu yenile' }))
    expect(await screen.findByText('Teşekkürler!')).toBeInTheDocument()
    expect(receiptCalls()).toHaveLength(2)
  })

  test('falls back to the URL result when the receipt cannot be read', async () => {
    open(`/askida-bilet/odeme/sonuc?paymentId=${PAYMENT_ID}&status=success`)
    expect(await screen.findByText('Teşekkürler!')).toBeInTheDocument()
    await vi.waitFor(() => expect(receiptCalls()).toHaveLength(1))
    expect(screen.queryByText(/Destek kaydı bulunamadı/)).not.toBeInTheDocument()
    expect(screen.queryByText('Destek tutarı')).not.toBeInTheDocument()
  })

  test('never shows recipient or ride details, even if the receipt had them', async () => {
    donation = {
      paymentId: PAYMENT_ID,
      status: 'PAID',
      amountMinor: 27500,
      createdAt: '2026-12-05T10:00:00.000Z',
      recipient: { displayName: 'Zeynep Kaya' },
      driver: { displayName: 'Mert Yılmaz' },
      trip: { originCity: { name: 'İstanbul' }, destinationCity: { name: 'Bursa' }, departureAt: '2026-12-20T09:00:00.000Z' },
      bookingId: 'booking-42',
    }
    open(`/askida-bilet/odeme/sonuc?paymentId=${PAYMENT_ID}&status=success`)
    await screen.findByText('275.00 TL')

    const page = document.body.textContent ?? ''
    for (const hidden of ['Zeynep Kaya', 'Mert Yılmaz', 'Bursa', '12:00', 'booking-42', PAYMENT_ID]) expect(page).not.toContain(hidden)
  })

  test('does not ask for a receipt when the payment ID is not valid', async () => {
    open('/askida-bilet/odeme/sonuc?paymentId=..%2F..%2Fpayments&status=success')
    expect(await screen.findByText('Teşekkürler!')).toBeInTheDocument()
    expect(receiptCalls()).toHaveLength(0)
  })
})
