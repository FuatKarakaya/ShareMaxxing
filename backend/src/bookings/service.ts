import { Prisma, type BookingStatus, type Trip } from '@prisma/client';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { notifyBookingCancelled, notifyBookingCreated } from '../notifications/events';
import type { PaymentProvider } from '../payments/provider';
import { settleFundingHolds } from '../funding/holds';
import { lockPayment, markRefunded, notifyRefund, requestRefund, requireProvider } from '../payments/refunds';
import { markBooked, refreshWaitlist, seatsOfferedToOthers } from '../waitlist/service';

// A PENDING_PAYMENT booking holds its seat this long while the passenger pays (database plan 4.2).
export const RESERVATION_MINUTES = 15;

// These bookings occupy a seat. Same list as the trip_availability view.
const SEAT_HOLDING: BookingStatus[] = ['PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED'];

export const bookingSelect = {
  id: true,
  status: true,
  priceMinor: true,
  reservationExpiresAt: true,
  passengerCompletedAt: true,
  completedAt: true,
  cancelledAt: true,
  createdAt: true,
  trip: {
    select: {
      id: true,
      departureAt: true,
      status: true,
      driverCompletedAt: true,
      originCity: { select: { code: true, name: true } },
      destinationCity: { select: { code: true, name: true } },
      driver: { select: { id: true, displayName: true } },
    },
  },
  payments: {
    where: { status: { not: 'FAILED' } },
    select: { status: true },
  },
} satisfies Prisma.BookingSelect;

type BookingRow = Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;

export function toBookingResponse(row: BookingRow) {
  const { payments, priceMinor, ...booking } = row;
  return {
    ...booking,
    // Money is integer kuruş. It is far below 2^53, so a JSON number is safe.
    priceMinor: Number(priceMinor),
    paymentStatus: payments[0]?.status ?? null,
  };
}

type Tx = Prisma.TransactionClient;

