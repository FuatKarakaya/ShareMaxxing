import type { Prisma } from '@prisma/client';
import { lockTrip } from '../bookings/service';
import { prisma } from '../lib/prisma';
import { notifyPaymentReleased } from '../notifications/events';
import { recordLedgerEvent } from './ledger';
import { lockPayment } from './refunds';

// Release to the driver (WBS-10.2, docs/PaymentRelease.md).
// Payments use iyzico's normal Checkout Form (no marketplace), so a release is an
// application state kept in the ledger: no provider call. It happens in the same
// transaction that sets the booking COMPLETED, so it happens once or not at all.
//
// Only a HELD payment is released, and markRefunded only refunds a HELD payment, so a
// payment ends either RELEASED or REFUNDED, never both. The database refuses a second
// ending too (one_terminal_ledger_event, UNIQUE (payment_id, event_type)).

type Tx = Prisma.TransactionClient;

// Releases the HELD payments of these COMPLETED bookings on one trip.
// The caller holds the trip lock (lock order: trip, then payment).
// A booking with no HELD payment is skipped, so calling this twice does nothing.
export async function releaseHeldPayments(tx: Tx, tripId: string, bookingIds: string[], now: Date): Promise<string[]> {
  if (bookingIds.length === 0) return [];
  const held = await tx.payment.findMany({
    where: { bookingId: { in: bookingIds }, status: 'HELD', booking: { tripId, status: 'COMPLETED' } },
    orderBy: { heldAt: 'asc' },
    select: { id: true },
  });
  if (held.length === 0) return [];

  const trip = await tx.trip.findUniqueOrThrow({
    where: { id: tripId },
    select: { driverId: true, originCity: { select: { name: true } }, destinationCity: { select: { name: true } } },
  });

  const released: string[] = [];
  for (const { id } of held) {
    const payment = await lockPayment(tx, id);
    if (payment.status !== 'HELD') continue;
    await tx.payment.update({ where: { id }, data: { status: 'RELEASED', releasedAt: now } });
    await recordLedgerEvent(tx, id, 'RELEASE', payment.amountMinor);
    // Only the driver is told, with the route. No passenger or donor is named (NFR-07).
    await notifyPaymentReleased(tx, {
      paymentId: id,
      bookingId: payment.bookingId,
      tripId,
      driverId: trip.driverId,
      originCityName: trip.originCity.name,
      destinationCityName: trip.destinationCity.name,
    });
    released.push(id);
  }
  return released;
}

const CATCH_UP_BATCH = 50;

// Catch-up: releases HELD payments whose booking is already COMPLETED, for example a
// booking completed before release existed. Run by `npm run rides:auto-complete`.
// tripIds limits it to some trips (used by tests).
export async function releaseCompletedPayments(options: { now?: Date; tripIds?: string[] } = {}) {
  const now = options.now ?? new Date();
  const pending = await prisma.payment.findMany({
    where: {
      status: 'HELD',
      booking: {
        status: 'COMPLETED',
        ...(options.tripIds ? { tripId: { in: options.tripIds } } : {}),
      },
    },
    orderBy: { heldAt: 'asc' },
    take: CATCH_UP_BATCH,
    select: { id: true, bookingId: true, booking: { select: { tripId: true } } },
  });

  const summary = { released: 0, failed: 0 };
  for (const payment of pending) {
    try {
      const released = await prisma.$transaction(async tx => {
        await lockTrip(tx, payment.booking.tripId);
        return releaseHeldPayments(tx, payment.booking.tripId, [payment.bookingId], now);
      });
      summary.released += released.length;
    } catch (error) {
      summary.failed += 1;
      console.error('Payment release failed.', { paymentId: payment.id, error: error instanceof Error ? error.name : error });
    }
  }
  return summary;
}
