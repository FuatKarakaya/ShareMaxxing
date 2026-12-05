import type { BookingStatus, Prisma } from '@prisma/client';

// Seat holds of askıda bilet requests that a donor is paying for (WBS-13.1, docs/FundingRequests.md).
//
// While a donor pays, the request is FUNDING and the recipient has a PENDING_PAYMENT booking
// that holds the seat for 15 minutes. When that booking ends without a payment (the card was
// declined, or the donor left the payment page and the hold ran out), the request goes back
// to OPEN, so another donor can pay for it (UC-12 E1/A1). After the trip's departure it
// becomes EXPIRED instead.
//
// This module imports no service, so bookings, trips and payments can all use it.

type Tx = Prisma.TransactionClient;

// These bookings occupy a seat. Same list as the trip_availability view.
export const SEAT_HOLDING: BookingStatus[] = ['PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED'];

// Settles the FUNDING requests of one trip whose booking is no longer live.
// The caller holds the trip lock, and has already expired stale reservations.
// Only code under the trip lock may put a request back to OPEN: a reader without the lock
// could otherwise reopen a request that a donor is funding at that moment. Readers without
// the lock use isLiveFundedBooking() to show such a request as OPEN instead.
export async function settleFundingHolds(tx: Tx, tripId: string, now: Date) {
  await tx.$executeRaw`
    UPDATE sponsorship_requests r
    SET status = (CASE
                    WHEN r.expires_at > ${now} AND t.status = 'PUBLISHED' AND t.departure_at > ${now}
                    THEN 'OPEN' ELSE 'EXPIRED'
                  END)::sponsorship_status,
        updated_at = ${now}
    FROM trips t
    WHERE t.id = r.trip_id
      AND r.trip_id = ${tripId}::uuid
      AND r.status = 'FUNDING'
      AND NOT EXISTS (
        SELECT 1 FROM bookings b
        WHERE b.sponsorship_request_id = r.id
          AND b.status IN ('PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED')
      )`;
}

// Ends the seat hold of a funded booking whose donor payment failed for good, and gives the
// request back to the pool at once. The caller holds the trip lock.
export async function releaseFundingHold(tx: Tx, tripId: string, bookingId: string, now: Date) {
  await tx.booking.updateMany({
    where: { id: bookingId, status: 'PENDING_PAYMENT', sponsorshipRequestId: { not: null } },
    data: { status: 'EXPIRED' },
  });
  await settleFundingHolds(tx, tripId, now);
}

// For readers without the trip lock: does this booking still hold its seat?
export function isLiveFundedBooking(booking: { status: BookingStatus; reservationExpiresAt: Date }, now: Date) {
  return booking.status === 'CONFIRMED'
    || booking.status === 'COMPLETED'
    || (booking.status === 'PENDING_PAYMENT' && booking.reservationExpiresAt > now);
}
