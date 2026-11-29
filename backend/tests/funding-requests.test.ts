import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || process.env.DATABASE_URL !== databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Run npm test to prepare the isolated test database automatically.');
}

const HOUR = 3_600_000;
const prefix = `funding-test-${randomUUID()}`;
const api = request(createApp());
type Account = { id: string; token: string; email: string; displayName: string };

beforeAll(() => {
  process.env.JWT_SECRET = 'integration-test-secret-only-at-least-32-characters';
});

afterAll(async () => {
  try {
    const users = { email: { startsWith: prefix } };
    await prisma.notification.deleteMany({ where: { recipient: users } });
    await prisma.waitlistEntry.deleteMany({ where: { user: users } });
    await prisma.booking.deleteMany({ where: { trip: { driver: users } } });
    await prisma.sponsorshipRequest.deleteMany({ where: { trip: { driver: users } } });
    await prisma.trip.deleteMany({ where: { driver: users } });
    await prisma.user.deleteMany({ where: users });
  } finally {
    await prisma.$disconnect();
  }
});

async function createUser(): Promise<Account> {
  const email = `${prefix}-${randomUUID()}@itu.edu.tr`;
  const displayName = `Gizli Öğrenci ${randomUUID().slice(0, 8)}`;
  const user = await prisma.user.create({
    data: { email, passwordHash: 'unused', displayName, emailVerifiedAt: new Date() },
  });
  return { id: user.id, token: issueAccessToken(user.id), email, displayName };
}

async function createTrip(seatCapacity = 2, departureInHours = 24) {
  const driver = await createUser();
  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 16,
      departureAt: new Date(Date.now() + departureInHours * HOUR),
      seatCapacity,
      priceMinor: 27500n,
    },
  });
  return { id: trip.id, departureAt: trip.departureAt, driver };
}

const as = (who: Account) => ({
  create: (tripId: unknown) => api.post('/api/funding-requests').auth(who.token, { type: 'bearer' }).send({ tripId }),
  cancel: (requestId: string) => api.post(`/api/funding-requests/${requestId}/cancel`).auth(who.token, { type: 'bearer' }),
  mine: () => api.get('/api/funding-requests/mine').auth(who.token, { type: 'bearer' }),
  pool: () => api.get('/api/funding-requests/pool').auth(who.token, { type: 'bearer' }),
  book: (tripId: string) => api.post('/api/bookings').auth(who.token, { type: 'bearer' }).send({ tripId }),
  cancelBooking: (bookingId: string) => api.post(`/api/bookings/${bookingId}/cancel`).auth(who.token, { type: 'bearer' }),
});

const inPool = async (viewer: Account, requestId: string) =>
  ((await as(viewer).pool().expect(200)).body.requests as { id: string }[]).some(item => item.id === requestId);

test('every route needs login', async () => {
  await api.post('/api/funding-requests').send({ tripId: randomUUID() }).expect(401);
  await api.get('/api/funding-requests/mine').expect(401);
  await api.get('/api/funding-requests/pool').expect(401);
  await api.post(`/api/funding-requests/${randomUUID()}/cancel`).expect(401);
});

test('a student creates a request for the seat price, expiring at departure, and cancels it', async () => {
  const trip = await createTrip();
  const student = await createUser();

  const created = (await as(student).create(trip.id).expect(201)).body.request;
  expect(created).toMatchObject({ status: 'OPEN', amountMinor: 27500, trip: { id: trip.id } });
  expect(new Date(created.expiresAt).getTime()).toBe(trip.departureAt.getTime());

  // The request holds no seat: another student can still book.
  const other = await createUser();
  await as(other).book(trip.id).expect(201);

  const cancelled = (await as(student).cancel(created.id).expect(200)).body.request;
  expect(cancelled.status).toBe('CANCELLED');
  expect((await as(student).cancel(created.id).expect(409)).body.error.code).toBe('FUNDING_REQUEST_NOT_CANCELLABLE');

  // After a cancel the student may ask again.
  await as(student).create(trip.id).expect(201);
});

