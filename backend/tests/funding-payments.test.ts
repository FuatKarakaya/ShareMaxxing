import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';
import { FakePaymentProvider } from '../src/payments';
import { findLedgerMismatches } from '../src/payments/ledger';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || process.env.DATABASE_URL !== databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Run npm test to prepare the isolated test database automatically.');
}

// Anonymous donor payment (WBS-13.1, docs/FundingRequests.md). Payment and ledger rows are never
// deleted (the ledger is append-only), so this file leaves its rows in the _test database under
// a unique prefix, like refunds.test.ts.
const HOUR = 60 * 60 * 1000;
const prefix = `donation-test-${randomUUID()}`;
const provider = new FakePaymentProvider();
const api = request(createApp(undefined, provider));
const paymentIds: string[] = [];
const FRONTEND = 'https://web.example.test';

type Account = { id: string; token: string; email: string; displayName: string };

beforeAll(() => {
  process.env.JWT_SECRET = 'integration-test-secret-only-at-least-32-characters';
  process.env.FRONTEND_ORIGIN = FRONTEND;
});

afterEach(() => {
  provider.failStart(null);
  provider.failRefund(null);
});

afterAll(async () => {
  delete process.env.FRONTEND_ORIGIN;
  await prisma.$disconnect();
});

async function createUser(): Promise<Account> {
  const email = `${prefix}-${randomUUID()}@itu.edu.tr`;
  const displayName = `Gizli Öğrenci ${randomUUID().slice(0, 8)}`;
  const user = await prisma.user.create({
    data: { email, passwordHash: 'unused', displayName, emailVerifiedAt: new Date() },
  });
  return { id: user.id, token: issueAccessToken(user.id), email, displayName };
}

const auth = (who: Account) => ({ Authorization: `Bearer ${who.token}` });

// A published trip and an OPEN request on it, created through the API.
async function openRequest(seatCapacity = 2) {
  const driver = await createUser();
  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 16,
      departureAt: new Date(Date.now() + 24 * HOUR),
      seatCapacity,
      priceMinor: 27500n,
    },
  });
  const recipient = await createUser();
  const created = await api.post('/api/funding-requests').set(auth(recipient)).send({ tripId: trip.id }).expect(201);
  return { driver, recipient, tripId: trip.id, requestId: created.body.request.id as string };
}

const fund = (who: Account, requestId: string) => api.post(`/api/funding-requests/${requestId}/fund`).set(auth(who));

async function startFunding(donor: Account, requestId: string) {
  const response = await fund(donor, requestId).expect(201);
  const paymentId = response.body.paymentId as string;
  paymentIds.push(paymentId);
  return { paymentId, paymentPageUrl: response.body.paymentPageUrl as string };
}

// The browser comes back from the (fake) payment page.
async function finishPayment(paymentId: string, outcome: 'success' | 'declined' = 'success') {
  const token = provider.tokenFor(paymentId)!;
  provider.setOutcome(token, outcome);
  const response = await api.post(`/api/payments/callback/${paymentId}`).type('form').send({ token }).expect(303);
  return new URL(response.headers.location);
}

const requestStatus = async (requestId: string) =>
  (await prisma.sponsorshipRequest.findUniqueOrThrow({ where: { id: requestId } })).status;

const fundedBookings = (requestId: string) =>
  prisma.booking.findMany({ where: { sponsorshipRequestId: requestId }, orderBy: { createdAt: 'asc' } });

const inPool = async (viewer: Account, requestId: string) =>
  ((await api.get('/api/funding-requests/pool').set(auth(viewer)).expect(200)).body.requests as { id: string }[])
    .some(item => item.id === requestId);

const notes = (userId: string) => prisma.notification.findMany({ where: { recipientId: userId } });

// The trip has moved on: the seat hold of the funded booking has run out.
const expireHold = (requestId: string) => prisma.booking.updateMany({
  where: { sponsorshipRequestId: requestId, status: 'PENDING_PAYMENT' },
  data: { createdAt: new Date(Date.now() - 30 * 60 * 1000), reservationExpiresAt: new Date(Date.now() - 60 * 1000) },
});

function expectNoIdentity(text: string, ...people: Account[]) {
  for (const person of people) {
    expect(text).not.toContain(person.id);
    expect(text).not.toContain(person.email);
    expect(text).not.toContain(person.displayName);
  }
}

