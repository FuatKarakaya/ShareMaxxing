import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { expireStaleReservations, lockTrip } from '../bookings/service';
import { ApiError } from '../lib/errors';
import { releaseFundingHold } from '../funding/holds';
import { prisma } from '../lib/prisma';
import {
  notifyAskidaBiletFunded, notifyDonationLateExpired, notifyPaymentHeld, notifyPaymentLateExpired,
} from '../notifications/events';
import { recordLedgerEvent } from './ledger';
import type { CheckoutResult, PaymentProvider } from './provider';
import { lockPayment } from './refunds';

// Pay and hold (WBS-10.1) with iyzico's hosted Checkout Form.
// Lock order everywhere: trip row first (same rule as bookings), then the askıda bilet
// request (funded seats only), then the payment row.

export type PaymentPageRequest = { ip: string; apiOrigin: string };

function tokenDigest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function tokenEquals(a: string, b: string): boolean {
  return timingSafeEqual(tokenDigest(a), tokenDigest(b));
}

// Records each provider checkout token issued for a payment attempt so callbacks can verify
// token ownership before mutating payment state (F-05).
export async function recordCheckoutToken(paymentId: string, token: string): Promise<void> {
  await prisma.$executeRaw`
    UPDATE payments
    SET checkout_tokens = array_append(checkout_tokens, ${token})
    WHERE id = ${paymentId}::uuid
      AND NOT (${token} = ANY(checkout_tokens))
  `;
}

// Asks the provider for the hosted payment page of one payment attempt. Never called inside
// a transaction: no row lock is held across the network.
export function openPaymentPage(
  provider: PaymentProvider,
  payment: { id: string; bookingId: string; payerId: string; amountMinor: bigint },
  request: PaymentPageRequest,
) {
  return provider.startCheckout({
    paymentId: payment.id,
    bookingId: payment.bookingId,
    amountMinor: payment.amountMinor,
    buyerId: payment.payerId,
    ip: request.ip,
    callbackUrl: `${request.apiOrigin}/api/payments/callback/${payment.id}`,
  });
}

// Starts (or restarts) the payment of the caller's own PENDING_PAYMENT booking and
// returns the iyzico page the browser should be sent to.
export async function startCheckout(
  provider: PaymentProvider,
  passengerId: string,
  bookingId: string,
  request: PaymentPageRequest,
) {
  const { payment, created } = await prisma.$transaction(async tx => {
    const owned = await tx.booking.findFirst({ where: { id: bookingId, passengerId }, select: { tripId: true } });
    // Another user's booking looks the same as a missing one.
    if (!owned) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı.');
    await lockTrip(tx, owned.tripId);
    await expireStaleReservations(tx, owned.tripId, new Date());
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
    // A funded seat (askıda bilet) is paid only by its donor, through the funding flow (WBS-13.1).
    if (booking.sponsorshipRequestId !== null) {
      throw new ApiError(409, 'BOOKING_NOT_PAYABLE', 'Bu rezervasyon için ödeme yapılamaz.');
    }
    if (booking.status === 'EXPIRED') {
      throw new ApiError(409, 'RESERVATION_EXPIRED', 'Rezervasyon süresi doldu. Lütfen yeniden rezervasyon yapın.');
    }
    if (booking.status === 'CONFIRMED' || booking.status === 'COMPLETED') {
      throw new ApiError(409, 'ALREADY_PAID', 'Bu rezervasyonun ödemesi zaten yapıldı.');
    }
    if (booking.status !== 'PENDING_PAYMENT') {
      throw new ApiError(409, 'BOOKING_NOT_PAYABLE', 'Bu rezervasyon için ödeme yapılamaz.');
    }
    // At most one non-failed payment per booking (one_nonfailed_payment_per_booking).
    const existing = await tx.payment.findFirst({ where: { bookingId, status: { not: 'FAILED' } } });
    if (existing) {
      if (existing.status !== 'PENDING' && existing.status !== 'CREATED') {
        throw new ApiError(409, 'ALREADY_PAID', 'Bu rezervasyonun ödemesi zaten yapıldı.');
      }
      // The user left an earlier payment page: open a new page for the same attempt.
      return { payment: existing, created: false };
    }
    const payment = await tx.payment.create({
      data: {
        bookingId,
        payerId: passengerId,
        amountMinor: booking.priceMinor,
        idempotencyKey: randomUUID(),
        status: 'PENDING',
      },
    });
    return { payment, created: true };
  });

  // The provider call happens after commit: never hold row locks across the network.
  const result = await openPaymentPage(provider, payment, request);
  if (!result.ok) {
    // Nothing was collected for a new attempt, so it can be closed. A reused attempt
    // stays PENDING: an earlier payment page for it may still complete.
    if (created && !result.uncertain) {
      await prisma.payment.updateMany({
        where: { id: payment.id, status: 'PENDING' },
        data: { status: 'FAILED', failureCode: result.failureCode },
      });
    }
    throw new ApiError(502, 'PAYMENT_PROVIDER_ERROR', result.message);
  }
  await recordCheckoutToken(payment.id, result.token);
  return { paymentId: payment.id, paymentPageUrl: result.paymentPageUrl };
}

