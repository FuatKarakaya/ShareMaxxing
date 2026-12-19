# Two-way ride ratings backend — WBS-16.1

Two-way post-ride rating API (`/api/ratings`) built on `ride_ratings` and the
`revealed_ride_ratings` SQL view (FR-28, D-04). All endpoints require an
authenticated, verified, active user (`authenticate`, `Cache-Control: no-store`).

## Endpoints

| Endpoint | Body / Params | Success | Main errors |
| --- | --- | --- | --- |
| `POST /api/ratings` | `{ bookingId, score (1..5 integer), review? (1..1000 chars) }` | `201 { rating, revealed }` | `400` invalid input, `401`, `403`, `404` missing/non-participant/funded booking for driver, `409` not completed (`BOOKING_NOT_COMPLETED`) or duplicate (`RATING_ALREADY_SUBMITTED`) |
| `GET /api/ratings/booking/:bookingId` | `:bookingId` UUID | `200 { bookingId, direction, canRate, revealed, myRating, otherRating }` | `400`, `401`, `403`, `404` |
| `GET /api/ratings/pending` | — | `200 { pending }` | `401`, `403` |
| `GET /api/ratings/user/:userId` | `:userId` UUID | `200 { userId, ratingCount, averageRating, ratings }` | `400`, `401`, `403`, `404` |

## Rules & safeguards

- **Two-way reveal (FR-28):** `direction` (`DRIVER_TO_PASSENGER` or
  `PASSENGER_TO_DRIVER`) is derived from the authenticated caller. A rating
  stays hidden from the other party (`otherRating: null`), from
  `GET /api/ratings/user/:userId`, and from public profiles/trip details
  (`revealed_ride_ratings` view requires both directions) until both sides
  submit.
- **Completed rides only:** only `bookings.status = 'COMPLETED'` can be rated.
- **Concurrency:** `POST /api/ratings` locks the booking row (`FOR UPDATE`), so
  duplicate submissions return `409 RATING_ALREADY_SUBMITTED`.
- **Funded-seat anonymity (`databaseplan.md` §5.G):** drivers never see funded
  bookings in `/api/ratings/pending` and receive `404 BOOKING_NOT_FOUND` on
  `/api/ratings/booking/:id` or `POST /api/ratings` for funded bookings.

## Tests

`backend/tests/ratings.test.ts` tests auth/validation, uncompleted rides,
outsider rejection, concurrent duplicate protection, one-sided hiding across
`/api/ratings/booking/:id`, `/api/ratings/user/:id`, and `/api/profiles/:id`,
immediate two-way reveal once the second side submits, `/api/ratings/pending`,
and funded-seat anonymity for drivers.
