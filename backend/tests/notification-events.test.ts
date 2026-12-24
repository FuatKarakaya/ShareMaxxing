import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';
import { fundRequest } from '../src/funding/donations';
import {
  notifyModerationAction,
  notifyPaymentRefunded,
  notifyPaymentReleased,
  sendDueRideEndReminders,
} from '../src/notifications/events';
import type { PaymentProvider } from '../src/payments/provider';
import { handleCheckoutCallback, startCheckout } from '../src/payments/service';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.env.DATABASE_URL !== url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use npm test.');
}

const prefix = `notif-events-${randomUUID()}`;
const api = request(createApp());

let driver: { id: string; token: string };
let passenger: { id: string; token: string };
let otherPassenger: { id: string; token: string };
let donor: { id: string; token: string };

const ledgerBackedTripIds: string[] = [];

async function makeVerifiedStudent(slug: string, displayName: string) {
  const row = await prisma.user.create({
    data: {
      email: `${prefix}-${slug}-${randomUUID()}@itu.edu.tr`,
      displayName,
      passwordHash: 'unused',
      emailVerifiedAt: new Date(),
    },
  });
  return { id: row.id, token: issueAccessToken(row.id) };
}

function futureDate(hoursFromNow: number): Date {
  return new Date(Date.now() + hoursFromNow * 3_600_000);
}

async function listNotifications(token: string) {
  const res = await api
    .get('/api/notifications?page=1')
    .auth(token, { type: 'bearer' })
    .expect(200);
  return res.body.notifications as Array<{
    id: string;
    kind: string;
    text: string;
    link: string | null;
  }>;
}

function makeSuccessProvider(bookingId: string, amountMinor: bigint, fixedToken = `tok-${randomUUID()}`): PaymentProvider {
  return {
    name: 'fake',
    async startCheckout() {
      return {
        ok: true,
        token: fixedToken,
        paymentPageUrl: 'https://sandbox.iyzipay.com/mock-checkout',
      };
    },
    async getCheckoutResult() {
      return {
        ok: true,
        basketId: bookingId,
        paidAmountMinor: amountMinor,
        providerPaymentId: `pay-${randomUUID()}`,
        providerTransactionId: `tx-${randomUUID()}`,
      };
    },
    async refund() {
      return { ok: true, providerRefundId: `ref-${randomUUID()}` };
    },
  };
}

beforeAll(async () => {
  process.env.JWT_SECRET = 'integration-test-secret-only-at-least-32-characters';
  driver = await makeVerifiedStudent('driver', 'Sürücü');
  passenger = await makeVerifiedStudent('passenger-1', 'Yolcu Bir');
  otherPassenger = await makeVerifiedStudent('passenger-2', 'Yolcu İki');
  donor = await makeVerifiedStudent('donor', 'Bağışçı');
});

beforeEach(async () => {
  await prisma.notification.deleteMany({
    where: { recipient: { email: { startsWith: prefix } } },
  });
});