export type CallbackOutcome = {
  bookingId: string | null;
  paymentId: string | null;
  // A donor's askıda bilet payment. The donor must never be shown the booking (WBS-13.1).
  funded: boolean;
  status: 'success' | 'failed' | 'pending' | 'expired';
  code?: string;
};

// Handles iyzico's browser callback. The token is only a pointer: the result is
// always read from iyzico server-side and checked against the payment we created.
export async function handleCheckoutCallback(
  provider: PaymentProvider,
  paymentId: string,
  token: string | undefined,
): Promise<CallbackOutcome> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: {
      bookingId: true,
      amountMinor: true,
      checkoutTokens: true,
      booking: { select: { tripId: true, sponsorshipRequestId: true } },
    },
  });
  if (!payment) return { bookingId: null, paymentId: null, funded: false, status: 'failed', code: 'PAYMENT_NOT_FOUND' };
  const { bookingId } = payment;
  const { tripId, sponsorshipRequestId } = payment.booking;
  const funded = sponsorshipRequestId !== null;
  const outcome = (status: CallbackOutcome['status'], code?: string): CallbackOutcome =>
    ({ bookingId, paymentId, funded, status, ...(code ? { code } : {}) });
  if (!token) return outcome('failed', 'MISSING_TOKEN');

  // Verify the callback token was issued for this payment attempt before consulting the provider
  // or mutating state. Prevents unauthenticated callers from failing a victim's PENDING payment.
  if (
    payment.checkoutTokens.length > 0
    && !payment.checkoutTokens.some(stored => tokenEquals(stored, token))
  ) {
    console.warn('Payment callback rejected: unrecognized checkout token.', { paymentId });
    return outcome('failed', 'INVALID_TOKEN');
  }

  const result: CheckoutResult = await provider.getCheckoutResult(token);
  if (result.ok && (
    result.basketId !== bookingId
    || result.paidAmountMinor !== payment.amountMinor
  )) {
    // Not this payment's result (or a changed amount). Leave this payment untouched.
    console.error('Payment callback result does not match the payment attempt.', { paymentId });
    return outcome('failed', 'RESULT_MISMATCH');
  }

  return prisma.$transaction(async tx => {
    await lockTrip(tx, tripId);
    if (sponsorshipRequestId) {
      await tx.$queryRaw`SELECT id FROM sponsorship_requests WHERE id = ${sponsorshipRequestId}::uuid FOR UPDATE`;
    }
    const current = await lockPayment(tx, paymentId);
    const now = new Date();

    if (current.status === 'HELD' || current.status === 'RELEASED' || current.status === 'REFUNDED') {
      // Duplicate or late callback: already processed, change nothing.
      const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { status: true } });
      return outcome(booking.status === 'CONFIRMED' || booking.status === 'COMPLETED' ? 'success' : 'expired');
    }

    if (!result.ok) {
      if (result.uncertain) return outcome('pending', result.failureCode);
      // If a newer checkout tab was opened for this payment, ignore a decline from the older tab
      // so the active tab can still complete without losing the seat or askıda bilet hold.
      const latestToken = current.checkoutTokens[current.checkoutTokens.length - 1];
      if (latestToken && !tokenEquals(latestToken, token)) {
        return outcome('pending', 'SUPERSEDED_CHECKOUT');
      }
      if (current.status === 'PENDING' || current.status === 'CREATED') {
        await tx.payment.update({ where: { id: paymentId }, data: { status: 'FAILED', failureCode: result.failureCode } });
      }
      // A declined donor payment gives the request back to the pool at once (UC-12 E1).
      // An ordinary booking keeps its hold, so the passenger can try again.
      if (funded) await releaseFundingHold(tx, tripId, bookingId, now);
      return outcome('failed', result.failureCode);
    }

    if (current.status === 'FAILED') {
      // Only recover into HELD if no newer non-failed payment took over this booking.
      const otherActive = await tx.payment.findFirst({
        where: { bookingId, id: { not: paymentId }, status: { not: 'FAILED' } },
        select: { id: true },
      });
      if (otherActive) {
        console.error('Successful payment result for a FAILED payment attempt.', { paymentId });
        return outcome('failed', 'PAYMENT_ALREADY_FAILED');
      }
    }

    await tx.payment.update({
      where: { id: paymentId },
      data: {
        status: 'HELD',
        heldAt: now,
        failureCode: null,
        providerPaymentId: result.providerPaymentId,
        providerTransactionId: result.providerTransactionId,
      },
    });
    await recordLedgerEvent(tx, paymentId, 'PAYMENT', current.amountMinor);
    await recordLedgerEvent(tx, paymentId, 'HOLD', current.amountMinor);

    // Also gives a funded request back to the pool if its hold ran out (WBS-13.1).
    await expireStaleReservations(tx, tripId, now);
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      select: {
        status: true,
        passengerId: true,
        trip: {
          select: {
            id: true,
            driverId: true,
            originCity: { select: { name: true } },
            destinationCity: { select: { name: true } },
          },
        },
      },
    });
    if (booking.status !== 'PENDING_PAYMENT') {
      // Paid after the reservation expired or was cancelled: the seat is not confirmed.
      // The HELD payment is now owed back: the callback route refunds it after this
      // commit, and the refund sweep retries it if that fails (WBS-11.1).
      if (funded) {
        // Only the donor paid, so only the donor is told, without the route (NFR-07).
        await notifyDonationLateExpired(tx, { donorId: current.payerId });
      } else {
        await notifyPaymentLateExpired(tx, {
          paymentId,
          bookingId,
          passengerId: booking.passengerId,
          originCityName: booking.trip.originCity.name,
          destinationCityName: booking.trip.destinationCity.name,
        });
      }
      return outcome('expired');
    }
    await tx.booking.update({ where: { id: bookingId }, data: { status: 'CONFIRMED' } });
    await notifyPaymentHeld(tx, {
      paymentId,
      bookingId,
      tripId: booking.trip.id,
      passengerId: booking.passengerId,
      driverId: booking.trip.driverId,
      originCityName: booking.trip.originCity.name,
      destinationCityName: booking.trip.destinationCity.name,
      isFundedSeat: funded,
    });
    if (sponsorshipRequestId) {
      // OPEN → FUNDING → FUNDED (WBS-13.1). A live booking means the request is FUNDING.
      await tx.sponsorshipRequest.updateMany({
        where: { id: sponsorshipRequestId, status: 'FUNDING' },
        data: { status: 'FUNDED' },
      });
      await notifyAskidaBiletFunded(tx, {
        passengerId: booking.passengerId,
        donorId: current.payerId !== booking.passengerId ? current.payerId : null,
      });
    }
    return outcome('success');
  });
}
