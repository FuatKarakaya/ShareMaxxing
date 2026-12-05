# Askıda bilet requests — WBS-12.1, WBS-13.1

A student who cannot pay for a seat creates an askıda bilet request for a trip
(FR-21, UC-11). Other students see it in an anonymous pool (FR-22), and a donor
can pay for it anonymously (FR-23, FR-24, UC-12, see [Donor payment](#donor-payment--wbs-131)).
Code: `backend/src/funding/`.

All endpoints need a logged-in, verified user and answer with
`Cache-Control: no-store`. Errors use the usual shape
`{ "error": { "code": "...", "message": "..." } }`.

## Rules

- A request **holds no seat**. Other students can still book the trip.
- A request can be created only while the trip is published, departs in the
  future, and has a free seat (bookings plus seats offered to the waitlist).
- The driver cannot ask on their own trip, and a student with a live booking
  on the trip cannot ask on it.
- A student has **at most one live request** (OPEN or FUNDING) in total. They
  can ask again after cancelling it, or after it is funded or expires.
  The database also allows only one live request per trip per student
  (`one_live_funding_request`).
- While a request is open, the student **cannot book that trip** themselves
  (`409 FUNDING_REQUEST_OPEN` from `POST /api/bookings`). Otherwise a later
  funded booking would clash with their own one.
- The amount is the trip's seat price when the request is made. The trip's
  price and departure cannot change while a live request exists
  (`TRIP_FIELDS_FROZEN`, WBS-5.1).
- An unpaid request **expires at the trip's departure** (`expires_at =
  departure_at`). Expiry is lazy: the status becomes `EXPIRED` the next time
  the pool, "my requests" or the trip is touched. The pool never shows an
  expired request in the meantime.
- When the driver cancels the trip, open requests become `CANCELLED` and each
  requester gets a `CANCELLATION` notification.
- Only an `OPEN` request can be cancelled by its owner. A funded seat is
  cancelled through its booking, which refunds the donor (docs/Refunds.md),
  and the request becomes `CANCELLED`.

## Endpoints

| Method and path | What it does | Success |
|---|---|---|
| `POST /api/funding-requests` with `{ "tripId": "<uuid>" }` | Creates a request | `201 { request }` |
| `GET /api/funding-requests/mine` | The caller's own requests, newest first | `200 { requests: [...] }` |
| `GET /api/funding-requests/pool` | The anonymous pool | `200 { requests: [...] }` |
| `POST /api/funding-requests/:requestId/cancel` | Cancels the caller's open request | `200 { request }` |
| `POST /api/funding-requests/:requestId/fund` | A donor starts paying for a request (WBS-13.1) | `201 { paymentId, paymentPageUrl }` |
| `GET /api/funding-requests/donations/:paymentId` | The donor's own receipt (WBS-13.1) | `200 { donation }` |

The owner's view of a request:

```json
{
  "id": "…",
  "status": "OPEN",
  "amountMinor": 27500,
  "createdAt": "2026-11-29T09:00:00.000Z",
  "expiresAt": "2026-11-30T07:00:00.000Z",
  "trip": { "id": "…", "departureAt": "…", "originCity": { "code": 34, "name": "İstanbul" }, "destinationCity": { "code": 16, "name": "Bursa" } }
}
```

A pool item:

```json
{ "id": "…", "amountMinor": 27500, "requestedOn": "2026-11-29" }
```

## Privacy (NFR-07)

- The pool returns **only** the request ID, the amount and the request day
  (İstanbul time). It shows no trip, route, departure, driver or requester,
  and not the exact time, so a request is harder to match to a person.
- The pool leaves out requests on trips that are full right now (they come
  back if a seat frees up), the viewer's own requests, and requests on trips
  the viewer drives (a driver must not fund, or learn of, a seat on their own trip).
- The request ID is needed so a donor can pick one (WBS-13.1). Only the owner
  can see a request's trip, through `/mine`. Another student's request
  answers `404`, the same as a missing one.
- The owner's view never has donor or payment fields.
- Responses are built from explicit field lists, not from the database view.

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | `tripId` or `requestId` is not a UUID |
| 404 | `TRIP_NOT_FOUND` | No such trip |
| 404 | `FUNDING_REQUEST_NOT_FOUND` | No such request, or it belongs to someone else |
| 409 | `TRIP_NOT_REQUESTABLE` | The trip is cancelled, completed or has departed |
| 409 | `OWN_TRIP` | The caller is the driver |
| 409 | `ALREADY_BOOKED` | The caller has a live booking on the trip |
| 409 | `FUNDING_REQUEST_LIMIT` | The caller already has a live request |
| 409 | `FUNDING_REQUEST_EXISTS` | The caller's request on this trip is already funded |
| 409 | `TRIP_FULL` | No free seat |
| 409 | `FUNDING_REQUEST_NOT_CANCELLABLE` | The request is being funded, is funded, or has ended |

## Donor payment — WBS-13.1

A donor picks a request from the pool by its ID and pays the seat price with
the normal payment flow (iyzico Checkout Form, docs/PaymentRelease.md). Code:
`backend/src/funding/donations.ts`, `backend/src/funding/holds.ts`, and the
checkout callback in `backend/src/payments/service.ts`.

### Flow

1. `POST /api/funding-requests/:requestId/fund`. In one transaction (lock order
   trip → request → payment) the request becomes `FUNDING`, the recipient gets
   a `PENDING_PAYMENT` booking that holds the seat for 15 minutes (the booking
   points to the request), and the donor's `PENDING` payment is created. Then
   the provider's payment page is opened and its URL returned.
2. The donor pays on the payment page. iyzico sends the browser to
   `/api/payments/callback/:paymentId`, which reads the result server-side.
3. **Paid:** the payment is `HELD` (ledger `PAYMENT` + `HOLD`), the booking
   `CONFIRMED`, and the request **`FUNDED`**. The recipient and the donor each
   get an anonymous `FUNDING` notification. The driver gets nothing.
4. The browser is sent to the donor's own result page,
   `/askida-bilet/odeme/sonuc?paymentId=…&status=success|failed|pending|expired[&code=…]`
   (built in WBS-13.2). It never carries the recipient's booking ID.

From then on the seat is an ordinary booking of the recipient. It is completed
and released like any other (docs/PaymentRelease.md), and cancelling it
refunds the donor (docs/Refunds.md).

### When the payment does not finish

The request is given back to the pool, so another donor can pay for it (UC-12 E1, A1):

- **Declined card:** the payment becomes `FAILED`, the booking `EXPIRED`, and
  the request `OPEN` again at once.
- **Payment page left open or closed:** when the 15-minute hold runs out, the
  booking becomes `EXPIRED` and the request `OPEN` again.
- **Payment page could not be opened:** the same as a declined card, and the
  API answers `502 PAYMENT_PROVIDER_ERROR`.
- **The donor pays after the hold ran out:** the seat is not confirmed. The
  money is refunded to the donor right away (or by the refund sweep), and the
  donor gets one anonymous notice. The recipient is told nothing.
- After the trip's departure the request becomes `EXPIRED` instead of `OPEN`.

The old booking keeps its link to the request, so a request can have several
bookings over time but at most one live one (the `one_live_funded_booking`
partial unique index, migration `20261205000000_funded_booking_retries`).

Putting a request back to `OPEN` happens only under the trip lock
(`settleFundingHolds`, called from `expireStaleReservations`). Readers without
the lock, the pool and `/mine`, show a `FUNDING` request whose hold has ended as
`OPEN` until then.

### Other rules

- The donor cannot be the recipient or the trip's driver. Both get the same
  `409 FUNDING_NOT_ALLOWED`, so a driver does not learn the request is on their trip.
- Only one donor at a time: a second donor gets `409 FUNDING_REQUEST_NOT_OPEN`
  while the first one pays. The same donor coming back gets a new page for the
  same payment.
- The recipient cannot pay their own funded booking (`409 BOOKING_NOT_PAYABLE`
  from `/api/payments/checkout`), and cannot cancel it while the donor is paying
  (`409 FUNDING_IN_PROGRESS` from the booking cancel).
- When the driver cancels the trip, a `FUNDED` request becomes `CANCELLED` and
  the donor is refunded.

### The donor's receipt

`GET /api/funding-requests/donations/:paymentId`, for the payer only:

```json
{ "donation": { "paymentId": "…", "status": "PAID", "amountMinor": 27500, "createdAt": "2026-12-05T10:00:00.000Z" } }
```

| `status` | Meaning |
|---|---|
| `PENDING` | The payment page is still open |
| `PAID` | Paid; the seat is funded |
| `FAILED` | The payment failed; nothing was taken |
| `EXPIRED` | The seat hold ended before the payment finished |
| `REFUNDING` | Paid, but the seat was not confirmed or was cancelled; the refund is on its way |
| `REFUNDED` | The money was given back |

The recipient, the driver and anyone else get `404 DONATION_NOT_FOUND`, the
same as a missing payment. An ordinary ride payment is not a donation and also
answers `404`.

### Privacy (FR-24, NFR-07)

- The donor gets only their payment ID, amount and status: never the booking,
  trip, route, request or recipient.
- The recipient's views (`/mine`, `/api/bookings`) never have donor or payer fields.
- The driver sees no funded seat (`driver_visible_bookings`) and gets no
  notification about it.
- `FUNDING` notifications carry no trip, route or identity.

### Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | `requestId` or `paymentId` is not a UUID |
| 404 | `FUNDING_REQUEST_NOT_FOUND` | No such request |
| 404 | `DONATION_NOT_FOUND` | Not the caller's donation |
| 409 | `FUNDING_NOT_ALLOWED` | The caller is the recipient or the trip's driver |
| 409 | `FUNDING_REQUEST_NOT_OPEN` | Another donor is paying, or the request is funded, cancelled or expired |
| 409 | `TRIP_FULL` | No free seat right now |
| 502 | `PAYMENT_PROVIDER_ERROR` | The payment page could not be opened |
| 503 | `PAYMENTS_UNAVAILABLE` | Payments are not configured |

## Tests

`backend/tests/funding-payments.test.ts` (WBS-13.1): login, a paid request
with every privacy check (redirect, receipt, notifications, driver views),
the receipt's access rules, a declined card, an abandoned page and a late
payment, two donors at once, the same donor coming back, refusals, a payment
page that cannot be opened, the recipient's paying and cancelling, a trip
cancelled after funding, and a ledger balance check.

`backend/tests/funding-requests.test.ts`:
- login required on every route
- create and cancel
- every refusal
- the one-at-a-time limit, including two parallel creates
- the booking block
- another student's request
- the exact pool fields, and that hidden values never appear in the response
- leaving out own requests and full trips
- expiry
- trip cancellation

## Screens (WBS-12.2)

Code: `frontend/src/features/funding/`. Tests: `frontend/tests/funding.test.tsx`.

- **Trip page.** On a published trip with a free seat, a student who is not the
  driver sees "Askıda bilet iste" under the booking button. One confirmation
  step says the request is anonymous, holds no seat and expires at departure.
  While the student's request on the trip is live, the panel shows its status
  instead of the booking button, with "Talebi iptal et" for an OPEN request.
  If the student's one live request is on another trip, a note links to it.
  If `/mine` cannot be loaded, the panel still offers booking.
- **`/askida-bilet` (Havuz).** The pool: each card shows only the amount and
  the request day. The cards are built from these two fields, so an extra
  field in a response never reaches the page.
- **`/askida-bilet/taleplerim` (Taleplerim).** The student's own requests with
  their trip and status. Only an OPEN request can be cancelled.

## Donor screens (WBS-13.2)

Code: `frontend/src/features/funding/FundingScreens.tsx` (`DonateAction`) and
`frontend/src/features/funding/DonationResultPage.tsx`. Tests:
`frontend/tests/donation.test.tsx`.

- **Paying from the pool.** Each pool card has "Bu talebi destekle". One
  confirmation step shows the amount and says that the donor's identity is not
  shown to the requester or the driver (and the donor sees neither of them), and
  that an unfinished payment takes no money and puts the request back in the
  pool. "Ödemeye geç" calls `POST /api/funding-requests/:requestId/fund` and
  sends the browser to `paymentPageUrl` (only `http(s)` URLs are followed).
  An error (for example `FUNDING_REQUEST_NOT_OPEN` when another donor got there
  first) shows the server's message, with "Havuzu yenile" to reload the pool.
  The request ID is used only in the API path and is never shown.
- **`/askida-bilet/odeme/sonuc` (result page).** The payment callback sends the
  donor here. It opens without login, like the ride result page, because the
  login may expire while the donor is on the payment page.
  - It first shows a fixed text for `?status=` (`success`, `failed`, `pending`,
    `expired`; anything else is "Destek sonucu okunamadı"). `?code=` picks a
    card decline text from the same list as the ride page
    (`frontend/src/features/payments/paymentFailure.ts`). Nothing from the URL
    is printed.
  - Signed in, with a UUID `paymentId`, it also reads
    `GET /api/funding-requests/donations/:paymentId`. The receipt's status then
    decides the text (`PAID` thank-you, `PENDING` with "Durumu yenile",
    `FAILED`, `EXPIRED`, `REFUNDING`, `REFUNDED`), and its `amountMinor` is
    shown as "Destek tutarı". No other receipt field is rendered. If the receipt
    cannot be read (404, another account), the URL text stays.
  - The page links to the pool and to ride search, not to "Rezervasyonlarım":
    the donor has no booking.
- **Known limit.** Three rare callback outcomes still go to the ride result
  page `/yolculuklar/odeme/sonuc`: an error inside the callback
  (`pending`, `CALLBACK_ERROR`), a payment ID that is not a UUID, and an unknown
  payment (both `failed`, `PAYMENT_NOT_FOUND`). For the last two the backend
  cannot know it was a donation. That page shows only fixed texts, so nothing
  leaks.