afterAll(async () => {
  try {
    if (ledgerBackedTripIds.length) {
      await prisma.trip.updateMany({
        where: { id: { in: ledgerBackedTripIds } },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
    }
    const users = { email: { startsWith: prefix } };
    await prisma.notification.deleteMany({ where: { recipient: users } });
    await prisma.waitlistEntry.deleteMany({ where: { user: users } });
    // Leave payment_ledger-backed bookings/trips untouched so the append-only trigger is respected.
    await prisma.booking.deleteMany({
      where: {
        trip: { driver: users, id: { notIn: ledgerBackedTripIds } },
        payments: { none: {} },
      },
    });
    await prisma.sponsorshipRequest.deleteMany({
      where: {
        trip: { driver: users, id: { notIn: ledgerBackedTripIds } },
      },
    });
    await prisma.trip.deleteMany({
      where: {
        driver: users,
        id: { notIn: ledgerBackedTripIds },
      },
    });
    await prisma.user.deleteMany({
      where: {
        ...users,
        bookings: { none: {} },
        trips: { none: {} },
        // A donor pays for someone else's booking (WBS-13.1): keep the payer of a ledger row.
        payments: { none: {} },
      },
    });
  } finally {
    await prisma.$disconnect();
  }
});

test('emits booking and cancellation notifications through HTTP booking endpoints', async () => {
  const tripRes = await api
    .post('/api/trips')
    .auth(driver.token, { type: 'bearer' })
    .send({
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: futureDate(48).toISOString(),
      seatCapacity: 3,
      priceMinor: 25000,
    })
    .expect(201);
  const tripId = tripRes.body.trip.id as string;

  const bookRes = await api
    .post('/api/bookings')
    .auth(passenger.token, { type: 'bearer' })
    .send({ tripId })
    .expect(201);
  const bookingId = bookRes.body.booking.id as string;

  const driverBooked = await listNotifications(driver.token);
  const passengerBooked = await listNotifications(passenger.token);
  expect(driverBooked.some(n => n.kind === 'BOOKING' && n.link === `/yolculuklar/${tripId}`)).toBe(true);
  expect(passengerBooked.some(n => n.kind === 'BOOKING' && n.link === '/yolculuklar/rezervasyonlarim')).toBe(true);

  await api
    .post(`/api/bookings/${bookingId}/cancel`)
    .auth(passenger.token, { type: 'bearer' })
    .expect(200);

  const driverCancelled = await listNotifications(driver.token);
  const passengerCancelled = await listNotifications(passenger.token);
  expect(driverCancelled.some(n => n.kind === 'CANCELLATION' && n.link === `/yolculuklar/${tripId}`)).toBe(true);
  expect(passengerCancelled.some(n => n.kind === 'CANCELLATION' && n.link === '/yolculuklar/rezervasyonlarim')).toBe(true);
});

test('does not notify driver when a funded askıda bilet seat booking is cancelled', async () => {
  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 35,
      departureAt: futureDate(72),
      seatCapacity: 2,
      priceMinor: 30000n,
      status: 'PUBLISHED',
    },
  });
  const requestRow = await prisma.sponsorshipRequest.create({
    data: {
      tripId: trip.id,
      recipientId: passenger.id,
      amountMinor: 30000n,
      status: 'FUNDED',
      expiresAt: futureDate(72),
    },
  });
  const fundedBooking = await prisma.booking.create({
    data: {
      tripId: trip.id,
      passengerId: passenger.id,
      sponsorshipRequestId: requestRow.id,
      priceMinor: 30000n,
      status: 'CONFIRMED',
      reservationExpiresAt: futureDate(72),
    },
  });

  await api
    .post(`/api/bookings/${fundedBooking.id}/cancel`)
    .auth(passenger.token, { type: 'bearer' })
    .expect(200);

  const driverNotes = await listNotifications(driver.token);
  const passengerNotes = await listNotifications(passenger.token);
  expect(driverNotes.some(n => n.kind === 'CANCELLATION')).toBe(false);
  expect(passengerNotes.some(n => n.kind === 'CANCELLATION')).toBe(true);
});

test('notifies affected passengers when driver cancels a published trip', async () => {
  const tripRes = await api
    .post('/api/trips')
    .auth(driver.token, { type: 'bearer' })
    .send({
      originCityCode: 34,
      destinationCityCode: 16,
      departureAt: futureDate(60).toISOString(),
      seatCapacity: 3,
      priceMinor: 15000,
    })
    .expect(201);
  const tripId = tripRes.body.trip.id as string;

  await api.post('/api/bookings').auth(passenger.token, { type: 'bearer' }).send({ tripId }).expect(201);
  await api.post('/api/bookings').auth(otherPassenger.token, { type: 'bearer' }).send({ tripId }).expect(201);

  await prisma.notification.deleteMany({ where: { recipient: { email: { startsWith: prefix } } } });

  await api.post(`/api/trips/${tripId}/cancel`).auth(driver.token, { type: 'bearer' }).expect(200);

  const driverNotes = await listNotifications(driver.token);
  const p1Notes = await listNotifications(passenger.token);
  const p2Notes = await listNotifications(otherPassenger.token);

  expect(driverNotes.some(n => n.kind === 'CANCELLATION')).toBe(false);
  expect(p1Notes.some(n => n.kind === 'CANCELLATION' && n.link === '/yolculuklar/rezervasyonlarim')).toBe(true);
  expect(p2Notes.some(n => n.kind === 'CANCELLATION' && n.link === '/yolculuklar/rezervasyonlarim')).toBe(true);
});