test('both new routes need login', async () => {
  await api.post(`/api/funding-requests/${randomUUID()}/fund`).expect(401);
  await api.get(`/api/funding-requests/donations/${randomUUID()}`).expect(401);
});

test('a donor pays for a request: the recipient gets the seat and nobody learns who the others are', async () => {
  const { driver, recipient, tripId, requestId } = await openRequest();
  const donor = await createUser();
  expect(await inPool(donor, requestId)).toBe(true);

  const { paymentId, paymentPageUrl } = await startFunding(donor, requestId);
  expect(paymentPageUrl).toContain('/api/payments/fake-checkout/');
  expect(await requestStatus(requestId)).toBe('FUNDING');
  // While the donor pays, the request leaves the pool and the seat is held for the recipient.
  expect(await inPool(await createUser(), requestId)).toBe(false);
  const [held] = await fundedBookings(requestId);
  expect(held).toMatchObject({ tripId, passengerId: recipient.id, status: 'PENDING_PAYMENT', priceMinor: 27500n });
  const mine = await api.get('/api/funding-requests/mine').set(auth(recipient)).expect(200);
  expect(mine.body.requests[0]).toMatchObject({ id: requestId, status: 'FUNDING' });

  const result = await finishPayment(paymentId);
  // The donor's own result page: the payment ID, never the recipient's booking.
  expect(`${result.origin}${result.pathname}`).toBe(`${FRONTEND}/askida-bilet/odeme/sonuc`);
  expect(Object.fromEntries(result.searchParams)).toEqual({ paymentId, status: 'success' });
  expect(result.toString()).not.toContain(held.id);
  expect(result.toString()).not.toContain(tripId);

  expect(await requestStatus(requestId)).toBe('FUNDED');
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  expect(payment).toMatchObject({ bookingId: held.id, payerId: donor.id, status: 'HELD', amountMinor: 27500n });
  const ledger = await prisma.paymentLedgerEntry.findMany({ where: { paymentId }, orderBy: { eventType: 'asc' } });
  expect(ledger.map(entry => entry.eventType)).toEqual(['PAYMENT', 'HOLD']);

  // The recipient has a confirmed booking and sees no donor or payer in it.
  const bookings = await api.get('/api/bookings').set(auth(recipient)).expect(200);
  const booking = bookings.body.bookings.find((item: { id: string }) => item.id === held.id);
  expect(booking).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'HELD' });
  expectNoIdentity(JSON.stringify(bookings.body), donor);
  expect((await api.get('/api/funding-requests/mine').set(auth(recipient)).expect(200)).body.requests[0].status)
    .toBe('FUNDED');

  // Notifications: anonymous FUNDING notices for both, and nothing for the driver.
  const recipientNotes = await notes(recipient.id);
  const donorNotes = await notes(donor.id);
  expect(recipientNotes.map(note => note.kind)).toEqual(['FUNDING']);
  expect(donorNotes.map(note => note.kind)).toEqual(['FUNDING']);
  expectNoIdentity(JSON.stringify(recipientNotes.map(note => note.payload)), donor, driver);
  expectNoIdentity(JSON.stringify(donorNotes.map(note => note.payload)), recipient, driver);
  expect(JSON.stringify(donorNotes.map(note => note.payload))).not.toContain(tripId);
  expect(await notes(driver.id)).toHaveLength(0);

  // The driver never sees the funded seat or anyone behind it.
  const driverView = await prisma.$queryRaw<{ booking_id: string }[]>`
    SELECT booking_id FROM driver_visible_bookings WHERE trip_id = ${tripId}::uuid`;
  expect(driverView).toHaveLength(0);
  const tripPage = await api.get(`/api/trips/${tripId}`).set(auth(driver)).expect(200);
  const myTrips = await api.get('/api/trips/mine').set(auth(driver)).expect(200);
  expectNoIdentity(JSON.stringify(tripPage.body) + JSON.stringify(myTrips.body), recipient, donor);

  // The donor's receipt: their own amount and status only.
  const receipt = await api.get(`/api/funding-requests/donations/${paymentId}`).set(auth(donor)).expect(200);
  expect(Object.keys(receipt.body.donation).sort()).toEqual(['amountMinor', 'createdAt', 'paymentId', 'status']);
  expect(receipt.body.donation).toMatchObject({ paymentId, status: 'PAID', amountMinor: 27500 });
  expect(receipt.headers['cache-control']).toBe('no-store');
  expectNoIdentity(JSON.stringify(receipt.body), recipient, driver);
  expect(JSON.stringify(receipt.body)).not.toContain(tripId);
  expect(JSON.stringify(receipt.body)).not.toContain(held.id);
  expect(JSON.stringify(receipt.body)).not.toContain(requestId);
});

