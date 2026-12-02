import { Prisma } from '@prisma/client';
import {
  bookingSelect,
  expireStaleReservations,
  lockTrip,
  toBookingResponse,
} from '../bookings/service';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { releaseHeldPayments } from '../payments/release';
import { toTripResponse, tripSelect } from '../trips/service';

// Number of hours after departureAt after which unconfirmed rides finish automatically (FR-18, databaseplan.md 5.D).
export const AUTO_COMPLETE_HOURS = 48;

type Tx = Prisma.TransactionClient;

async function syncTripCompletionStatus(tx: Tx, tripId: string, currentStatus: string, driverCompletedAt: Date | null) {
  if (!driverCompletedAt || currentStatus === 'COMPLETED') {
    return;
  }
  const remainingCount = await tx.booking.count({
    where: {
      tripId,
      status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
    },
  });
  if (remainingCount === 0) {
    await tx.trip.update({
      where: { id: tripId },
      data: { status: 'COMPLETED' },
    });
  }
}

export async function confirmDriverCompletion(driverId: string, tripId: string, now = new Date()) {
  return prisma.$transaction(async tx => {
    const trip = await lockTrip(tx, tripId);
    if (trip.driverId !== driverId) {
      throw new ApiError(403, 'FORBIDDEN', 'Bu yolculuğu yalnızca sürücüsü tamamlandı olarak işaretleyebilir.');
    }
    if (trip.status === 'CANCELLED') {
      throw new ApiError(409, 'TRIP_NOT_COMPLETABLE', 'İptal edilmiş bir yolculuk tamamlanamaz.');
    }
    if (trip.departureAt > now) {
      throw new ApiError(409, 'RIDE_NOT_STARTED', 'Yolculuk henüz başlamadı. Kalkış saatinden sonra tamamlandı olarak işaretleyebilirsiniz.');
    }

    await expireStaleReservations(tx, tripId, now);

    const driverCompletedAt = trip.driverCompletedAt ?? now;
    if (trip.driverCompletedAt === null) {
      await tx.trip.update({
        where: { id: tripId },
        data: { driverCompletedAt },
      });
    }

    // Complete all CONFIRMED bookings (funded seats included) where the passenger has already confirmed,
    // and release their held payments to the driver (WBS-10.2).
    const eligible = await tx.booking.findMany({
      where: {
        tripId,
        status: 'CONFIRMED',
        passengerCompletedAt: { not: null },
      },
      select: { id: true },
    });
    const completedIds = eligible.map(booking => booking.id);
    if (completedIds.length > 0) {
      await tx.booking.updateMany({
        where: { id: { in: completedIds } },
        data: {
          status: 'COMPLETED',
          completedAt: now,
        },
      });
      await releaseHeldPayments(tx, tripId, completedIds, now);
    }

    await syncTripCompletionStatus(tx, tripId, trip.status, driverCompletedAt);

    // Driver response deliberately excludes passenger lists so funded seats never leak (databaseplan.md 5.G).
    const updatedTrip = await tx.trip.findUniqueOrThrow({
      where: { id: tripId },
      select: tripSelect,
    });

    return {
      trip: toTripResponse(updatedTrip),
      completedBookingCount: completedIds.length,
    };
  });
}

export async function confirmPassengerCompletion(passengerId: string, bookingId: string, now = new Date()) {
  const row = await prisma.$transaction(async tx => {
    const owned = await tx.booking.findFirst({
      where: { id: bookingId, passengerId },
      select: { tripId: true },
    });
    if (!owned) {
      throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı.');
    }

    const trip = await lockTrip(tx, owned.tripId);
    await expireStaleReservations(tx, owned.tripId, now);

    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      select: { status: true, passengerCompletedAt: true, completedAt: true },
    });

    if (booking.status === 'COMPLETED') {
      return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: bookingSelect });
    }
    if (booking.status !== 'CONFIRMED') {
      throw new ApiError(409, 'BOOKING_NOT_COMPLETABLE', 'Yalnızca onaylanmış rezervasyonlar tamamlandı olarak işaretlenebilir.');
    }
    if (trip.status === 'CANCELLED') {
      throw new ApiError(409, 'TRIP_NOT_COMPLETABLE', 'İptal edilmiş bir yolculuk tamamlanamaz.');
    }
    if (trip.departureAt > now) {
      throw new ApiError(409, 'RIDE_NOT_STARTED', 'Yolculuk henüz başlamadı. Kalkış saatinden sonra tamamlandı olarak işaretleyebilirsiniz.');
    }

    const passengerCompletedAt = booking.passengerCompletedAt ?? now;
    const bothConfirmed = trip.driverCompletedAt !== null;

    // Both timestamps must be present whenever status transitions to COMPLETED (bookings_completed_chk).
    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: bothConfirmed
        ? { passengerCompletedAt, completedAt: now, status: 'COMPLETED' }
        : { passengerCompletedAt },
      select: bookingSelect,
    });

    if (bothConfirmed) {
      // The ride has ended for this booking: release its held payment to the driver (WBS-10.2).
      await releaseHeldPayments(tx, owned.tripId, [bookingId], now);
      await syncTripCompletionStatus(tx, owned.tripId, trip.status, trip.driverCompletedAt);
      return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: bookingSelect });
    }

    return updated;
  });

  return toBookingResponse(row);
}

export async function autoCompleteOverdueRides(now = new Date()) {
  const cutoff = new Date(now.getTime() - AUTO_COMPLETE_HOURS * 60 * 60 * 1000);
  const candidates = await prisma.trip.findMany({
    where: {
      status: 'PUBLISHED',
      departureAt: { lte: cutoff },
    },
    select: { id: true },
  });

  let processedTrips = 0;
  let driverAutoConfirmedCount = 0;
  const completedBookingIds: string[] = [];
  const completedTripIds: string[] = [];
  const releasedPaymentIds: string[] = [];

  for (const candidate of candidates) {
    await prisma.$transaction(async tx => {
      const trip = await lockTrip(tx, candidate.id);
      if (trip.status !== 'PUBLISHED' || trip.departureAt > cutoff) {
        return;
      }

      processedTrips += 1;
      await expireStaleReservations(tx, trip.id, now);

      const driverCompletedAt = trip.driverCompletedAt ?? now;
      if (trip.driverCompletedAt === null) {
        await tx.trip.update({
          where: { id: trip.id },
          data: { driverCompletedAt },
        });
        driverAutoConfirmedCount += 1;
      }

      const confirmedBookings = await tx.booking.findMany({
        where: { tripId: trip.id, status: 'CONFIRMED' },
        select: { id: true, passengerCompletedAt: true },
      });

      for (const booking of confirmedBookings) {
        await tx.booking.update({
          where: { id: booking.id },
          data: {
            passengerCompletedAt: booking.passengerCompletedAt ?? now,
            completedAt: now,
            status: 'COMPLETED',
          },
        });
        completedBookingIds.push(booking.id);
      }
      // Release the held payments of the bookings completed here (WBS-10.2).
      releasedPaymentIds.push(...await releaseHeldPayments(tx, trip.id, confirmedBookings.map(booking => booking.id), now));

      const remainingCount = await tx.booking.count({
        where: {
          tripId: trip.id,
          status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
        },
      });
      if (remainingCount === 0) {
        await tx.trip.update({
          where: { id: trip.id },
          data: { status: 'COMPLETED' },
        });
        completedTripIds.push(trip.id);
      }
    });
  }

  return {
    processedTrips,
    driverAutoConfirmedCount,
    completedBookingIds,
    completedTripIds,
    releasedPaymentIds,
  };
}