test('emits payment HELD, late-expired, and anonymous askıda bilet FUNDING notifications', async () => {
  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: futureDate(36),
      seatCapacity: 4,
      priceMinor: 22000n,
      status: 'PUBLISHED',
    },
  });
  ledgerBackedTripIds.push(trip.id);

  // 1) Normal checkout -> HELD + CONFIRMED
  const book1 = await api.post('/api/bookings').auth(passenger.token, { type: 'bearer' }).send({ tripId: trip.id }).expect(201);
  const bookingId1 = book1.body.booking.id as string;
  await prisma.notification.deleteMany({ where: { recipient: { email: { startsWith: prefix } } } });

  const provider1 = makeSuccessProvider(bookingId1, 22000n, 'tok-valid');
  const checkout1 = await startCheckout(provider1, passenger.id, bookingId1, {
    ip: '127.0.0.1',
    apiOrigin: 'http://localhost:3001',
  });
  const cb1 = await handleCheckoutCallback(provider1, checkout1.paymentId, 'tok-valid');
  expect(cb1.status).toBe('success');

  const passengerPaidNotes = await listNotifications(passenger.token);
  const driverPaidNotes = await listNotifications(driver.token);
  expect(passengerPaidNotes.some(n => n.kind === 'PAYMENT' && n.link === '/yolculuklar/rezervasyonlarim')).toBe(true);
  expect(driverPaidNotes.some(n => n.kind === 'BOOKING' && n.link === `/yolculuklar/${trip.id}`)).toBe(true);

  // 2) Late callback after reservation expired -> late-expired refund notification
  await prisma.notification.deleteMany({ where: { recipient: { email: { startsWith: prefix } } } });
  const book2 = await api.post('/api/bookings').auth(otherPassenger.token, { type: 'bearer' }).send({ tripId: trip.id }).expect(201);
  const bookingId2 = book2.body.booking.id as string;
  const provider2 = makeSuccessProvider(bookingId2, 22000n, 'tok-late');
  const checkout2 = await startCheckout(provider2, otherPassenger.id, bookingId2, {
    ip: '127.0.0.1',
    apiOrigin: 'http://localhost:3001',
  });
  await prisma.booking.update({
    where: { id: bookingId2 },
    data: { createdAt: futureDate(-2), reservationExpiresAt: futureDate(-1) },
  });
  const cb2 = await handleCheckoutCallback(provider2, checkout2.paymentId, 'tok-late');
  expect(cb2.status).toBe('expired');

  const lateNotes = await listNotifications(otherPassenger.token);
  expect(lateNotes.some(n => n.kind === 'PAYMENT' && n.text.includes('iade'))).toBe(true);

  // 3) Anonymous askıda bilet funded notification preserves privacy
  await prisma.notification.deleteMany({ where: { recipient: { email: { startsWith: prefix } } } });
  const fundedTrip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 35,
      departureAt: futureDate(40),
      seatCapacity: 2,
      priceMinor: 22000n,
      status: 'PUBLISHED',
    },
  });
  ledgerBackedTripIds.push(fundedTrip.id);
  const sponsorReq = await prisma.sponsorshipRequest.create({
    data: {
      tripId: fundedTrip.id,
      recipientId: passenger.id,
      amountMinor: 22000n,
      status: 'OPEN',
      expiresAt: futureDate(40),
    },
  });
  // The donor pays through the funding flow (WBS-13.1); the callback sends both notices.
  let fundedBookingId = '';
  const provider3 = makeSuccessProvider('', 22000n, 'tok-funded');
  const startFunded = provider3.startCheckout.bind(provider3);
  provider3.startCheckout = async checkoutRequest => {
    fundedBookingId = checkoutRequest.bookingId;
    return startFunded(checkoutRequest);
  };
  provider3.getCheckoutResult = async () => ({
    ok: true,
    basketId: fundedBookingId,
    paidAmountMinor: 22000n,
    providerPaymentId: `pay-${randomUUID()}`,
    providerTransactionId: `tx-${randomUUID()}`,
  });
  const checkout3 = await fundRequest(provider3, donor.id, sponsorReq.id, {
    ip: '127.0.0.1',
    apiOrigin: 'http://localhost:3001',
  });
  const cb3 = await handleCheckoutCallback(provider3, checkout3.paymentId, 'tok-funded');
  expect(cb3.status).toBe('success');
  expect(cb3.funded).toBe(true);
  const fundingPassengerNotes = await listNotifications(passenger.token);
  const fundingDonorNotes = await listNotifications(donor.token);
  expect(fundingPassengerNotes.some(n => n.kind === 'FUNDING' && n.link === '/yolculuklar/rezervasyonlarim')).toBe(true);
  expect(fundingDonorNotes.some(n => n.kind === 'FUNDING' && n.link === '/askida-bilet')).toBe(true);
  // Funded payment callback does not notify driver of funding event.
  const driverFundingNotes = await listNotifications(driver.token);
  expect(driverFundingNotes.length).toBe(0);
});

