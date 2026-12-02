import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';
import { FakePaymentProvider } from '../src/payments';
import { findLedgerMismatches, recordLedgerEvent } from '../src/payments/ledger';
import { lockPayment, markRefunded, refundOwedPayment, retryOwedRefunds } from '../src/payments/refunds';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || process.env.DATABASE_URL !== databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Run npm test to prepare the isolated test database automatically.');
}

// Refunds (WBS-11.1). Payment and ledger rows are never deleted (the ledger is
// append-only), so this file leaves its rows in the _test database under a unique prefix.
const HOUR = 60 * 60 * 1000;
const prefix = `refund-test-${randomUUID()}`;
const provider = new FakePaymentProvider();
const api = request(createApp(undefined, provider));
const paymentIds: string[] = [];
const FAILURE = { ok: false, failureCode: 'IYZICO_REFUND_X', message: 'İade bankanız tarafından reddedildi.', uncertain: false } as const;

beforeAll(() => {
  process.env.JWT_SECRET = 'integration-test-secret-only-at-least-32-characters';
  delete process.env.FRONTEND_ORIGIN;
});

afterEach(() => {
  provider.failRefund(null);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createUser() {
  const user = await prisma.user.create({
    data: {
      email: `${prefix}-${randomUUID()}@itu.edu.tr`,
      passwordHash: 'not-a-real-hash',
      displayName: 'Test Öğrenci',
      emailVerifiedAt: new Date(),
    },
  });
  return { id: user.id, token: issueAccessToken(user.id) };
}

async function createTrip(seatCapacity = 1) {
  const driver = await createUser();
  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: new Date(Date.now() + 24 * HOUR),
      seatCapacity,
      priceMinor: 40000n,
    },
  });
  return { driver, tripId: trip.id };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function book(tripId: string) {
  const passenger = await createUser();
  const response = await api.post('/api/bookings').set(auth(passenger.token)).send({ tripId }).expect(201);
  return { passenger, bookingId: response.body.booking.id as string };
}

// Books and pays through the fake provider: a CONFIRMED booking with a HELD payment.
async function paidBooking(tripId: string) {
  const { passenger, bookingId } = await book(tripId);
  const started = await api.post('/api/payments/checkout').set(auth(passenger.token)).send({ bookingId }).expect(201);
  const paymentId = started.body.paymentId as string;
  paymentIds.push(paymentId);
  const token = provider.tokenFor(paymentId);
  await api.post(`/api/payments/callback/${paymentId}`).type('form').send({ token }).expect(303);
  expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('HELD');
  return { passenger, bookingId, paymentId };
}

const cancelBooking = (token: string, bookingId: string) =>
  api.post(`/api/bookings/${bookingId}/cancel`).set(auth(token));

const ledgerTypes = async (paymentId: string) =>
  (await prisma.paymentLedgerEntry.findMany({ where: { paymentId }, orderBy: { eventType: 'asc' } }))
    .map(entry => entry.eventType);

const statusOf = async (paymentId: string) =>
  (await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status;

async function refundNotices(userId: string) {
  const notes = await prisma.notification.findMany({ where: { recipientId: userId, kind: 'PAYMENT' } });
  return notes.filter(note => JSON.stringify(note.payload).includes('REFUNDED'));
}

test('cancelling a paid booking refunds the held payment', async () => {
  const { tripId } = await createTrip();
  const { passenger, bookingId, paymentId } = await paidBooking(tripId);

  const response = await cancelBooking(passenger.token, bookingId).expect(200);
  expect(response.body.booking).toMatchObject({ id: bookingId, status: 'CANCELLED', paymentStatus: 'REFUNDED' });

  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  expect(payment).toMatchObject({ status: 'REFUNDED' });
  expect(payment.refundedAt).not.toBeNull();
  expect(payment.providerRefundId).toMatch(/^fake-refund-/);
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'REFUND']);
  expect(await refundNotices(passenger.id)).toHaveLength(1);

  // The seat is free again.
  await book(tripId);
});

test('a failed refund returns a clear error and leaves the booking and payment as they were', async () => {
  const { tripId } = await createTrip();
  const { passenger, bookingId, paymentId } = await paidBooking(tripId);

  provider.failRefund(FAILURE);
  const response = await cancelBooking(passenger.token, bookingId).expect(502);
  expect(response.body.error.code).toBe('REFUND_FAILED');
  expect(response.body.error.message).toContain('İade yapılamadı');
  expect(response.body.error.message).toContain(FAILURE.message);

  expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).status).toBe('CONFIRMED');
  expect(await statusOf(paymentId)).toBe('HELD');
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD']);
  expect(await refundNotices(passenger.id)).toHaveLength(0);

  // Once the provider works again, the same cancel succeeds.
  provider.failRefund(null);
  await cancelBooking(passenger.token, bookingId).expect(200);
  expect(await statusOf(paymentId)).toBe('REFUNDED');
});

test('cancelling an unpaid reservation does not call the provider', async () => {
  const { tripId } = await createTrip();
  const { passenger, bookingId } = await book(tripId);
  const before = provider.refundCalls;
  const response = await cancelBooking(passenger.token, bookingId).expect(200);
  expect(response.body.booking.status).toBe('CANCELLED');
  expect(provider.refundCalls).toBe(before);
});