test('only the donor can read the receipt, and an ordinary payment is not a donation', async () => {
  const { driver, recipient, requestId } = await openRequest();
  const donor = await createUser();
  const { paymentId } = await startFunding(donor, requestId);

  const pending = await api.get(`/api/funding-requests/donations/${paymentId}`).set(auth(donor)).expect(200);
  expect(pending.body.donation.status).toBe('PENDING');
  for (const other of [recipient, driver, await createUser()]) {
    const response = await api.get(`/api/funding-requests/donations/${paymentId}`).set(auth(other)).expect(404);
    expect(response.body.error.code).toBe('DONATION_NOT_FOUND');
  }
  await api.get(`/api/funding-requests/donations/${randomUUID()}`).set(auth(donor)).expect(404);
  await api.get('/api/funding-requests/donations/not-a-uuid').set(auth(donor)).expect(400);

  // A passenger's own payment for an ordinary booking.
  const passenger = await createUser();
  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id, originCityCode: 34, destinationCityCode: 6,
      departureAt: new Date(Date.now() + 24 * HOUR), seatCapacity: 1, priceMinor: 10000n,
    },
  });
  const booked = await api.post('/api/bookings').set(auth(passenger)).send({ tripId: trip.id }).expect(201);
  const started = await api.post('/api/payments/checkout').set(auth(passenger))
    .send({ bookingId: booked.body.booking.id }).expect(201);
  paymentIds.push(started.body.paymentId);
  await api.get(`/api/funding-requests/donations/${started.body.paymentId}`).set(auth(passenger)).expect(404);
});

test('a declined card gives the request back to the pool at once, and another donor can pay for it', async () => {
  const { recipient, requestId } = await openRequest();
  const firstDonor = await createUser();
  const { paymentId } = await startFunding(firstDonor, requestId);

  const result = await finishPayment(paymentId, 'declined');
  expect(result.pathname).toBe('/askida-bilet/odeme/sonuc');
  expect(Object.fromEntries(result.searchParams)).toEqual({ paymentId, status: 'failed', code: 'DECLINED' });
  expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('FAILED');
  expect(await requestStatus(requestId)).toBe('OPEN');
  expect((await fundedBookings(requestId)).map(booking => booking.status)).toEqual(['EXPIRED']);
  expect(await inPool(await createUser(), requestId)).toBe(true);
  const receipt = await api.get(`/api/funding-requests/donations/${paymentId}`).set(auth(firstDonor)).expect(200);
  expect(receipt.body.donation.status).toBe('FAILED');
  // The recipient was told nothing about the failed attempt.
  expect(await notes(recipient.id)).toHaveLength(0);

  // A new donor creates a second booking for the same request (one_live_funded_booking).
  const secondDonor = await createUser();
  const second = await startFunding(secondDonor, requestId);
  await finishPayment(second.paymentId);
  expect(await requestStatus(requestId)).toBe('FUNDED');
  expect((await fundedBookings(requestId)).map(booking => booking.status)).toEqual(['EXPIRED', 'CONFIRMED']);
});