test('supports released/refunded/moderation helpers and deduplicates 24h ride-end reminders', async () => {
  const tripId = randomUUID();
  const bookingId = randomUUID();
  const paymentId = randomUUID();

  await notifyPaymentReleased(prisma, {
    paymentId,
    bookingId,
    tripId,
    driverId: driver.id,
    originCityName: 'İstanbul',
    destinationCityName: 'Ankara',
  });
  await notifyPaymentRefunded(prisma, {
    paymentId,
    bookingId,
    tripId,
    passengerId: passenger.id,
    originCityName: 'İstanbul',
    destinationCityName: 'Ankara',
  });
  await notifyModerationAction(prisma, {
    recipientId: otherPassenger.id,
    targetKind: 'QUESTION',
    outcome: 'REMOVED',
    link: '/forum',
  });

  expect((await listNotifications(driver.token)).some(n => n.kind === 'PAYMENT')).toBe(true);
  expect((await listNotifications(passenger.token)).some(n => n.kind === 'PAYMENT')).toBe(true);
  expect((await listNotifications(otherPassenger.token)).some(n => n.kind === 'MODERATION')).toBe(true);

  await prisma.notification.deleteMany({ where: { recipient: { email: { startsWith: prefix } } } });

  const dueTrip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 35,
      departureAt: futureDate(-25),
      seatCapacity: 2,
      priceMinor: 20000n,
      status: 'PUBLISHED',
    },
  });
  await prisma.booking.create({
    data: {
      tripId: dueTrip.id,
      passengerId: passenger.id,
      priceMinor: 20000n,
      status: 'CONFIRMED',
      createdAt: futureDate(-26),
      reservationExpiresAt: futureDate(-25),
    },
  });

  // Recent trip (< 24h) should not trigger reminders yet.
  const recentTrip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      originCityCode: 34,
      destinationCityCode: 16,
      departureAt: futureDate(-10),
      seatCapacity: 2,
      priceMinor: 15000n,
      status: 'PUBLISHED',
    },
  });
  await prisma.booking.create({
    data: {
      tripId: recentTrip.id,
      passengerId: otherPassenger.id,
      priceMinor: 15000n,
      status: 'CONFIRMED',
      createdAt: futureDate(-12),
      reservationExpiresAt: futureDate(-11),
    },
  });

  const firstRun = await sendDueRideEndReminders(new Date());
  expect(firstRun.tripCount).toBeGreaterThanOrEqual(1);
  expect(firstRun.sentCount).toBeGreaterThanOrEqual(2);

  const driverReminders = await listNotifications(driver.token);
  const passengerReminders = await listNotifications(passenger.token);
  const otherReminders = await listNotifications(otherPassenger.token);

  expect(driverReminders.filter(n => n.kind === 'RIDE_REMINDER' && n.link === '/yolculuklar/benim')).toHaveLength(1);
  expect(passengerReminders.filter(n => n.kind === 'RIDE_REMINDER' && n.link === '/yolculuklar/rezervasyonlarim')).toHaveLength(1);
  expect(otherReminders.filter(n => n.kind === 'RIDE_REMINDER')).toHaveLength(0);

  // Re-running must not send duplicate notifications for the same trip/booking.
  await sendDueRideEndReminders(new Date());
  expect((await listNotifications(driver.token)).filter(n => n.kind === 'RIDE_REMINDER')).toHaveLength(1);
  expect((await listNotifications(passenger.token)).filter(n => n.kind === 'RIDE_REMINDER')).toHaveLength(1);
});
