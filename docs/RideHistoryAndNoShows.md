# Ride History and No-Shows (`WBS-15.1`)

Implements **FR-26**, **FR-27**, **UC-10**, and **D-04**:

- Ended rides appear in both the driver's and the passenger's ride history (`GET /api/ride-history`), with strict funded-seat anonymity for drivers.
- Either ride participant can record the other side as a no-show after scheduled departure (`POST /api/no-shows`, `GET /api/no-shows/booking/:bookingId`, `GET /api/no-shows/user/:userId`) as a record only, without mutating booking, trip, payment, or ledger state.
- Public profiles (`GET /api/profiles/:id`) expose aggregate `noShowCount` while excluding funded seats and never exposing reporter identities or details.

## Endpoints

All endpoints require an authenticated, email-verified student session (`Authorization: Bearer <accessToken>`) and return `Cache-Control: no-store`.

### 1. `GET /api/ride-history`

Returns the caller's ride history and summary counts.

**Query parameters** (unknown keys return `400 INVALID_INPUT`):

| Parameter | Values | Default | Description |
| --- | --- | --- | --- |
| `role` | `DRIVER`, `PASSENGER` | *(both)* | Filter rides by the caller's role. |
| `status` | `COMPLETED`, `PAST_CONFIRMED`, `ALL` | `COMPLETED` | `COMPLETED` returns ended rides (`booking.status = 'COMPLETED'`). `PAST_CONFIRMED` returns departed `CONFIRMED` bookings (`trip.departure_at <= now()`). `ALL` returns both. |
| `page` | `1..9999` | `1` | 1-based page index (20 items per page). |

**Response (`200 OK`):**

```json
{
  "rides": [
    {
      "bookingId": "uuid",
      "tripId": "uuid",
      "role": "DRIVER",
      "bookingStatus": "COMPLETED",
      "originCity": { "code": 34, "name": "İstanbul" },
      "destinationCity": { "code": 6, "name": "Ankara" },
      "departureAt": "2026-12-01T15:00:00.000Z",
      "completedAt": "2026-12-01T21:00:00.000Z",
      "priceMinor": 35000,
      "counterpart": { "id": "uuid", "displayName": "Elif Demo" },
      "isFunded": false,
      "myRatingSubmitted": false,
      "bothRated": false,
      "noShowReportedByMe": false,
      "canReportNoShow": true
    }
  ],
  "summary": {
    "ridesAsDriver": 1,
    "ridesAsPassenger": 0,
    "noShowCountAsDriver": 0,
    "noShowCountAsPassenger": 0,
    "totalNoShows": 0
  },
  "page": 1,
  "hasMore": false
}
```

**Anonymity rule:** Funded bookings (`sponsorship_request_id IS NOT NULL`) are strictly excluded when the caller is the driver. A passenger can always view their own funded ride (`isFunded: true`).

---

### 2. `POST /api/no-shows`

Records a no-show against the other participant on a booking.

**Request body** (unknown keys such as `missingParty` are rejected with `400 INVALID_INPUT`):

```json
{
  "bookingId": "uuid",
  "details": "Buluşma noktasında 20 dakika bekledim."
}
```

- `bookingId`: required UUID.
- `details`: optional string up to 1000 characters (trimmed; blank strings stored as `null`).
- `missingParty` is always derived server-side from the caller (`DRIVER` when the passenger reports, `PASSENGER` when the driver reports).

**Rules and error codes:**

| Status | Code | Condition |
| --- | --- | --- |
| `400` | `INVALID_INPUT` | Invalid UUID, `details` > 1000 chars, or unexpected body fields. |
| `404` | `BOOKING_NOT_FOUND` | Booking does not exist, caller is not a participant, or caller is the driver of a funded booking. |
| `409` | `BOOKING_NOT_ELIGIBLE` | Booking status is neither `CONFIRMED` nor `COMPLETED`. |
| `409` | `RIDE_NOT_STARTED` | Scheduled departure (`trip.departure_at`) has not passed yet. |
| `409` | `NO_SHOW_ALREADY_REPORTED` | Caller already reported a no-show for this booking. |

**Record-only guarantee:** Creating a no-show report never modifies `bookings`, `trips`, `payments`, or `payment_ledger`.

**Response (`201 Created`):**

```json
{
  "noShow": {
    "id": "uuid",
    "bookingId": "uuid",
    "missingParty": "PASSENGER",
    "details": "Buluşma noktasında 20 dakika bekledim.",
    "createdAt": "2026-12-06T12:15:00.000Z"
  }
}
```

---

### 3. `GET /api/no-shows/booking/:bookingId`

Returns the caller's no-show reporting status for a booking.

- Participant-only; returns `404 BOOKING_NOT_FOUND` for outsiders and for drivers querying a funded booking.
- Never reveals whether the other party filed a no-show report against the caller.

**Response (`200 OK`):**

```json
{
  "bookingId": "uuid",
  "bookingStatus": "CONFIRMED",
  "missingPartyTarget": "PASSENGER",
  "canReport": true,
  "reportedByMe": false,
  "myReport": null
}
```

---

### 4. `GET /api/no-shows/user/:userId`

Returns aggregate no-show counts for an active, email-verified user (`404 USER_NOT_FOUND` otherwise).

- Excludes funded bookings (`sponsorship_request_id IS NULL`) from `noShowAsPassenger`.
- Never exposes booking IDs, reporter identities, or report details.

**Response (`200 OK`):**

```json
{
  "summary": {
    "userId": "uuid",
    "noShowAsDriver": 1,
    "noShowAsPassenger": 0,
    "totalNoShows": 1
  }
}
```

---

### 5. Public Profile Addition (`GET /api/profiles/:id`)

`GET /api/profiles/:id` now includes `noShowCount`: the total number of no-show reports where the profile user is the missing party (`DRIVER` or non-funded `PASSENGER`), matching `summary.totalNoShows`.