test('an abandoned payment page frees the request after the hold; a late payment is refunded to its donor', async () => {
  const { driver, recipient, tripId, requestId } = await openRequest();
  const firstDonor = await createUser();
  const first = await startFunding(firstDonor, requestId);
  const viewer = await createUser();
  expect(await inPool(viewer, requestId)).toBe(false);

  await expireHold(requestId);
  // Shown as OPEN again even before anything under the trip lock settles it.
  expect(await inPool(viewer, requestId)).toBe(true);
  const mine = await api.get('/api/funding-requests/mine').set(auth(recipient)).expect(200);
  expect(mine.body.requests[0].status).toBe('OPEN');
  expect((await api.get(`/api/funding-requests/donations/${first.paymentId}`).set(auth(firstDonor)).expect(200))
    .body.donation.status).toBe('EXPIRED');

  const secondDonor = await createUser();
  const second = await startFunding(secondDonor, requestId);
  await finishPayment(second.paymentId);
  expect(await requestStatus(requestId)).toBe('FUNDED');

  // The first donor finishes the old page after all: the money goes back to them.
  const result = await finishPayment(first.paymentId);
  expect(Object.fromEntries(result.searchParams)).toEqual({ paymentId: first.paymentId, status: 'expired' });
  const late = await prisma.payment.findUniqueOrThrow({ where: { id: first.paymentId } });
  expect(late).toMatchObject({ payerId: firstDonor.id, status: 'REFUNDED' });
  expect(await requestStatus(requestId)).toBe('FUNDED');
  const donorNotes = await notes(firstDonor.id);
  expect(donorNotes.map(note => note.kind).sort()).toEqual(['FUNDING', 'FUNDING']);
  const donorPayloads = JSON.stringify(donorNotes.map(note => note.payload));
  expectNoIdentity(donorPayloads, recipient, driver);
  expect(donorPayloads).not.toContain(tripId);
  expect(donorPayloads).not.toContain(first.paymentId);
  // The recipient hears only that their seat was funded, nothing about the refund.
  expect((await notes(recipient.id)).map(note => note.kind)).toEqual(['FUNDING']);
  expect((await api.get(`/api/funding-requests/donations/${first.paymentId}`).set(auth(firstDonor)).expect(200))
    .body.donation.status).toBe('REFUNDED');
});

test('two donors at once: one pays, the other is told the request is taken', async () => {
  const { requestId } = await openRequest();
  const [a, b] = [await createUser(), await createUser()];
  const responses = await Promise.all([fund(a, requestId), fund(b, requestId)]);
  const statuses = responses.map(response => response.status).sort();
  expect(statuses).toEqual([201, 409]);
  const refused = responses.find(response => response.status === 409)!;
  expect(refused.body.error.code).toBe('FUNDING_REQUEST_NOT_OPEN');
  paymentIds.push(responses.find(response => response.status === 201)!.body.paymentId);
  expect(await fundedBookings(requestId)).toHaveLength(1);
});

test('the same donor coming back reuses the open payment', async () => {
  const { requestId } = await openRequest();
  const donor = await createUser();
  const first = await startFunding(donor, requestId);
  const again = await fund(donor, requestId).expect(201);
  expect(again.body.paymentId).toBe(first.paymentId);
  expect(again.body.paymentPageUrl).not.toBe(first.paymentPageUrl);
  expect(await prisma.payment.count({ where: { booking: { sponsorshipRequestId: requestId } } })).toBe(1);
});

test('refusals', async () => {
  const { driver, recipient, requestId } = await openRequest();

  // Own request, and the trip's driver: one generic answer that does not reveal the trip.
  for (const who of [recipient, driver]) {
    const response = await fund(who, requestId).expect(409);
    expect(response.body.error.code).toBe('FUNDING_NOT_ALLOWED');
    expectNoIdentity(JSON.stringify(response.body), recipient, driver);
  }
  // The pool never shows the driver the requests on their own trip.
  expect(await inPool(driver, requestId)).toBe(false);

  const donor = await createUser();
  expect((await fund(donor, randomUUID()).expect(404)).body.error.code).toBe('FUNDING_REQUEST_NOT_FOUND');
  expect((await fund(donor, 'nope').expect(400)).body.error.code).toBe('VALIDATION_ERROR');

  // Cancelled by its owner.
  await api.post(`/api/funding-requests/${requestId}/cancel`).set(auth(recipient)).expect(200);
  expect((await fund(donor, requestId).expect(409)).body.error.code).toBe('FUNDING_REQUEST_NOT_OPEN');

  // A trip that filled up after the request was made.
  const full = await openRequest(1);
  await api.post('/api/bookings').set(auth(await createUser())).send({ tripId: full.tripId }).expect(201);
  expect((await fund(donor, full.requestId).expect(409)).body.error.code).toBe('TRIP_FULL');
  expect(await requestStatus(full.requestId)).toBe('OPEN');

  // An expired request.
  const old = await openRequest();
  await prisma.$executeRaw`UPDATE sponsorship_requests SET created_at = now() - interval '2 hours',
    expires_at = now() - interval '1 hour' WHERE id = ${old.requestId}::uuid`;
  expect((await fund(donor, old.requestId).expect(409)).body.error.code).toBe('FUNDING_REQUEST_NOT_OPEN');
});