test('bad input and trips that cannot take a request are refused', async () => {
  const student = await createUser();
  await as(student).create('not-a-uuid').expect(400);
  await as(student).create(randomUUID()).expect(404);

  const own = await createTrip();
  expect((await as(own.driver).create(own.id).expect(409)).body.error.code).toBe('OWN_TRIP');

  const cancelledTrip = await createTrip();
  await prisma.trip.update({ where: { id: cancelledTrip.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
  expect((await as(student).create(cancelledTrip.id).expect(409)).body.error.code).toBe('TRIP_NOT_REQUESTABLE');

  const full = await createTrip(1);
  await as(await createUser()).book(full.id).expect(201);
  expect((await as(student).create(full.id).expect(409)).body.error.code).toBe('TRIP_FULL');

  const booked = await createTrip();
  await as(student).book(booked.id).expect(201);
  expect((await as(student).create(booked.id).expect(409)).body.error.code).toBe('ALREADY_BOOKED');
});

test('a student has at most one live request at a time', async () => {
  const student = await createUser();
  const first = await createTrip();
  const second = await createTrip();
  const created = (await as(student).create(first.id).expect(201)).body.request;
  expect((await as(student).create(second.id).expect(409)).body.error.code).toBe('FUNDING_REQUEST_LIMIT');

  // Two parallel creates on different trips: only one wins.
  const racer = await createUser();
  const [a, b] = await Promise.all([as(racer).create(first.id), as(racer).create(second.id)]);
  expect([a.status, b.status].sort()).toEqual([201, 409]);

  await as(student).cancel(created.id).expect(200);
  await as(student).create(second.id).expect(201);
});

test('a student with an open request cannot book that trip', async () => {
  const trip = await createTrip();
  const student = await createUser();
  const created = (await as(student).create(trip.id).expect(201)).body.request;

  const refused = await as(student).book(trip.id).expect(409);
  expect(refused.body.error.code).toBe('FUNDING_REQUEST_OPEN');
  expect(refused.body.error.message).toMatch(/askıda bilet talebiniz var/);

  await as(student).cancel(created.id).expect(200);
  await as(student).book(trip.id).expect(201);
});

test("another student's request cannot be seen or cancelled", async () => {
  const trip = await createTrip();
  const owner = await createUser();
  const stranger = await createUser();
  const created = (await as(owner).create(trip.id).expect(201)).body.request;

  expect((await as(stranger).cancel(created.id).expect(404)).body.error.code).toBe('FUNDING_REQUEST_NOT_FOUND');
  expect((await as(stranger).mine().expect(200)).body.requests).toEqual([]);
  const own = (await as(owner).mine().expect(200)).body.requests;
  expect(own.map((item: { id: string }) => item.id)).toEqual([created.id]);
});

test('the pool shows only the ID, the amount and the request day (NFR-07)', async () => {
  const trip = await createTrip();
  const student = await createUser();
  const donor = await createUser();
  const created = (await as(student).create(trip.id).expect(201)).body.request;

  const response = await as(donor).pool().expect(200);
  expect(response.headers['cache-control']).toBe('no-store');
  const item = (response.body.requests as Record<string, unknown>[]).find(entry => entry.id === created.id);
  expect(item).toBeDefined();
  for (const entry of response.body.requests as Record<string, unknown>[]) {
    expect(Object.keys(entry).sort()).toEqual(['amountMinor', 'id', 'requestedOn']);
    expect(entry.requestedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }
  expect(item!.amountMinor).toBe(27500);

  const body = response.text;
  const stored = await prisma.sponsorshipRequest.findUniqueOrThrow({ where: { id: created.id } });
  for (const hidden of [
    trip.id,
    trip.driver.id,
    trip.driver.displayName,
    student.id,
    student.email,
    student.displayName,
    'İstanbul',
    'Bursa',
    trip.departureAt.toISOString(),
    stored.createdAt.toISOString(),
    'tripId',
    'recipient',
    'departure',
    'expiresAt',
    'createdAt',
  ]) {
    expect(body).not.toContain(hidden);
  }

  // The requester's own list never has donor or payment fields.
  const mine = (await as(student).mine().expect(200)).body.requests[0];
  expect(Object.keys(mine).sort()).toEqual(['amountMinor', 'createdAt', 'expiresAt', 'id', 'status', 'trip']);
  expect(Object.keys(mine.trip).sort()).toEqual(['departureAt', 'destinationCity', 'id', 'originCity']);
});

test('the pool leaves out own requests and requests on full trips', async () => {
  const trip = await createTrip(1);
  const student = await createUser();
  const donor = await createUser();
  const created = (await as(student).create(trip.id).expect(201)).body.request;

  expect(await inPool(donor, created.id)).toBe(true);
  expect(await inPool(student, created.id)).toBe(false);

  // The last seat is taken: the request is hidden, then comes back when the seat frees up.
  const passenger = await createUser();
  const bookingId = (await as(passenger).book(trip.id).expect(201)).body.booking.id;
  expect(await inPool(donor, created.id)).toBe(false);
  await as(passenger).cancelBooking(bookingId).expect(200);
  expect(await inPool(donor, created.id)).toBe(true);
});

test('an unpaid request expires on the trip date', async () => {
  const trip = await createTrip();
  const student = await createUser();
  const donor = await createUser();
  const created = (await as(student).create(trip.id).expect(201)).body.request;

  // As if the departure has passed (the check constraint needs expires_at > created_at).
  await prisma.sponsorshipRequest.update({
    where: { id: created.id },
    data: { createdAt: new Date(Date.now() - 3 * HOUR), expiresAt: new Date(Date.now() - HOUR) },
  });

  expect(await inPool(donor, created.id)).toBe(false);
  const mine = (await as(student).mine().expect(200)).body.requests;
  expect(mine[0]).toMatchObject({ id: created.id, status: 'EXPIRED' });
  expect((await as(student).cancel(created.id).expect(409)).body.error.code).toBe('FUNDING_REQUEST_NOT_CANCELLABLE');

  // An expired request no longer counts toward the one-at-a-time limit.
  await as(student).create((await createTrip()).id).expect(201);
});

test('cancelling the trip closes the request and tells the requester', async () => {
  const trip = await createTrip();
  const student = await createUser();
  const created = (await as(student).create(trip.id).expect(201)).body.request;

  await api.post(`/api/trips/${trip.id}/cancel`).auth(trip.driver.token, { type: 'bearer' }).expect(200);

  const mine = (await as(student).mine().expect(200)).body.requests;
  expect(mine[0]).toMatchObject({ id: created.id, status: 'CANCELLED' });
  const notes = await prisma.notification.findMany({ where: { recipientId: student.id } });
  expect(notes).toHaveLength(1);
  expect(notes[0].kind).toBe('CANCELLATION');
  expect(JSON.stringify(notes[0].payload)).toContain('Askıda bilet talebiniz kapatıldı');
  // The driver is not told who asked.
  const driverNotes = await prisma.notification.findMany({ where: { recipientId: trip.driver.id } });
  expect(JSON.stringify(driverNotes)).not.toContain(student.id);
});
