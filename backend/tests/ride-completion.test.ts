import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { AUTO_COMPLETE_HOURS, autoCompleteOverdueRides } from '../src/completion/service';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || process.env.DATABASE_URL !== databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Run npm test to prepare the isolated test database automatically.');
}

const HOUR = 60 * 60 * 1000;
const prefix = `completion-test-${randomUUID()}`;
const api = request(createApp());

beforeAll(() => {
  process.env.JWT_SECRET = 'integration-test-secret-only-at-least-32-characters';
});

afterAll(async () => {
  try {
    const users = { email: { startsWith: prefix } };
    await prisma.notification.deleteMany({ where: { recipient: users } });
    await prisma.booking.deleteMany({ where: { trip: { driver: users } } });
    await prisma.sponsorshipRequest.deleteMany({ where: { trip: { driver: users } } });
    await prisma.trip.deleteMany({ where: { driver: users } });
    await prisma.user.deleteMany({ where: users });
  } finally {
    await prisma.$disconnect();
  }
});

async function createUser(displayName = 'Test Öğrenci') {
  const user = await prisma.user.create({
    data: {
      email: `${prefix}-${randomUUID()}@itu.edu.tr`,
      passwordHash: 'not-a-real-hash',
      displayName,
      emailVerifiedAt: new Date(),
    },
  });
  return { id: user.id, token: issueAccessToken(user.id) };
}

async function createTripRecord(options: {
  departureOffsetHours: number;
  seatCapacity?: number;
  status?: 'PUBLISHED' | 'CANCELLED' | 'COMPLETED';
  driverCompletedAt?: Date | null;
}) {
  const driver = await createUser('Test Sürücü');
  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: new Date(Date.now() + options.departureOffsetHours * HOUR),
      seatCapacity: options.seatCapacity ?? 3,
      priceMinor: 40000n,
      status: options.status ?? 'PUBLISHED',
      driverCompletedAt: options.driverCompletedAt ?? null,
    },
  });
  return { id: trip.id, driver };
}

