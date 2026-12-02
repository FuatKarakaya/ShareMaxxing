import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { autoCompleteOverdueRides } from '../src/completion/service';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';
import { FakePaymentProvider } from '../src/payments';
import { findLedgerMismatches } from '../src/payments/ledger';
import { lockPayment, markRefunded, refundOwedPayment, retryOwedRefunds } from '../src/payments/refunds';
import { releaseCompletedPayments } from '../src/payments/release';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || process.env.DATABASE_URL !== databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Run npm test to prepare the isolated test database automatically.');
}

// Release to the driver (WBS-10.2). Payment and ledger rows are never deleted (the
// ledger is append-only), so this file leaves its rows in the _test database under a unique prefix.
const HOUR = 60 * 60 * 1000;
const prefix = `release-test-${randomUUID()}`;
const provider = new FakePaymentProvider();
const api = request(createApp(undefined, provider));
const paymentIds: string[] = [];

beforeAll(() => {
  process.env.JWT_SECRET = 'integration-test-secret-only-at-least-32-characters';
  delete process.env.FRONTEND_ORIGIN;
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

async function createTrip(seatCapacity = 2) {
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

// Books and pays through the fake provider: a CONFIRMED booking with a HELD payment.
async function paidBooking(tripId: string) {
  const passenger = await createUser();
  const booked = await api.post('/api/bookings').set(auth(passenger.token)).send({ tripId }).expect(201);
  const bookingId = booked.body.booking.id as string;
  const started = await api.post('/api/payments/checkout').set(auth(passenger.token)).send({ bookingId }).expect(201);
  const paymentId = started.body.paymentId as string;
  paymentIds.push(paymentId);
  const token = provider.tokenFor(paymentId);
  await api.post(`/api/payments/callback/${paymentId}`).type('form').send({ token }).expect(303);
  expect(await statusOf(paymentId)).toBe('HELD');
  return { passenger, bookingId, paymentId };
}

// Moves the departure into the past, so the ride can be marked as ended.
const depart = (tripId: string, hoursAgo = 1) =>
  prisma.trip.update({ where: { id: tripId }, data: { departureAt: new Date(Date.now() - hoursAgo * HOUR) } });

const driverComplete = (token: string, tripId: string) =>
  api.post(`/api/trips/${tripId}/complete`).set(auth(token));
const passengerComplete = (token: string, bookingId: string) =>
  api.post(`/api/bookings/${bookingId}/complete`).set(auth(token));

const statusOf = async (paymentId: string) =>
  (await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status;

const ledgerTypes = async (paymentId: string) =>
  (await prisma.paymentLedgerEntry.findMany({ where: { paymentId }, orderBy: { eventType: 'asc' } }))
    .map(entry => entry.eventType);

async function releaseNotices(userId: string) {
  const notes = await prisma.notification.findMany({ where: { recipientId: userId, kind: 'PAYMENT' } });
  return notes.filter(note => JSON.stringify(note.payload).includes('RELEASED'));
}

test('ending the ride releases the held payment once and tells the driver', async () => {
  const { driver, tripId } = await createTrip();
  const { passenger, bookingId, paymentId } = await paidBooking(tripId);
  await depart(tripId);

  await passengerComplete(passenger.token, bookingId).expect(200);
  expect(await statusOf(paymentId)).toBe('HELD');

  const response = await driverComplete(driver.token, tripId).expect(200);
  expect(response.body.completedBookingCount).toBe(1);

  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  expect(payment.status).toBe('RELEASED');
  expect(payment.releasedAt).not.toBeNull();
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'RELEASE']);

  const notes = await releaseNotices(driver.id);
  expect(notes).toHaveLength(1);
  expect(JSON.stringify(notes[0].payload)).toContain('ödeme hesabınıza aktarıldı');
  expect(JSON.stringify(notes[0].payload)).not.toContain(passenger.id);
  expect(await releaseNotices(passenger.id)).toHaveLength(0);

  // Ending it again changes nothing.
  await driverComplete(driver.token, tripId).expect(200);
  await passengerComplete(passenger.token, bookingId).expect(200);
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'RELEASE']);
  expect(await releaseNotices(driver.id)).toHaveLength(1);
});

