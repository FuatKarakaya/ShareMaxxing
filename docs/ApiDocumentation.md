# İTÜ ShareMaxxing API Documentation (WBS-31.2)

Consolidated HTTP API reference for İTÜ ShareMaxxing (`Plan_v1.2.md` — `WBS-31.2`). This document defines the common API conventions and lists the full endpoint contracts for Ege Demir's backend features (`WBS-5.1`, `WBS-6.1`, `WBS-9.1`, `WBS-22.1`, `WBS-22.2`), along with an index of teammate module specifications so remaining sections can be expanded in place.

## Common Conventions

- **Base URL:** `http://localhost:3000` locally (Vite proxies `/api/*` and `/health` from `http://localhost:5173`).
- **Health Check:** `GET /health` → `200 OK` `{ "status": "ok" }` (unauthenticated).
- **Authentication:** Protected endpoints require `Authorization: Bearer <jwt>` issued by `POST /api/auth/login` (see [AuthBackend.md](AuthBackend.md)). The authentication middleware checks PostgreSQL on every request and requires an email-verified, `ACTIVE` `@itu.edu.tr` account (`401 UNAUTHORIZED` / `403 EMAIL_NOT_VERIFIED` / `403 ACCOUNT_SUSPENDED`).
- **Content-Type & Body Limit:** Requests with a body use `application/json`; the Express JSON parser enforces a `16kb` payload limit.
- **Caching:** Personal and freshness-sensitive endpoints set `Cache-Control: no-store`.
- **Money Format:** All currency amounts (`priceMinor`, `amountMinor`) are integer **kuruş** (e.g. `40000` = `400.00 TL`).
- **Identifiers:** Resource IDs (`:tripId`, `:bookingId`, `:id`) are UUIDs; invalid UUID formats return `400 VALIDATION_ERROR`.
- **Error Envelope:** All API errors follow:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable Turkish message."
  }
}
```

Unknown routes return `404` `{ "error": { "code": "NOT_FOUND", "message": "Adres bulunamadı." } }`.

---

## 1. Cities & Intercity Trips (Ege — WBS-5.1, WBS-6.1)

Detailed feature notes: [TripBackend.md](TripBackend.md).

### Endpoint Summary

| Method & Path | Auth | Description | Success |
|---|---|---|---|
| `GET /api/cities` | Verified `ACTIVE` | List all 81 Turkish provinces ordered by plate code (`34` = İstanbul) | `200 { cities }` |
| `POST /api/trips` | Verified `ACTIVE` | Publish a new intercity trip as driver | `201 { trip }` |
| `GET /api/trips/mine` | Verified `ACTIVE` | List caller's own trips, newest departure first (`no-store`) | `200 { trips }` |
| `GET /api/trips` | Verified `ACTIVE` | Search published future trips by city pair and optional date (`no-store`) | `200 { trips }` |
| `GET /api/trips/:tripId` | Verified `ACTIVE` | Fetch trip details, seat counts, contact details, and revealed driver ratings (`no-store`) | `200 { trip }` |
| `PATCH /api/trips/:tripId` | Driver only | Update a published future trip (subject to edit-freeze rules) | `200 { trip }` |
| `POST /api/trips/:tripId/cancel` | Driver only | Cancel a published future trip, its active bookings, and live (open, funding or funded) askıda bilet requests | `200 { trip }` |

### `GET /api/cities`

Returns all 81 provinces seeded by migrations:

```json
{
  "cities": [
    { "code": 1, "name": "Adana" },
    { "code": 34, "name": "İstanbul" }
  ]
}
```

### `POST /api/trips` & `PATCH /api/trips/:tripId`

Request fields (unknown keys are rejected with `400 VALIDATION_ERROR`; `PATCH` requires at least one field):

| Field | Type | Constraints |
|---|---|---|
| `originCityCode` | integer | `1..81`, must differ from `destinationCityCode`; either origin or destination must be `34` (İstanbul) |
| `destinationCityCode` | integer | `1..81`, must differ from `originCityCode`; either origin or destination must be `34` (İstanbul) |
| `departureAt` | string (ISO 8601) | Valid timestamp strictly in the future (`> now`) |
| `seatCapacity` | integer | `1..50` (on `PATCH`, cannot be lowered below currently occupied seats) |
| `priceMinor` | integer | `1..100000000` (positive integer kuruş) |
| `description` | string \| `null` | Optional; trimmed, max `2000` chars (blank becomes `null`) |
| `contactDetails` | string \| `null` | Optional; trimmed, max `250` chars (blank becomes `null`) |

**Edit-freeze rules (`PATCH /api/trips/:tripId`):** Once a trip has any live seat-holding booking (`PENDING_PAYMENT`, `CONFIRMED`, `COMPLETED`) or live askıda bilet request (`OPEN`, `FUNDING`, `FUNDED`), changing `originCityCode`, `destinationCityCode`, `departureAt`, or `priceMinor` returns `409 TRIP_FIELDS_FROZEN`. Updating `description`, `contactDetails`, or increasing `seatCapacity` remains allowed.

### `GET /api/trips` (Search)

Query parameters (unknown keys rejected):

| Param | Required | Format |
|---|---|---|
| `originCityCode` | Yes | Integer string `1..81` (must differ from `destinationCityCode`) |
| `destinationCityCode` | Yes | Integer string `1..81` |
| `date` | No | `YYYY-MM-DD` (UTC day window `[00:00:00.000Z .. 23:59:59.999Z]`, bounded below by `now`) |

**Ordering & availability:** Stale `PENDING_PAYMENT` bookings (`reservationExpiresAt <= now`) are expired first. Matching `PUBLISHED` future trips are ordered with available-seat trips (`isFull: false`) first, full trips (`isFull: true`) after them, and within each group by `departureAt ASC, id ASC`.

### Trip Response Shape (`POST`, `GET /`, `GET /mine`, `PATCH`, `POST /:tripId/cancel`)

```json
{
  "trip": {
    "id": "00000000-0000-4000-8000-000000000001",
    "status": "PUBLISHED",
    "departureAt": "2026-12-20T09:00:00.000Z",
    "seatCapacity": 3,
    "occupiedSeats": 1,
    "freeSeats": 2,
    "isFull": false,
    "priceMinor": 40000,
    "description": "Maslak kampüsten hareket.",
    "contactDetails": "0555 000 00 00",
    "driverCompletedAt": null,
    "cancelledAt": null,
    "createdAt": "2026-11-28T10:00:00.000Z",
    "updatedAt": "2026-11-28T10:00:00.000Z",
    "originCity": { "code": 34, "name": "İstanbul" },
    "destinationCity": { "code": 6, "name": "Ankara" },
    "driver": { "id": "…", "displayName": "Mert Kaya" }
  }
}
```

`GET /api/trips/:tripId` extends `trip.driver` with `bio`, `ratingSummary: { averageScore, ratingCount }`, and `ratings: [{ score, review, createdAt }]` sourced exclusively from the `revealed_ride_ratings` view (`direction = 'PASSENGER_TO_DRIVER'`), ensuring one-sided ratings stay hidden.

### Trip Error Codes

| Status | Code | When |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Invalid city codes, non-İstanbul route, same origin/destination, past departure, invalid date, capacity/price out of range, unknown fields, empty patch, or invalid UUID |
| `403` | `FORBIDDEN` | Caller is not the trip's driver (`PATCH` / `cancel`) |
| `404` | `TRIP_NOT_FOUND` | Trip does not exist |
| `409` | `TRIP_NOT_EDITABLE` | Trip is cancelled, completed, or already departed |
| `409` | `TRIP_FIELDS_FROZEN` | Modifying route, departure time, or price after live bookings or funding requests exist |
| `409` | `CAPACITY_BELOW_OCCUPIED` | Lowering `seatCapacity` below `occupiedSeats` |
| `409` | `TRIP_NOT_CANCELLABLE` | Trip is already cancelled or completed |
| `409` | `TRIP_ALREADY_STARTED` | Cancelling a trip at or after `departureAt` |

---

## 2. Ride Completion (Ege — WBS-9.1)

Detailed feature notes: [RideCompletion.md](RideCompletion.md).

### Endpoint Summary

| Method & Path | Auth | Description | Success |
|---|---|---|---|
| `POST /api/trips/:tripId/complete` | Driver only | Record driver ride-end confirmation after departure; completes bookings where passenger already confirmed | `200 { trip, completedBookingCount }` |
| `POST /api/bookings/:bookingId/complete` | Owning passenger only | Record passenger ride-end confirmation after departure; completes booking if driver already confirmed | `200 { booking }` |

### Behaviour & Privacy Rules

- **Two-way confirmation (`FR-17`):** A `CONFIRMED` booking transitions to `COMPLETED` (with `completedAt`) only after both `trips.driver_completed_at` and `bookings.passenger_completed_at` are recorded. Repeat calls are idempotent and keep original timestamps.
- **Trip closure:** A `PUBLISHED` trip transitions to `COMPLETED` once `driverCompletedAt` is set and zero `PENDING_PAYMENT` or `CONFIRMED` bookings remain.
- **Funded-seat confidentiality (`databaseplan.md` §5.G):** `POST /api/trips/:tripId/complete` returns `{ trip, completedBookingCount }` and never exposes passenger lists, recipient identities, or funded-seat indicators to the driver.
- **Booking fields exposed:** `POST /api/bookings/:bookingId/complete` (and booking read endpoints) return `passengerCompletedAt`, `completedAt`, and `trip.driverCompletedAt`.
- **48-hour automatic completion (`FR-18`):** Unconfirmed `PUBLISHED` trips past `departureAt + 48h` are closed by running `npm run rides:auto-complete` from `backend/` (`backend/scripts/auto-complete-rides.ts`).

### Ride Completion Error Codes

| Status | Code | When |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Invalid `:tripId` or `:bookingId` UUID |
| `403` | `FORBIDDEN` | Caller is not the driver on `POST /api/trips/:tripId/complete` |
| `404` | `TRIP_NOT_FOUND` | Trip does not exist |
| `404` | `BOOKING_NOT_FOUND` | Booking does not exist or belongs to another passenger |
| `409` | `RIDE_NOT_STARTED` | Called before `trip.departureAt` |
| `409` | `TRIP_NOT_COMPLETABLE` | Trip is `CANCELLED` |
| `409` | `BOOKING_NOT_COMPLETABLE` | Booking status is not `CONFIRMED` (e.g. `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`) |

---

## 3. Notifications (Ege — WBS-22.1, WBS-22.2)

Detailed feature notes: [NotificationBackend.md](NotificationBackend.md) and [NotificationEvents.md](NotificationEvents.md).

### Endpoint Summary

All routes require an `ACTIVE`, email-verified account and return `Cache-Control: no-store`.

| Method & Path | Description | Success |
|---|---|---|
| `GET /api/notifications/unread-count` | Return caller's unread notification count | `200 { unreadCount }` |
| `GET /api/notifications` | Paginated notification feed (20/page, newest first); optional `page` (`1..9999`) and `unreadOnly` (`true` \| `false`) | `200 { notifications, unreadCount, page, hasMore }` |
| `POST /api/notifications/:id/read` | Mark one owned notification as read (idempotent) | `200 { notification, unreadCount }` |
| `POST /api/notifications/read-all` | Mark all unread notifications of the caller as read | `200 { updatedCount, unreadCount: 0 }` |

### Notification Response Shape

```json
{
  "id": "00000000-0000-4000-8000-000000000010",
  "recipientId": "…",
  "kind": "BOOKING",
  "text": "İstanbul → Ankara yolculuğunuz için yeni bir rezervasyon var.",
  "link": "/yolculuklar/00000000-0000-4000-8000-000000000001",
  "isRead": false,
  "readAt": null,
  "createdAt": "2026-11-28T10:05:00.000Z"
}
```

- **Supported `kind` values:** `BOOKING`, `CANCELLATION`, `RIDE_REMINDER`, `PAYMENT`, `FUNDING`, `FORUM_REPLY`, `MODERATION`.
- **Display-safe serialization (`databaseplan.md` §5.G):** Raw JSON `payload` objects are never returned by HTTP endpoints; only `text` and internal `link` (starting with `/`) are serialized.
- **Askıda bilet privacy:** `FUNDING` notifications reject metadata keys identifying donor, payer, recipient, driver, trip, route, or email; cancelled funded seats do not notify drivers.
- **24-hour ride-end reminders:** `npm run notifications:reminders` (from `backend/`) sends idempotent `RIDE_REMINDER` notifications to unconfirmed drivers and passengers 24 hours after departure.

### Notification Error Codes

| Status | Code | When |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Unknown query param, `page` outside `1..9999`, `unreadOnly` not `true`/`false`, or invalid UUID `:id` |
| `404` | `NOTIFICATION_NOT_FOUND` | Notification does not exist or belongs to another user |

---

## 4. Other Platform Modules (Teammate WBS-31.2 Sections)

Other backend modules mounted in `backend/src/app.ts` are documented by their feature owners in the linked specifications below (teammates may append consolidated summaries here under `WBS-31.2`):

| Mount Path | Feature Owner | Specification |
|---|---|---|
| `/api/auth` | Egemen (`WBS-1.1`, `1.2`, `2.1`, `2.2`) | [AuthBackend.md](AuthBackend.md) |
| `/api/profiles` | Fuat (`WBS-3.1`) | `backend/src/profiles/router.ts` |
| `/api/bookings` | Bünyamin (`WBS-7.1`) | [BookingBackend.md](BookingBackend.md) |
| `/api/waitlist` | Bünyamin (`WBS-8.1`) | [Waitlist.md](Waitlist.md) |
| `/api/payments` | Alperen (`WBS-10.1`, `10.2`, `11.1`, `14.1`) | [PaymentRelease.md](PaymentRelease.md) · [Refunds.md](Refunds.md) · `backend/src/payments/router.ts` |
| `/api/funding-requests` | Alperen (`WBS-12.1`, `13.1`, `13.2`) | [FundingRequests.md](FundingRequests.md): requests, the anonymous pool, `POST /:requestId/fund` (donor payment) and `GET /donations/:paymentId` (donor receipt) |
| `/api/housing` | Fuat (`WBS-18.1`) | [HousingBackend.md](HousingBackend.md) |
| `/api/forum` | Fuat / Bünyamin (`WBS-19.1`, `21.1`, `23.2`) | [ForumBackend.md](ForumBackend.md) · [ForumSearch.md](ForumSearch.md) · [AiForumSearch.md](AiForumSearch.md) |
| `/api/reports` | Egemen (`WBS-17.1`) | [UserReports.md](UserReports.md) |
| `/api/ride-history`, `/api/no-shows` | Egemen (`WBS-15.1`) | [RideHistoryAndNoShows.md](RideHistoryAndNoShows.md) |
| `/api/ratings` | Egemen (`WBS-16.1`) | [RatingsBackend.md](RatingsBackend.md) |
| `/api/moderation` | Egemen (`WBS-25.1`) | [ModerationBackend.md](ModerationBackend.md) |
| `/api/admin` | Egemen (`WBS-26.1`, `26.2`) | [AdminOverview.md](AdminOverview.md) |
