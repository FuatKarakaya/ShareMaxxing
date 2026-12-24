import { randomUUID } from 'node:crypto';
import type { BookingStatus, PaymentStatus } from '@prisma/client';
import { expireStaleReservations, lockTrip, RESERVATION_MINUTES } from '../bookings/service';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import type { PaymentProvider } from '../payments/provider';
import { openPaymentPage, recordCheckoutToken, type PaymentPageRequest } from '../payments/service';
import { markBooked, refreshWaitlist, seatsOfferedToOthers } from '../waitlist/service';
import { isLiveFundedBooking, releaseFundingHold, SEAT_HOLDING } from './holds';
import { expireStaleRequests } from './service';

// Anonymous donor payment (WBS-13.1, FR-23, FR-24, UC-12, docs/FundingRequests.md).
//
// A donor picks a request from the pool by its ID and pays the seat price. In one transaction
// the request becomes FUNDING, the recipient gets a PENDING_PAYMENT booking that holds the seat
// for 15 minutes, and the donor's payment attempt is created. The provider is called after
// commit. The checkout callback (payments/service.ts) then confirms the booking and sets the
// request FUNDED, or gives the request back to the pool.
//
// Privacy (NFR-07): the donor never gets the booking, trip, route or recipient, and the
// recipient and driver never get the donor. Refusals do not say why when the reason would
// reveal the trip (for example that the donor drives it).
//
// Lock order, as everywhere: trip → request → payment.

const notOpen = () => new ApiError(409, 'FUNDING_REQUEST_NOT_OPEN', 'Bu askıda bilet talebi şu anda desteklenemiyor.');

export async function fundRequest(
  provider: PaymentProvider,
  donorId: string,
  requestId: string,
  request: PaymentPageRequest,
) {
  const { payment, created, tripId } = await prisma.$transaction(async tx => {
    const found = await tx.sponsorshipRequest.findUnique({ where: { id: requestId }, select: { tripId: true } });
    if (!found) throw new ApiError(404, 'FUNDING_REQUEST_NOT_FOUND', 'Askıda bilet talebi bulunamadı.');
    const trip = await lockTrip(tx, found.tripId);
    const now = new Date();
    // Ends holds whose donor never finished paying, so their requests are OPEN again.
    await expireStaleReservations(tx, trip.id, now);
    await tx.$queryRaw`SELECT id FROM sponsorship_requests WHERE id = ${requestId}::uuid FOR UPDATE`;
    await expireStaleRequests(tx, { id: requestId }, now);
    await refreshWaitlist(tx, trip, now);
    const current = await tx.sponsorshipRequest.findUniqueOrThrow({ where: { id: requestId } });

    // One message for both cases, so a driver does not learn the request is on their trip.
    if (current.recipientId === donorId || trip.driverId === donorId) {
      throw new ApiError(409, 'FUNDING_NOT_ALLOWED', 'Bu askıda bilet talebini destekleyemezsiniz.');
    }

    if (current.status === 'FUNDING') {
      // The same donor is back (for example after leaving the payment page): open a new page
      // for the same attempt. Anyone else has to wait until the hold ends.
      const open = await tx.payment.findFirst({
        where: {
          payerId: donorId,
          status: { in: ['CREATED', 'PENDING'] },
          booking: { sponsorshipRequestId: requestId, status: 'PENDING_PAYMENT' },
        },
      });
      if (open) return { payment: open, created: false, tripId: trip.id };
      throw notOpen();
    }
    if (current.status !== 'OPEN' || current.expiresAt <= now || trip.status !== 'PUBLISHED' || trip.departureAt <= now) {
      throw notOpen();
    }
    // The price cannot change while the request is live (TRIP_FIELDS_FROZEN); check anyway.
    if (current.amountMinor !== trip.priceMinor) throw notOpen();

    const live = await tx.booking.findMany({
      where: { tripId: trip.id, status: { in: SEAT_HOLDING } },
      select: { passengerId: true },
    });
    if (live.some(booking => booking.passengerId === current.recipientId)) throw notOpen();
    if (live.length + await seatsOfferedToOthers(tx, trip.id, current.recipientId, now) >= trip.seatCapacity) {
      throw new ApiError(409, 'TRIP_FULL', 'Bu talep için şu anda boş koltuk yok.');
    }

    // The recipient's seat. No booking notification: the driver must not learn of a funded
    // seat, and the recipient is told once it is paid.
    const booking = await tx.booking.create({
      data: {
        tripId: trip.id,
        passengerId: current.recipientId,
        sponsorshipRequestId: requestId,
        priceMinor: current.amountMinor,
        reservationExpiresAt: new Date(now.getTime() + RESERVATION_MINUTES * 60 * 1000),
      },
      select: { id: true },
    });
    await markBooked(tx, trip.id, current.recipientId);
    await tx.sponsorshipRequest.update({ where: { id: requestId }, data: { status: 'FUNDING' } });
    const payment = await tx.payment.create({
      data: {
        bookingId: booking.id,
        payerId: donorId,
        amountMinor: current.amountMinor,
        idempotencyKey: randomUUID(),
        status: 'PENDING',
      },
    });
    return { payment, created: true, tripId: trip.id };
  });

  const result = await openPaymentPage(provider, payment, request);
  if (!result.ok) {
    // Nothing was collected for a new attempt: close it and give the request back to the pool.
    // A reused attempt stays PENDING: an earlier payment page for it may still complete.
    if (created && !result.uncertain) {
      await prisma.$transaction(async tx => {
        await lockTrip(tx, tripId);
        await tx.$queryRaw`SELECT id FROM sponsorship_requests WHERE id = ${requestId}::uuid FOR UPDATE`;
        const closed = await tx.payment.updateMany({
          where: { id: payment.id, status: 'PENDING' },
          data: { status: 'FAILED', failureCode: result.failureCode },
        });
        if (closed.count) await releaseFundingHold(tx, tripId, payment.bookingId, new Date());
      });
    }
    throw new ApiError(502, 'PAYMENT_PROVIDER_ERROR', result.message);
  }
  await recordCheckoutToken(payment.id, result.token);
  return { paymentId: payment.id, paymentPageUrl: result.paymentPageUrl };
}