// Locks the trip row. Booking, cancelling and expiring all take this lock,
// so two requests for the same trip never count seats at the same time.
export async function lockTrip(tx: Tx, tripId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM trips WHERE id = ${tripId}::uuid FOR UPDATE`;
  if (!rows.length) throw new ApiError(404, 'TRIP_NOT_FOUND', 'Yolculuk bulunamadı.');
  return tx.trip.findUniqueOrThrow({ where: { id: tripId } });
}

// Unpaid reservations past their deadline give their seat back. The caller holds the trip lock.
// A funded seat whose donor never finished paying gives its request back to the pool (WBS-13.1).
export async function expireStaleReservations(tx: Tx, tripId: string, now: Date) {
  await tx.booking.updateMany({
    where: { tripId, status: 'PENDING_PAYMENT', reservationExpiresAt: { lte: now } },
    data: { status: 'EXPIRED' },
  });
  await settleFundingHolds(tx, tripId, now);
}

export async function createBooking(passengerId: string, tripId: string) {
  const row = await prisma.$transaction(async tx => {
    const trip = await lockTrip(tx, tripId);
    const now = new Date();
    if (trip.status !== 'PUBLISHED' || trip.departureAt <= now) {
      throw new ApiError(409, 'TRIP_NOT_BOOKABLE', 'Bu yolculuk için rezervasyon yapılamaz.');
    }
    if (trip.driverId === passengerId) {
      throw new ApiError(409, 'OWN_TRIP', 'Kendi yolculuğunuza rezervasyon yapamazsınız.');
    }
    await expireStaleReservations(tx, tripId, now);
    // Freed seats go to the waitlist first (WBS-8.1).
    await refreshWaitlist(tx, trip, now);
    const live = await tx.booking.findMany({
      where: { tripId, status: { in: SEAT_HOLDING } },
      select: { passengerId: true },
    });
    if (live.some(booking => booking.passengerId === passengerId)) {
      throw new ApiError(409, 'ALREADY_BOOKED', 'Bu yolculukta zaten bir rezervasyonunuz var.');
    }
    // An open askıda bilet request would clash with a later funded booking (WBS-12.1).
    const openRequest = await tx.sponsorshipRequest.count({
      where: { tripId, recipientId: passengerId, status: { in: ['OPEN', 'FUNDING'] }, expiresAt: { gt: now } },
    });
    if (openRequest > 0) {
      throw new ApiError(
        409,
        'FUNDING_REQUEST_OPEN',
        'Bu yolculuk için açık bir askıda bilet talebiniz var. Önce talebinizi iptal edin.',
      );
    }
    // A seat offered to someone on the waitlist is not free for anyone else.
    if (live.length + await seatsOfferedToOthers(tx, tripId, passengerId, now) >= trip.seatCapacity) {
      throw new ApiError(409, 'TRIP_FULL', 'Bu yolculukta boş koltuk kalmadı.');
    }
    const booking = await tx.booking.create({
      data: {
        tripId,
        passengerId,
        priceMinor: trip.priceMinor,
        reservationExpiresAt: new Date(now.getTime() + RESERVATION_MINUTES * 60 * 1000),
      },
      select: bookingSelect,
    });
    await markBooked(tx, tripId, passengerId);
    await notifyBookingCreated(tx, {
      tripId,
      bookingId: booking.id,
      driverId: booking.trip.driver.id,
      passengerId,
      originCityName: booking.trip.originCity.name,
      destinationCityName: booking.trip.destinationCity.name,
    });
    return booking;
  });
  return toBookingResponse(row);
}

export async function listMyBookings(passengerId: string) {
  // A stale unpaid reservation is shown as expired even if nobody touched its trip since.
  await prisma.booking.updateMany({
    where: { passengerId, status: 'PENDING_PAYMENT', reservationExpiresAt: { lte: new Date() } },
    data: { status: 'EXPIRED' },
  });
  const rows = await prisma.booking.findMany({
    where: { passengerId },
    orderBy: { createdAt: 'desc' },
    select: bookingSelect,
  });
  return rows.map(toBookingResponse);
}

// Marks the booking cancelled, offers the seat to the waitlist and notifies.
// The caller holds the trip lock.
async function cancelLockedBooking(tx: Tx, trip: Trip, bookingId: string, passengerId: string, sponsorshipRequestId: string | null, now: Date) {
  const isFundedSeat = sponsorshipRequestId !== null;
  const cancelled = await tx.booking.update({
    where: { id: bookingId },
    data: { status: 'CANCELLED', cancelledAt: now },
    select: bookingSelect,
  });
  // A cancelled funded seat ends its request, so the trip is no longer frozen and the
  // recipient may ask again (WBS-13.1).
  if (sponsorshipRequestId) {
    await tx.sponsorshipRequest.updateMany({
      where: { id: sponsorshipRequestId, status: { in: ['FUNDING', 'FUNDED'] } },
      data: { status: 'CANCELLED' },
    });
  }
  // The freed seat is offered to the first person on the waitlist (UC-07 A1).
  await refreshWaitlist(tx, trip, now);
  await notifyBookingCancelled(tx, {
    tripId: cancelled.trip.id,
    bookingId: cancelled.id,
    driverId: cancelled.trip.driver.id,
    passengerId,
    originCityName: cancelled.trip.originCity.name,
    destinationCityName: cancelled.trip.destinationCity.name,
    isFundedSeat,
  });
  return cancelled;
}

// Cancels the caller's own booking (WBS-7.1). A CONFIRMED booking's held payment is
// refunded first (WBS-11.1): the provider is called outside any transaction, and the
// booking is cancelled only after the refund succeeds. A failed refund changes nothing.
export async function cancelBooking(getProvider: () => PaymentProvider, passengerId: string, bookingId: string) {
  const step = await prisma.$transaction(async tx => {
    const owned = await tx.booking.findFirst({ where: { id: bookingId, passengerId }, select: { tripId: true } });
    // Another user's booking looks the same as a missing one.
    if (!owned) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı.');
    const trip = await lockTrip(tx, owned.tripId);
    const now = new Date();
    await expireStaleReservations(tx, owned.tripId, now);
    // Read the status again: it may have changed before we got the lock.
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      select: { status: true, sponsorshipRequestId: true },
    });
    if (booking.status !== 'PENDING_PAYMENT' && booking.status !== 'CONFIRMED') {
      throw new ApiError(409, 'BOOKING_NOT_CANCELLABLE', 'Bu rezervasyon iptal edilemez.');
    }
    if (trip.departureAt <= now) {
      throw new ApiError(409, 'TRIP_ALREADY_STARTED', 'Yolculuk başladıktan sonra rezervasyon iptal edilemez.');
    }
    // A donor is paying for this seat right now. Its hold ends within minutes either way.
    if (booking.status === 'PENDING_PAYMENT' && booking.sponsorshipRequestId !== null) {
      throw new ApiError(
        409,
        'FUNDING_IN_PROGRESS',
        'Bu koltuk için askıda bilet ödemesi sürüyor. Lütfen birkaç dakika sonra tekrar deneyin.',
      );
    }
    const held = booking.status === 'CONFIRMED'
      ? await tx.payment.findFirst({ where: { bookingId, status: 'HELD' } })
      : null;
    if (!held) {
      // No money is held (unpaid reservation): cancel right away.
      const row = await cancelLockedBooking(tx, trip, bookingId, passengerId, booking.sponsorshipRequestId, now);
      return { kind: 'done', row } as const;
    }
    // Nothing is written yet: the refund must succeed first.
    return { kind: 'refund', held, tripId: owned.tripId, sponsorshipRequestId: booking.sponsorshipRequestId } as const;
  });
  if (step.kind === 'done') return toBookingResponse(step.row);

  const { held, tripId, sponsorshipRequestId } = step;
  const result = await requestRefund(requireProvider(getProvider), held);
  if (!result.ok) {
    // A concurrent cancel may have refunded it already: then this one succeeded too.
    const current = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, select: bookingSelect });
    if (current.status === 'CANCELLED' && current.payments[0]?.status === 'REFUNDED') return toBookingResponse(current);
    console.error('Refund failed; booking left unchanged.', { paymentId: held.id, failureCode: result.failureCode });
    throw new ApiError(502, 'REFUND_FAILED', `İade yapılamadı, rezervasyonunuz iptal edilmedi. ${result.message}`);
  }

  const row = await prisma.$transaction(async tx => {
    const trip = await lockTrip(tx, tripId);
    const now = new Date();
    const payment = await lockPayment(tx, held.id);
    const refunded = await markRefunded(tx, payment, result.providerRefundId, now);
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { status: true } });
    // The money is already back, so the departure time is not checked again here.
    const cancelled = booking.status === 'CONFIRMED'
      ? await cancelLockedBooking(tx, trip, bookingId, passengerId, sponsorshipRequestId, now)
      : await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: bookingSelect });
    if (refunded) await notifyRefund(tx, payment);
    return cancelled;
  });
  return toBookingResponse(row);
}