test('a payment page that cannot be opened gives the request back', async () => {
  const { requestId } = await openRequest();
  const donor = await createUser();
  provider.failStart({ ok: false, failureCode: 'IYZICO_X', message: 'Ödeme sayfası açılamadı.', uncertain: false });
  const response = await fund(donor, requestId).expect(502);
  expect(response.body.error.code).toBe('PAYMENT_PROVIDER_ERROR');
  expect(await requestStatus(requestId)).toBe('OPEN');
  expect((await fundedBookings(requestId)).map(booking => booking.status)).toEqual(['EXPIRED']);
  const payment = await prisma.payment.findFirstOrThrow({ where: { booking: { sponsorshipRequestId: requestId } } });
  expect(payment.status).toBe('FAILED');
  expect(await inPool(await createUser(), requestId)).toBe(true);
});

test('the recipient cannot pay or cancel a seat while the donor pays; cancelling a funded seat refunds the donor', async () => {
  const { recipient, tripId, requestId } = await openRequest();
  const donor = await createUser();
  const { paymentId } = await startFunding(donor, requestId);
  const [held] = await fundedBookings(requestId);

  const pay = await api.post('/api/payments/checkout').set(auth(recipient)).send({ bookingId: held.id }).expect(409);
  expect(pay.body.error.code).toBe('BOOKING_NOT_PAYABLE');
  const early = await api.post(`/api/bookings/${held.id}/cancel`).set(auth(recipient)).expect(409);
  expect(early.body.error.code).toBe('FUNDING_IN_PROGRESS');
  // The request is being funded, so it cannot be cancelled either.
  await api.post(`/api/funding-requests/${requestId}/cancel`).set(auth(recipient)).expect(409);

  await finishPayment(paymentId);
  const cancelled = await api.post(`/api/bookings/${held.id}/cancel`).set(auth(recipient)).expect(200);
  expect(cancelled.body.booking).toMatchObject({ status: 'CANCELLED', paymentStatus: 'REFUNDED' });
  expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('REFUNDED');
  expect(await requestStatus(requestId)).toBe('CANCELLED');
  // The donor is told without any trip detail; the recipient gets no refund message.
  const donorNotes = await notes(donor.id);
  expect(donorNotes.filter(note => JSON.stringify(note.payload).includes('iade'))).toHaveLength(1);
  expect((await notes(recipient.id)).every(note => !JSON.stringify(note.payload).includes('iade'))).toBe(true);

  // The trip is no longer frozen by the request, and the recipient may ask again.
  await api.post('/api/funding-requests').set(auth(recipient)).send({ tripId }).expect(201);
});

test('a driver cancelling the trip ends a funded request and refunds its donor', async () => {
  const { driver, requestId, tripId } = await openRequest();
  const donor = await createUser();
  const { paymentId } = await startFunding(donor, requestId);
  await finishPayment(paymentId);

  await api.post(`/api/trips/${tripId}/cancel`).set(auth(driver)).expect(200);
  expect(await requestStatus(requestId)).toBe('CANCELLED');
  expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('REFUNDED');
  expect((await api.get(`/api/funding-requests/donations/${paymentId}`).set(auth(donor)).expect(200))
    .body.donation.status).toBe('REFUNDED');
});

test('a bogus callback token cannot fail a donor payment or release its funding hold (F-05)', async () => {
  const { requestId } = await openRequest();
  const donor = await createUser();
  const { paymentId } = await startFunding(donor, requestId);

  const bogus = await api.post(`/api/payments/callback/${paymentId}`).type('form').send({ token: 'bogus-token' }).expect(303);
  const bogusUrl = new URL(bogus.headers.location);
  expect(bogusUrl.searchParams.get('code')).toBe('INVALID_TOKEN');
  expect(await requestStatus(requestId)).toBe('FUNDING');
  expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('PENDING');

  const ok = await finishPayment(paymentId);
  expect(ok.searchParams.get('status')).toBe('success');
  expect(await requestStatus(requestId)).toBe('FUNDED');
  expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('HELD');
});

test('the ledger balances for every payment in this file', async () => {
  expect(paymentIds.length).toBeGreaterThan(5);
  expect(await findLedgerMismatches(paymentIds)).toEqual([]);
});
