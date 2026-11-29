# Ride Completion (WBS-9.1 / WBS-9.2)

Implements post-departure ride completion confirmations (`FR-17`) and automatic 48-hour ride completion (`FR-18`) per `docs/databaseplan.md` §5.D.

## Endpoints

All endpoints require an authenticated verified active student (`Authorization: Bearer <token>`).

- **`POST /api/trips/:tripId/complete`** (driver only)
  - Rejects before `departureAt` (`409 RIDE_NOT_STARTED`), on `CANCELLED` trips (`409 TRIP_NOT_COMPLETABLE`), or for non-drivers (`403 FORBIDDEN`).
  - Sets `trips.driver_completed_at` (idempotently).
  - Transitions all `CONFIRMED` bookings on the trip whose `passenger_completed_at` is already set to `COMPLETED` (with `completed_at`), and releases their held payments to the driver ([PaymentRelease.md](PaymentRelease.md)).
  - Transitions the trip itself to `COMPLETED` once no `PENDING_PAYMENT` or `CONFIRMED` bookings remain.
  - Returns `{ trip, completedBookingCount }` without exposing passenger or funded-seat identities.

- **`POST /api/bookings/:bookingId/complete`** (owning passenger only)
  - Rejects non-owners (`404 BOOKING_NOT_FOUND`), before `departureAt` (`409 RIDE_NOT_STARTED`), on non-`CONFIRMED` bookings (`409 BOOKING_NOT_COMPLETABLE`), or on `CANCELLED` trips (`409 TRIP_NOT_COMPLETABLE`).
  - Sets `bookings.passenger_completed_at`. If `trips.driver_completed_at` is already present, marks the booking `COMPLETED` (`completed_at`), releases its held payment, and transitions the trip to `COMPLETED` if all active bookings are finished.
  - Returns `{ booking }` including `passengerCompletedAt`, `completedAt`, and `trip.driverCompletedAt`.

## 48-hour automatic completion job

- Service function: `autoCompleteOverdueRides(now = new Date())` in `backend/src/completion/service.ts`
- CLI runner: `npm run rides:auto-complete` (`backend/scripts/auto-complete-rides.ts`)
- Finds `PUBLISHED` trips whose `departure_at` is at least 48 hours in the past, expires stale `PENDING_PAYMENT` holds, fills missing `driver_completed_at` and `passenger_completed_at` timestamps on `CONFIRMED` bookings, marks those bookings `COMPLETED`, releases their held payments, and marks the trip `COMPLETED` once no active holds remain.
- The same script then releases any `HELD` payment whose booking is already `COMPLETED` (catch-up, `releaseCompletedPayments`).

## UI screens

- `/yolculuklar/benim` and `/yolculuklar/:tripId` show `"Yolculuk tamamlandı"` to the driver after `departureAt` until `driverCompletedAt` is recorded, then show waiting/completed status.
- `/yolculuklar/rezervasyonlarim` hides booking cancellation after `departureAt` and shows `"Yolculuk tamamlandı"` on departed `CONFIRMED` bookings until both sides finish.