export type DonationStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDING' | 'REFUNDED';

// What the donor may know about their own payment, and nothing about the seat itself.
function donationStatus(
  payment: PaymentStatus,
  booking: { status: BookingStatus; reservationExpiresAt: Date },
  now: Date,
): DonationStatus {
  switch (payment) {
    case 'CREATED':
    case 'PENDING':
      // The seat hold ended before the payment finished (it may not be marked yet).
      // If the payment still completes, it is refunded.
      return isLiveFundedBooking(booking, now) ? 'PENDING' : 'EXPIRED';
    case 'HELD':
      return booking.status === 'CONFIRMED' || booking.status === 'COMPLETED' ? 'PAID' : 'REFUNDING';
    case 'RELEASED':
      return 'PAID';
    case 'REFUNDED':
      return 'REFUNDED';
    case 'FAILED':
      return 'FAILED';
  }
}

// The donor's receipt for the thank-you screen (WBS-13.2). Only the payer of a funded seat can
// read it; anyone else, and any ordinary payment, gets the same 404 as a missing one.
export async function getDonation(donorId: string, paymentId: string) {
  const row = await prisma.payment.findFirst({
    where: { id: paymentId, payerId: donorId, booking: { sponsorshipRequestId: { not: null } } },
    select: {
      id: true,
      status: true,
      amountMinor: true,
      createdAt: true,
      booking: { select: { status: true, reservationExpiresAt: true } },
    },
  });
  if (!row) throw new ApiError(404, 'DONATION_NOT_FOUND', 'Destek kaydı bulunamadı.');
  // An explicit field list: no booking, trip, request or recipient field (NFR-07).
  return {
    paymentId: row.id,
    status: donationStatus(row.status, row.booking, new Date()),
    amountMinor: Number(row.amountMinor),
    createdAt: row.createdAt,
  };
}