async function createBookingRecord(
  tripId: string,
  passengerId: string,
  options: { status?: 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED'; sponsorshipRequestId?: string | null } = {},
) {
  const createdAt = new Date(Date.now() - 2 * HOUR);
  return prisma.booking.create({
    data: {
      tripId,
      passengerId,
      sponsorshipRequestId: options.sponsorshipRequestId ?? null,
      priceMinor: 40000n,
      status: options.status ?? 'CONFIRMED',
      createdAt,
      reservationExpiresAt: new Date(createdAt.getTime() + 15 * 60 * 1000),
    },
  });
}

const completeTripReq = (token: string, tripId: string) =>
  api.post(`/api/trips/${tripId}/complete`).set('Authorization', `Bearer ${token}`);
const completeBookingReq = (token: string, bookingId: string) =>
  api.post(`/api/bookings/${bookingId}/complete`).set('Authorization', `Bearer ${token}`);

test('completion endpoints require login and valid UUIDs', async () => {
  await api.post(`/api/trips/${randomUUID()}/complete`).expect(401);
  await api.post(`/api/bookings/${randomUUID()}/complete`).expect(401);

  const user = await createUser();
  expect((await completeTripReq(user.token, 'not-a-uuid').expect(400)).body.error.code).toBe('VALIDATION_ERROR');
  expect((await completeBookingReq(user.token, 'not-a-uuid').expect(400)).body.error.code).toBe('VALIDATION_ERROR');
});

test('rejects completion before departure, by unauthorized users, or on cancelled/unpaid records', async () => {
  const futureTrip = await createTripRecord({ departureOffsetHours: 10 });
  const passenger = await createUser('Yolcu');
  const other = await createUser('Başkası');
  const confirmedFuture = await createBookingRecord(futureTrip.id, passenger.id, { status: 'CONFIRMED' });

  expect((await completeTripReq(other.token, futureTrip.id).expect(403)).body.error.code).toBe('FORBIDDEN');
  expect((await completeBookingReq(other.token, confirmedFuture.id).expect(404)).body.error.code).toBe('BOOKING_NOT_FOUND');

  expect((await completeTripReq(futureTrip.driver.token, futureTrip.id).expect(409)).body.error.code).toBe('RIDE_NOT_STARTED');
  expect((await completeBookingReq(passenger.token, confirmedFuture.id).expect(409)).body.error.code).toBe('RIDE_NOT_STARTED');

  const pastTrip = await createTripRecord({ departureOffsetHours: -2 });
  const pendingBooking = await createBookingRecord(pastTrip.id, passenger.id, { status: 'PENDING_PAYMENT' });
  expect((await completeBookingReq(passenger.token, pendingBooking.id).expect(409)).body.error.code).toBe('BOOKING_NOT_COMPLETABLE');

  const cancelledTrip = await createTripRecord({ departureOffsetHours: -2, status: 'CANCELLED' });
  const cancelledBooking = await createBookingRecord(cancelledTrip.id, passenger.id, { status: 'CANCELLED' });
  expect((await completeTripReq(cancelledTrip.driver.token, cancelledTrip.id).expect(409)).body.error.code).toBe('TRIP_NOT_COMPLETABLE');
  expect((await completeBookingReq(passenger.token, cancelledBooking.id).expect(409)).body.error.code).toBe('BOOKING_NOT_COMPLETABLE');
});

test('completes each booking only when both driver and that passenger confirm, and hides funded passengers', async () => {
  const trip = await createTripRecord({ departureOffsetHours: -3, seatCapacity: 4 });
  const p1 = await createUser('Birinci Yolcu');
  const p2 = await createUser('İkinci Yolcu');
  const recipient = await createUser('Anonim Askıda Yolcu');

  const requestRow = await prisma.sponsorshipRequest.create({
    data: {
      tripId: trip.id,
      recipientId: recipient.id,
      amountMinor: 40000n,
      status: 'FUNDED',
      expiresAt: new Date(Date.now() + HOUR),
    },
  });

  const b1 = await createBookingRecord(trip.id, p1.id, { status: 'CONFIRMED' });
  const b2 = await createBookingRecord(trip.id, p2.id, { status: 'CONFIRMED' });
  const bFunded = await createBookingRecord(trip.id, recipient.id, {
    status: 'CONFIRMED',
    sponsorshipRequestId: requestRow.id,
  });

  // Passenger 1 confirms first: booking stays CONFIRMED while awaiting driver.
  const p1First = await completeBookingReq(p1.token, b1.id).expect(200);
  expect(p1First.body.booking.status).toBe('CONFIRMED');
  expect(p1First.body.booking.passengerCompletedAt).toBeTruthy();
  expect(p1First.body.booking.completedAt).toBeNull();

  // Driver confirms: b1 completes immediately, while b2 and funded booking still await passenger confirmation.
  const driverConfirm = await completeTripReq(trip.driver.token, trip.id).expect(200);
  expect(driverConfirm.body.completedBookingCount).toBe(1);
  expect(driverConfirm.body.trip.driverCompletedAt).toBeTruthy();
  expect(driverConfirm.body.trip.status).toBe('PUBLISHED');
  // Driver response never leaks passenger or funded recipient identities.
  expect(JSON.stringify(driverConfirm.body)).not.toContain(p1.id);
  expect(JSON.stringify(driverConfirm.body)).not.toContain(recipient.id);
  expect(JSON.stringify(driverConfirm.body)).not.toContain('Anonim Askıda Yolcu');

  const b1AfterDriver = await prisma.booking.findUniqueOrThrow({ where: { id: b1.id } });
  expect(b1AfterDriver.status).toBe('COMPLETED');
  expect(b1AfterDriver.completedAt).toBeTruthy();

  // Idempotent repeat calls keep original timestamps.
  const driverRepeat = await completeTripReq(trip.driver.token, trip.id).expect(200);
  expect(driverRepeat.body.completedBookingCount).toBe(0);
  expect(driverRepeat.body.trip.driverCompletedAt).toBe(driverConfirm.body.trip.driverCompletedAt);

  const p1Repeat = await completeBookingReq(p1.token, b1.id).expect(200);
  expect(p1Repeat.body.booking.status).toBe('COMPLETED');
  expect(p1Repeat.body.booking.completedAt).toBe(b1AfterDriver.completedAt?.toISOString());

  // Passenger 2 confirms after driver: b2 becomes COMPLETED, trip remains PUBLISHED until funded booking confirms.
  const p2Confirm = await completeBookingReq(p2.token, b2.id).expect(200);
  expect(p2Confirm.body.booking.status).toBe('COMPLETED');
  expect(p2Confirm.body.booking.completedAt).toBeTruthy();
  expect(p2Confirm.body.booking.trip.driverCompletedAt).toBeTruthy();
  expect((await prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).status).toBe('PUBLISHED');

  // Funded recipient confirms last: funded booking completes and the trip transitions to COMPLETED.
  const fundedConfirm = await completeBookingReq(recipient.token, bFunded.id).expect(200);
  expect(fundedConfirm.body.booking.status).toBe('COMPLETED');
  expect((await prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).status).toBe('COMPLETED');
});

test('autoCompleteOverdueRides finishes only rides at least 48 hours past departure', async () => {
  const recentTrip = await createTripRecord({ departureOffsetHours: -(AUTO_COMPLETE_HOURS - 2) });
  const recentPassenger = await createUser('Yeni Yolcu');
  const recentBooking = await createBookingRecord(recentTrip.id, recentPassenger.id, { status: 'CONFIRMED' });

  const overdueTrip = await createTripRecord({ departureOffsetHours: -(AUTO_COMPLETE_HOURS + 1) });
  const overduePassenger = await createUser('Eski Yolcu');
  const overdueBooking = await createBookingRecord(overdueTrip.id, overduePassenger.id, { status: 'CONFIRMED' });

  const expiredUnpaidPassenger = await createUser('Ödemeyen Yolcu');
  await createBookingRecord(overdueTrip.id, expiredUnpaidPassenger.id, { status: 'PENDING_PAYMENT' });

  const summary = await autoCompleteOverdueRides();
  expect(summary.completedBookingIds).toContain(overdueBooking.id);
  expect(summary.completedBookingIds).not.toContain(recentBooking.id);
  expect(summary.completedTripIds).toContain(overdueTrip.id);
  expect(summary.completedTripIds).not.toContain(recentTrip.id);

  const overdueTripRow = await prisma.trip.findUniqueOrThrow({ where: { id: overdueTrip.id } });
  expect(overdueTripRow.status).toBe('COMPLETED');
  expect(overdueTripRow.driverCompletedAt).toBeTruthy();

  const overdueBookingRow = await prisma.booking.findUniqueOrThrow({ where: { id: overdueBooking.id } });
  expect(overdueBookingRow.status).toBe('COMPLETED');
  expect(overdueBookingRow.passengerCompletedAt).toBeTruthy();
  expect(overdueBookingRow.completedAt).toBeTruthy();

  const recentBookingRow = await prisma.booking.findUniqueOrThrow({ where: { id: recentBooking.id } });
  expect(recentBookingRow.status).toBe('CONFIRMED');
  expect((await prisma.trip.findUniqueOrThrow({ where: { id: recentTrip.id } })).status).toBe('PUBLISHED');
});
