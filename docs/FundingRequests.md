# Askıda bilet requests — WBS-12.1

A student who cannot pay for a seat creates an askıda bilet request for a trip
(FR-21, UC-11). Other students see it in an anonymous pool (FR-22) and, from
WBS-13.1, a donor can pay for it. Code: `backend/src/funding/`.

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
  cancelled through its booking, which refunds the donor (docs/Refunds.md).

## Endpoints

| Method and path | What it does | Success |
|---|---|---|
| `POST /api/funding-requests` with `{ "tripId": "<uuid>" }` | Creates a request | `201 { request }` |
| `GET /api/funding-requests/mine` | The caller's own requests, newest first | `200 { requests: [...] }` |
| `GET /api/funding-requests/pool` | The anonymous pool | `200 { requests: [...] }` |
| `POST /api/funding-requests/:requestId/cancel` | Cancels the caller's open request | `200 { request }` |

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
  back if a seat frees up) and the viewer's own requests.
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

## Left for WBS-13.1

Paying for a request (OPEN → FUNDING → FUNDED), the recipient's booking, the
expiry of a FUNDING request whose payment never finishes, and the donor's
thank-you response.

## Tests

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
- Paying for a request from the pool is WBS-13.2.