test('cancelling a trip refunds every held payment on it', async () => {
  const { driver, tripId } = await createTrip(2);
  const first = await paidBooking(tripId);
  const second = await paidBooking(tripId);

  await api.post(`/api/trips/${tripId}/cancel`).set(auth(driver.token)).expect(200);

  for (const { bookingId, paymentId, passenger } of [first, second]) {
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).status).toBe('CANCELLED');
    expect(await statusOf(paymentId)).toBe('REFUNDED');
    expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'REFUND']);
    expect(await refundNotices(passenger.id)).toHaveLength(1);
  }
});

test('a trip is cancelled even when refunds fail, and the retry sweep refunds them later', async () => {
  const { driver, tripId } = await createTrip(2);
  const first = await paidBooking(tripId);
  const second = await paidBooking(tripId);

  provider.failRefund(FAILURE);
  const response = await api.post(`/api/trips/${tripId}/cancel`).set(auth(driver.token)).expect(200);
  expect(response.body.trip.status).toBe('CANCELLED');
  expect(await statusOf(first.paymentId)).toBe('HELD');
  expect(await statusOf(second.paymentId)).toBe('HELD');

  // Still failing: the sweep changes nothing.
  expect(await retryOwedRefunds(provider, { tripIds: [tripId] })).toEqual({ refunded: 0, failed: 2 });
  expect(await ledgerTypes(first.paymentId)).toEqual(['PAYMENT', 'HOLD']);

  provider.failRefund(null);
  expect(await retryOwedRefunds(provider, { tripIds: [tripId] })).toEqual({ refunded: 2, failed: 0 });
  expect(await statusOf(first.paymentId)).toBe('REFUNDED');
  expect(await statusOf(second.paymentId)).toBe('REFUNDED');

  // A second sweep finds nothing owed and writes nothing twice.
  expect(await retryOwedRefunds(provider, { tripIds: [tripId] })).toEqual({ refunded: 0, failed: 0 });
  expect(await ledgerTypes(first.paymentId)).toEqual(['PAYMENT', 'HOLD', 'REFUND']);
  expect(await refundNotices(first.passenger.id)).toHaveLength(1);
});

test('a payment that arrives after the reservation expired is refunded', async () => {
  const { tripId } = await createTrip();
  const { passenger, bookingId } = await book(tripId);
  const started = await api.post('/api/payments/checkout').set(auth(passenger.token)).send({ bookingId }).expect(201);
  const paymentId = started.body.paymentId as string;
  paymentIds.push(paymentId);
  await prisma.booking.update({
    where: { id: bookingId },
    data: { createdAt: new Date(Date.now() - 2 * HOUR), reservationExpiresAt: new Date(Date.now() - HOUR) },
  });

  const redirect = await api.post(`/api/payments/callback/${paymentId}`).type('form')
    .send({ token: provider.tokenFor(paymentId) }).expect(303);
  expect(new URL(redirect.headers.location).searchParams.get('status')).toBe('expired');
  expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).status).toBe('EXPIRED');
  expect(await statusOf(paymentId)).toBe('REFUNDED');
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'REFUND']);
});

test('a payment that is not owed is left alone', async () => {
  const { tripId } = await createTrip();
  const { paymentId } = await paidBooking(tripId);
  // CONFIRMED booking: the money is still held for the ride.
  expect(await refundOwedPayment(provider, paymentId)).toBe('not_owed');
  expect(await statusOf(paymentId)).toBe('HELD');
});

test('only a HELD payment can be marked refunded', async () => {
  const { tripId } = await createTrip();
  const { passenger, bookingId, paymentId } = await paidBooking(tripId);
  await cancelBooking(passenger.token, bookingId).expect(200);

  const marked = await prisma.$transaction(async tx => {
    const payment = await lockPayment(tx, paymentId);
    return markRefunded(tx, payment, 'second-refund', new Date());
  });
  expect(marked).toBe(false);
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  expect(payment.providerRefundId).toMatch(/^fake-refund-/);
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'REFUND']);
});

test('a funded seat is refunded to the donor without telling the recipient', async () => {
  const { tripId } = await createTrip();
  const recipient = await createUser();
  const donor = await createUser();
  const now = new Date();
  const request = await prisma.sponsorshipRequest.create({
    data: { tripId, recipientId: recipient.id, amountMinor: 40000n, status: 'FUNDED', expiresAt: new Date(now.getTime() + 24 * HOUR) },
  });
  const booking = await prisma.booking.create({
    data: {
      tripId,
      passengerId: recipient.id,
      sponsorshipRequestId: request.id,
      priceMinor: 40000n,
      status: 'CONFIRMED',
      reservationExpiresAt: new Date(now.getTime() + HOUR),
    },
  });
  const payment = await prisma.$transaction(async tx => {
    const created = await tx.payment.create({
      data: {
        bookingId: booking.id,
        payerId: donor.id,
        amountMinor: 40000n,
        idempotencyKey: randomUUID(),
        status: 'HELD',
        heldAt: now,
        providerPaymentId: `fake-pay-${randomUUID()}`,
        providerTransactionId: `fake-tx-${randomUUID()}`,
      },
    });
    await recordLedgerEvent(tx, created.id, 'PAYMENT', 40000n);
    await recordLedgerEvent(tx, created.id, 'HOLD', 40000n);
    return created;
  });
  paymentIds.push(payment.id);

  await cancelBooking(recipient.token, booking.id).expect(200);
  expect(await statusOf(payment.id)).toBe('REFUNDED');
  expect(await refundNotices(recipient.id)).toHaveLength(0);
  expect(await refundNotices(donor.id)).toHaveLength(0);
});

test('every payment made in this file matches the ledger', async () => {
  expect(paymentIds.length).toBeGreaterThan(8);
  expect(await findLedgerMismatches(paymentIds)).toEqual([]);
});
