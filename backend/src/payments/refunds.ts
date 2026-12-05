import type { Payment, Prisma } from '@prisma/client';
import { lockTrip } from '../bookings/service';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { notifyDonationRefunded, notifyPaymentRefunded } from '../notifications/events';
import { recordLedgerEvent } from './ledger';
import type { PaymentProvider, RefundResult } from './provider';

// Refunds (WBS-11.1, docs/Refunds.md).
// The provider is always called outside a database transaction: no row lock is held
// across the network. A refund is recorded only after the provider confirms it.
//
// "Refund owed" is not a separate state: a HELD payment on a CANCELLED or EXPIRED
// booking still has to be returned. retryOwedRefunds() finds and refunds those, so a
// failed refund is retried from the database and survives restarts.

type Tx = Prisma.TransactionClient;

// Lock order everywhere: trip row first, then the payment row.
export async function lockPayment(tx: Tx, paymentId: string) {
  await tx.$queryRaw`SELECT id FROM payments WHERE id = ${paymentId}::uuid FOR UPDATE`;
  return tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
}

// Returns the provider, or a clear 503 when payments are not configured.
export function requireProvider(getProvider: () => PaymentProvider): PaymentProvider {
  try {
    return getProvider();
  } catch (error) {
    console.error('Payment provider is not configured:', error instanceof Error ? error.message : error);
    throw new ApiError(503, 'PAYMENTS_UNAVAILABLE', 'Ödeme şu anda kullanılamıyor.');
  }
}

// Calls the provider for one HELD payment. Never throws: a network error is a failure.
export async function requestRefund(
  provider: PaymentProvider,
  payment: Pick<Payment, 'id' | 'providerTransactionId' | 'amountMinor'>,
): Promise<RefundResult> {
  if (!payment.providerTransactionId) {
    return {
      ok: false,
      failureCode: 'MISSING_TRANSACTION',
      message: 'Ödeme kaydı eksik olduğu için iade yapılamadı.',
      uncertain: false,
    };
  }
  try {
    return await provider.refund(payment.providerTransactionId, payment.amountMinor);
  } catch (error) {
    console.error('Refund request threw.', { paymentId: payment.id, error: error instanceof Error ? error.name : error });
    return {
      ok: false,
      failureCode: 'REFUND_ERROR',
      message: 'İade şu anda yapılamadı. Lütfen birkaç dakika sonra tekrar deneyin.',
      uncertain: true,
    };
  }
}

// Records a refund the provider has confirmed. The caller holds the trip lock and the
// payment lock. Only a HELD payment can be refunded, so a RELEASED payment never is.
export async function markRefunded(tx: Tx, payment: Payment, providerRefundId: string, now: Date): Promise<boolean> {
  if (payment.status !== 'HELD') return false;
  await tx.payment.update({
    where: { id: payment.id },
    data: { status: 'REFUNDED', refundedAt: now, providerRefundId },
  });
  await recordLedgerEvent(tx, payment.id, 'REFUND', payment.amountMinor);
  return true;
}

// Tells the payer their money came back. A funded seat (askıda bilet) is paid by the
// donor: the donor gets a notice with no route or trip, the recipient gets no refund
// message, and the donor stays anonymous.
export async function notifyRefund(tx: Tx, payment: Payment) {
  const booking = await tx.booking.findUniqueOrThrow({
    where: { id: payment.bookingId },
    select: {
      passengerId: true,
      tripId: true,
      sponsorshipRequestId: true,
      trip: { select: { originCity: { select: { name: true } }, destinationCity: { select: { name: true } } } },
    },
  });
  if (booking.passengerId !== payment.payerId) {
    if (booking.sponsorshipRequestId !== null) await notifyDonationRefunded(tx, { donorId: payment.payerId });
    return;
  }
  await notifyPaymentRefunded(tx, {
    paymentId: payment.id,
    bookingId: payment.bookingId,
    tripId: booking.tripId,
    passengerId: booking.passengerId,
    originCityName: booking.trip.originCity.name,
    destinationCityName: booking.trip.destinationCity.name,
  });
}

export type OwedRefundOutcome = 'refunded' | 'not_owed' | 'failed';

// Refunds one payment if it is still owed (HELD on a CANCELLED or EXPIRED booking).
// A failure is logged and changes nothing, so the next sweep retries it.
export async function refundOwedPayment(provider: PaymentProvider, paymentId: string, now = new Date()): Promise<OwedRefundOutcome> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { booking: { select: { status: true, tripId: true } } },
  });
  if (!payment || payment.status !== 'HELD') return 'not_owed';
  if (payment.booking.status !== 'CANCELLED' && payment.booking.status !== 'EXPIRED') return 'not_owed';

  const result = await requestRefund(provider, payment);
  if (!result.ok) {
    console.error('Refund failed; it will be retried.', { paymentId, failureCode: result.failureCode });
    return 'failed';
  }

  const recorded = await prisma.$transaction(async tx => {
    await lockTrip(tx, payment.booking.tripId);
    const current = await lockPayment(tx, paymentId);
    if (!(await markRefunded(tx, current, result.providerRefundId, now))) return false;
    await notifyRefund(tx, current);
    return true;
  });
  return recorded ? 'refunded' : 'not_owed';
}

const SWEEP_BATCH = 50;

// Retries every refund that is still owed, one payment at a time.
// tripIds limits the sweep to some trips (used by tests).
export async function retryOwedRefunds(provider: PaymentProvider, options: { now?: Date; tripIds?: string[] } = {}) {
  const now = options.now ?? new Date();
  const owed = await prisma.payment.findMany({
    where: {
      status: 'HELD',
      booking: {
        status: { in: ['CANCELLED', 'EXPIRED'] },
        ...(options.tripIds ? { tripId: { in: options.tripIds } } : {}),
      },
    },
    orderBy: { heldAt: 'asc' },
    take: SWEEP_BATCH,
    select: { id: true },
  });
  const summary = { refunded: 0, failed: 0 };
  for (const { id } of owed) {
    try {
      const outcome = await refundOwedPayment(provider, id, now);
      if (outcome === 'refunded') summary.refunded += 1;
      if (outcome === 'failed') summary.failed += 1;
    } catch (error) {
      summary.failed += 1;
      console.error('Refund retry crashed.', { paymentId: id, error: error instanceof Error ? error.name : error });
    }
  }
  return summary;
}

export const REFUND_RETRY_INTERVAL_MS = 60_000;

// Runs the sweep at start-up and then every minute. Sweeps never overlap.
export function startRefundRetries(provider: PaymentProvider, intervalMs = REFUND_RETRY_INTERVAL_MS) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const { refunded, failed } = await retryOwedRefunds(provider);
      if (refunded || failed) console.log(`Refund retry: refunded=${refunded}, failed=${failed}`);
    } catch (error) {
      console.error('Refund retry sweep failed:', error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(() => { void run(); }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