test('when the driver confirms first, the passenger confirmation releases the payment', async () => {
  const { driver, tripId } = await createTrip();
  const { passenger, bookingId, paymentId } = await paidBooking(tripId);
  await depart(tripId);

  await driverComplete(driver.token, tripId).expect(200);
  expect(await statusOf(paymentId)).toBe('HELD');

  const response = await passengerComplete(passenger.token, bookingId).expect(200);
  expect(response.body.booking).toMatchObject({ id: bookingId, status: 'COMPLETED', paymentStatus: 'RELEASED' });
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'RELEASE']);
});

test('only the bookings that have ended are released', async () => {
  const { driver, tripId } = await createTrip(2);
  const first = await paidBooking(tripId);
  const second = await paidBooking(tripId);
  await depart(tripId);

  await passengerComplete(first.passenger.token, first.bookingId).expect(200);
  await driverComplete(driver.token, tripId).expect(200);
  expect(await statusOf(first.paymentId)).toBe('RELEASED');
  expect(await statusOf(second.paymentId)).toBe('HELD');

  await passengerComplete(second.passenger.token, second.bookingId).expect(200);
  expect(await statusOf(second.paymentId)).toBe('RELEASED');
  expect(await releaseNotices(driver.id)).toHaveLength(2);
});

test('the 48-hour auto completion releases the held payment', async () => {
  const { tripId } = await createTrip();
  const { paymentId } = await paidBooking(tripId);
  await depart(tripId, 49);

  const summary = await autoCompleteOverdueRides();
  expect(summary.completedTripIds).toContain(tripId);
  expect(summary.releasedPaymentIds).toContain(paymentId);
  expect(await statusOf(paymentId)).toBe('RELEASED');
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'RELEASE']);
});

test('a released payment cannot be refunded', async () => {
  const { driver, tripId } = await createTrip();
  const { passenger, bookingId, paymentId } = await paidBooking(tripId);
  await depart(tripId);
  await passengerComplete(passenger.token, bookingId).expect(200);
  await driverComplete(driver.token, tripId).expect(200);
  expect(await statusOf(paymentId)).toBe('RELEASED');

  const callsBefore = provider.refundCalls;
  expect(await refundOwedPayment(provider, paymentId)).toBe('not_owed');
  expect(await retryOwedRefunds(provider, { tripIds: [tripId] })).toEqual({ refunded: 0, failed: 0 });
  expect(provider.refundCalls).toBe(callsBefore);

  const refused = await prisma.$transaction(async tx => markRefunded(tx, await lockPayment(tx, paymentId), 'fake-refund-x', new Date()));
  expect(refused).toBe(false);

  await api.post(`/api/bookings/${bookingId}/cancel`).set(auth(passenger.token)).expect(409);

  // The database refuses a REFUND after a RELEASE (one_terminal_ledger_event).
  await expect(prisma.paymentLedgerEntry.create({ data: { paymentId, eventType: 'REFUND', amountMinor: 40000n } }))
    .rejects.toThrow();

  expect(await statusOf(paymentId)).toBe('RELEASED');
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'RELEASE']);
});

test('the catch-up releases payments on bookings that were already completed', async () => {
  const { driver, tripId } = await createTrip();
  const { bookingId, paymentId } = await paidBooking(tripId);
  await depart(tripId);
  // As if the booking was completed before release existed.
  const now = new Date();
  await prisma.booking.update({
    where: { id: bookingId },
    data: { status: 'COMPLETED', passengerCompletedAt: now, completedAt: now },
  });
  expect(await statusOf(paymentId)).toBe('HELD');

  expect(await releaseCompletedPayments({ tripIds: [tripId] })).toEqual({ released: 1, failed: 0 });
  expect(await statusOf(paymentId)).toBe('RELEASED');
  expect(await ledgerTypes(paymentId)).toEqual(['PAYMENT', 'HOLD', 'RELEASE']);
  expect(await releaseNotices(driver.id)).toHaveLength(1);

  expect(await releaseCompletedPayments({ tripIds: [tripId] })).toEqual({ released: 0, failed: 0 });
});

test('the ledger balances for every payment in this file', async () => {
  expect(paymentIds.length).toBeGreaterThan(0);
  expect(await findLedgerMismatches(paymentIds)).toEqual([]);
});
